'use client';

import { createUploadUrl } from '@/app/dashboard/actions';
import type { ImageProfile } from '@/lib/image-rules';
import { convertToWebp } from './convert-image';

/** Uploads a file straight to the bucket with a presigned URL. Images with a profile are converted to WebP first. Returns the stored key and URL. */
export async function uploadFile(
  input: File,
  kind: 'projects' | 'certificates' | 'avatars',
  onProgress?: (pct: number) => void,
  profile?: ImageProfile,
) {
  const file = profile ? await convertToWebp(input, profile) : input;
  const contentType = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
  const res = await createUploadUrl({ kind, contentType, size: file.size });
  if (!res.ok) throw new Error(res.message);

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', res.uploadUrl);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status}). Check the bucket CORS settings.`)));
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and the bucket CORS settings.'));
    xhr.send(file);
  });

  return { key: res.key, url: res.url };
}
