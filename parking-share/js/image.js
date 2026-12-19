// Shrinks a phone photo so it fits inside a Firestore document.

export const MAX_SIDE = 800;
export const MAX_BYTES = 120_000;
const QUALITIES = [0.8, 0.7, 0.6, 0.5, 0.4];

export function fitSize(w, h, max = MAX_SIDE) {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * s), h: Math.round(h * s) };
}

/** First quality whose encoded size fits the limit, or null. */
export function pickQuality(sizeAt, limit = MAX_BYTES) {
  for (const q of QUALITIES) if (sizeAt(q) <= limit) return q;
  return null;
}

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch { /* fall back to <img> (e.g. older Safari) */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Returns a JPEG data URL ≤ MAX_BYTES, or null if anything fails. */
export async function compressPhoto(file) {
  try {
    const src = await decode(file);
    const { w, h } = fitSize(src.width, src.height);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(src, 0, 0, w, h);
    src.close?.();
    const cache = new Map();
    const encode = (q) => {
      if (!cache.has(q)) cache.set(q, canvas.toDataURL('image/jpeg', q));
      return cache.get(q);
    };
    const q = pickQuality((q) => Math.ceil(encode(q).length * 0.75));
    return q === null ? null : encode(q);
  } catch {
    return null;
  }
}
