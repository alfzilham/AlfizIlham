// One-off: converts images that are already in storage to WebP.
//   node scripts/convert-images.mjs          dry run, reads only
//   node scripts/convert-images.mjs --apply  uploads new objects and updates the database
// Original objects are never deleted. Needs Node 22.18 or newer (it imports .ts files) and .env.
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { PrismaClient } from '@prisma/client';
import { optimizeImage } from '../src/lib/image-optimize.ts';
import { IMAGE_RULES } from '../src/lib/image-rules.ts';

process.loadEnvFile('.env');
const apply = process.argv.includes('--apply');
const env = process.env;
const Bucket = env.S3_BUCKET;
const s3 = new S3Client({
  region: env.S3_REGION || 'us-east-2',
  endpoint: env.S3_ENDPOINT,
  forcePathStyle: true,
  credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
});
const db = new PrismaClient();
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const manifest = `image-migration-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
const changes = [];

async function listBucket() {
  const objects = new Map();
  let ContinuationToken;
  do {
    const page = await s3.send(new ListObjectsV2Command({ Bucket, ContinuationToken }));
    for (const o of page.Contents ?? []) objects.set(o.Key, o.Size);
    ContinuationToken = page.NextContinuationToken;
  } while (ContinuationToken);
  return objects;
}

async function targets() {
  const projects = await db.project.findMany({ orderBy: { sortOrder: 'asc' } });
  const certificates = await db.certificate.findMany({ orderBy: { createdAt: 'asc' } });
  const list = [];
  for (const p of projects) {
    if (p.imageKey) list.push({ profile: 'preview', model: 'project', id: p.id, title: p.title, keyField: 'imageKey', urlField: 'imageUrl', key: p.imageKey, url: p.imageUrl });
    if (p.iconKey) list.push({ profile: 'icon', model: 'project', id: p.id, title: p.title, keyField: 'iconKey', urlField: 'iconUrl', key: p.iconKey, url: p.iconUrl });
  }
  for (const c of certificates) {
    if (c.fileKey && c.fileType === 'image') list.push({ profile: 'certificate', model: 'certificate', id: c.id, title: c.title, keyField: 'fileKey', urlField: 'fileUrl', key: c.fileKey, url: c.fileUrl });
  }
  return list;
}

async function migrate(t) {
  const object = await s3.send(new GetObjectCommand({ Bucket, Key: t.key }));
  const before = await object.Body.transformToByteArray();
  const result = await optimizeImage(before, object.ContentType ?? '', IMAGE_RULES[t.profile]);
  const row = { profile: t.profile, title: t.title.slice(0, 40), type: object.ContentType, before: before.byteLength, after: result.body.byteLength };
  if (result.body === before) return { ...row, action: 'keep' };
  if (!t.url?.includes(t.key)) return { ...row, after: row.before, action: 'skip: URL does not contain the key' };
  if (!apply) return { ...row, action: 'convert' };

  const key = `${t.key.split('/')[0]}/${new Date().toISOString().slice(0, 7)}/${randomUUID()}.webp`;
  await s3.send(new PutObjectCommand({ Bucket, Key: key, Body: result.body, ContentType: result.contentType }));
  const url = t.url.replace(t.key, key);
  // Only update when the row still points at the object that was converted.
  const { count } = await db[t.model].updateMany({ where: { id: t.id, [t.keyField]: t.key }, data: { [t.keyField]: key, [t.urlField]: url } });
  if (!count) return { ...row, action: 'skip: changed while running' };
  changes.push({ model: t.model, id: t.id, field: t.keyField, oldKey: t.key, oldUrl: t.url, newKey: key, newUrl: url });
  writeFileSync(manifest, JSON.stringify(changes, null, 2));
  return { ...row, action: 'converted' };
}

try {
  console.log(`${apply ? 'APPLY' : 'DRY RUN (nothing is written)'} - bucket "${Bucket}"`);
  const bucket = await listBucket();
  const list = await targets();
  const rows = [];
  let failed = 0;
  for (const t of list) {
    try {
      rows.push(await migrate(t));
    } catch (err) {
      failed += 1;
      console.error(`FAILED ${t.profile} "${t.title}" ${t.key}: ${err.message}`);
    }
  }
  console.table(rows.map((r) => ({ ...r, before: kb(r.before), after: kb(r.after) })));
  const sum = (items, f) => items.reduce((total, x) => total + f(x), 0);
  const used = new Set(list.map((t) => t.key));
  console.log(`Images referenced: ${rows.length}, to convert: ${rows.filter((r) => /^convert/.test(r.action)).length}, failed: ${failed}`);
  console.log(`Referenced images: ${kb(sum(rows, (r) => r.before))} -> ${kb(sum(rows, (r) => r.after))}`);
  console.log(`Whole bucket: ${bucket.size} objects, ${kb(sum([...bucket.values()], (n) => n))}`);
  for (const [folder] of Object.entries({ projects: 1, certificates: 1, avatars: 1 })) {
    const rest = [...bucket].filter(([k]) => k.startsWith(`${folder}/`) && !used.has(k));
    console.log(`  not converted by this script in ${folder}/: ${rest.length} objects, ${kb(sum(rest, ([, n]) => n))}`);
  }
  if (changes.length) console.log(`Old and new keys are recorded in ${manifest}`);
  if (failed) process.exitCode = 1;
} finally {
  await db.$disconnect();
}
