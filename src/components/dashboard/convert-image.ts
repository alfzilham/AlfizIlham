'use client';

import { IMAGE_RULES, type ImageProfile } from '@/lib/image-rules';

const CONVERTIBLE = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

/** Animated PNG and WebP would lose their frames on a canvas, so they are uploaded as they are. */
async function isAnimated(file: File) {
  const head = new TextDecoder('latin1').decode(await file.slice(0, 4096).arrayBuffer());
  return file.type === 'image/png' ? head.includes('acTL') : file.type === 'image/webp' && head.includes('ANIM');
}

function draw(source: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

/**
 * Converts an image to WebP before upload, never upscaling. Returns the original file for PDFs,
 * when the browser cannot encode WebP, and when the result would not be smaller.
 */
export async function convertToWebp(file: File, profile: ImageProfile): Promise<File> {
  if (!CONVERTIBLE.includes(file.type)) return file;
  const { maxSide, quality } = IMAGE_RULES[profile];
  try {
    if (await isAnimated(file)) return file;
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.type === 'image/webp') return file;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    // Halve in steps on large reductions so small text stays sharp.
    let source: ImageBitmap | HTMLCanvasElement = bitmap;
    while (source.width >= width * 2 && source.height >= height * 2) {
      source = draw(source, Math.round(source.width / 2), Math.round(source.height / 2));
    }
    const canvas = draw(source, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality / 100));
    if (!blob || blob.type !== 'image/webp' || blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.webp`, { type: 'image/webp' });
  } catch {
    return file;
  }
}
