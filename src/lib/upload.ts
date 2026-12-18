import { api } from './api';
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from './constants';
import { ensureSupabase } from './supabaseClient';

type Bucket = 'product-images' | 'refund-images' | 'avatars';

const OUTPUT_TYPE: Record<string, 'image/jpeg' | 'image/png' | 'image/webp'> = {
  'image/jpeg': 'image/jpeg',
  'image/png': 'image/png',
  'image/webp': 'image/webp',
};

async function compress(file: File, maxSide = 1280): Promise<{ blob: Blob; contentType: 'image/jpeg' | 'image/png' | 'image/webp' }> {
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    throw new Error('Only JPG, PNG, or WebP images are allowed.');
  }
  if (file.size > MAX_IMAGE_BYTES * 4) {
    throw new Error('Image is too large. Please pick an image smaller than 3 MB.');
  }

  const targetType = OUTPUT_TYPE[file.type] ?? 'image/jpeg';
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Could not process this image.');
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const encode = (mime: string, quality?: number) =>
    new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not process this image.'))), mime, quality);
    });

  let finalType = targetType;
  let blob = await encode(targetType, targetType === 'image/png' ? undefined : 0.85);
  if (blob.size > MAX_IMAGE_BYTES && targetType === 'image/png') {
    finalType = 'image/jpeg';
    blob = await encode('image/jpeg', 0.82);
  }
  if (blob.size > MAX_IMAGE_BYTES) {
    finalType = 'image/jpeg';
    blob = await encode('image/jpeg', 0.65);
  }
  if (blob.size > MAX_IMAGE_BYTES) {
    throw new Error('Image exceeds the 3 MB size limit. Please choose a smaller photo.');
  }
  return { blob, contentType: finalType };
}

/** Validates, compresses, obtains a signed upload URL from the server, uploads the image, and returns its public URL. */
export async function uploadImage(bucket: Bucket, file: File, kind?: 'proof'): Promise<string> {
  const { blob, contentType } = await compress(file);
  const supabase = await ensureSupabase();
  if (!supabase) throw new Error('Storage is not configured yet.');

  const signed = await api<{ path: string; token: string; publicUrl: string }>('/api/upload', {
    method: 'POST',
    body: { bucket, contentType, sizeBytes: blob.size, kind },
  });

  const { error } = await supabase.storage.from(bucket).uploadToSignedUrl(signed.path, signed.token, blob, {
    contentType,
  });
  if (error) throw new Error('Could not upload the image. Please try again.');
  return signed.publicUrl;
}
