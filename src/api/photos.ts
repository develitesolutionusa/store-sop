import { supabase } from '@/src/lib/supabase';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_DIMENSION = 1280;
const JPEG_QUALITY = 0.72;

export async function compressImageToJpeg(file: File): Promise<Blob> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error('Please choose a JPEG, PNG, or WebP photo.');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('Selected photo is too large (over 20 MB before compression).');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not read the selected photo.'));
      image.src = bitmapUrl;
    });

    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser could not prepare photo canvas.');
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY)
    );
    if (!blob) {
      throw new Error('Could not compress photo.');
    }
    if (blob.size > MAX_UPLOAD_BYTES) {
      throw new Error('Compressed photo is still larger than 5 MB. Choose a smaller image.');
    }
    return blob;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export async function uploadCompletionPhoto(params: {
  companyId: string;
  userId: string;
  storeDate: string;
  file: File;
}): Promise<string> {
  const compressed = await compressImageToJpeg(params.file);
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const path = `${params.companyId}/${params.userId}/${params.storeDate}/${id}.jpg`;

  const { error } = await supabase.storage
    .from('completion-photos')
    .upload(path, compressed, {
      contentType: 'image/jpeg',
      upsert: false,
    });

  if (error) {
    throw new Error(error.message || 'Photo upload failed. Please try again.');
  }

  return path;
}

export async function getSignedPhotoUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from('completion-photos')
    .createSignedUrl(path, 300);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || 'Could not load photo preview.');
  }
  return data.signedUrl;
}
