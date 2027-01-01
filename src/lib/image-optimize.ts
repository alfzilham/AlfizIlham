// Server side only (uses sharp). Keep this file free of runtime imports from the project:
// scripts/convert-images.mjs loads it directly with Node.
import sharp from 'sharp';
import type { ImageRule } from './image-rules';

const CONVERTIBLE = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif', 'image/avif'];

/**
 * Converts an image to WebP with its longest side capped, never upscaling.
 * Returns the input untouched for other types (PDF, ICO), animations, unreadable data,
 * and whenever the WebP result would not be smaller.
 */
export async function optimizeImage(input: Uint8Array, contentType: string, rule: ImageRule) {
  const original = { body: input, contentType };
  if (!CONVERTIBLE.includes(contentType)) return original;
  try {
    const meta = await sharp(input).metadata();
    if ((meta.pages ?? 1) > 1) return original;
    // A WebP that already fits is left alone, so it is not re-encoded a second time.
    if (meta.format === 'webp' && Math.max(meta.width ?? 0, meta.height ?? 0) <= rule.maxSide) return original;
    const output = await sharp(input)
      .rotate()
      .resize({ width: rule.maxSide, height: rule.maxSide, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: rule.quality, smartSubsample: true })
      .toBuffer();
    return output.byteLength < input.byteLength ? { body: new Uint8Array(output), contentType: 'image/webp' } : original;
  } catch (err) {
    console.error('Could not convert image, keeping the original', err);
    return original;
  }
}
