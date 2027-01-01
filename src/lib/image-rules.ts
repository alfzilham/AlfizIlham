/** Size and quality limits for images converted to WebP. Shared by the browser, the server and scripts/convert-images.mjs. */
export const IMAGE_RULES = {
  preview: { maxSide: 1600, quality: 82 },
  icon: { maxSide: 256, quality: 90 },
  certificate: { maxSide: 2000, quality: 90 },
} as const;

export type ImageProfile = keyof typeof IMAGE_RULES;
export type ImageRule = (typeof IMAGE_RULES)[ImageProfile];
