import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const png = Buffer.from('89504e470d0a1a0a', 'hex');
const jpeg = Buffer.from('ffd8ff', 'hex');

export function detectImage(bytes: Buffer) {
  if (bytes.subarray(0, jpeg.length).equals(jpeg)) {
    return { extension: 'jpg', contentType: 'image/jpeg' };
  }
  if (bytes.subarray(0, png.length).equals(png)) {
    return { extension: 'png', contentType: 'image/png' };
  }
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') {
    return { extension: 'webp', contentType: 'image/webp' };
  }
  return null;
}

function storageConfig() {
  const project = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'review-images';
  return { project, key, bucket };
}

export function isReviewImage(value: string) {
  const { project, key, bucket } = storageConfig();
  if (project && key) {
    const prefix = new URL(`/storage/v1/object/public/${encodeURIComponent(bucket)}/`, project).href;
    return value.startsWith(prefix) && /^[\w-]+\.(jpg|jpeg|png|webp)$/i.test(value.slice(prefix.length));
  }
  return process.env.NODE_ENV !== 'production' &&
    /^\/uploads\/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\.(jpg|png|webp)$/i.test(value);
}

export async function storeImage(bytes: Buffer, image: NonNullable<ReturnType<typeof detectImage>>) {
  const { project, key, bucket } = storageConfig();
  const filename = `${randomUUID()}.${image.extension}`;

  if (!project || !key) {
    if (process.env.NODE_ENV === 'production') throw new Error('Storage unavailable');
    const uploads = new URL('../uploads/', import.meta.url);
    await mkdir(uploads, { recursive: true });
    await writeFile(new URL(filename, uploads), bytes);
    return `/uploads/${filename}`;
  }

  const endpoint = new URL('/storage/v1/object/', project);
  const path = `${encodeURIComponent(bucket)}/${filename}`;
  const response = await fetch(new URL(path, endpoint), {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': image.contentType,
    },
    body: new Uint8Array(bytes),
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  });
  await response.body?.cancel();
  if (!response.ok) throw new Error('Storage upload failed');
  return new URL(`public/${path}`, endpoint).href;
}
