import { decode } from 'base64-arraybuffer';
import * as ImageManipulator from 'expo-image-manipulator';
import { supabase } from '../lib/supabase';

const MAX_DIMENSION = 1280;
const JPEG_QUALITY = 0.72;

export async function uploadCompletionPhotoFromUri(params: {
  companyId: string;
  userId: string;
  storeDate: string;
  uri: string;
  width?: number;
  height?: number;
}): Promise<string> {
  const actions: ImageManipulator.Action[] = [];
  if (params.width && params.height && Math.max(params.width, params.height) > MAX_DIMENSION) {
    if (params.width >= params.height) {
      actions.push({ resize: { width: MAX_DIMENSION } });
    } else {
      actions.push({ resize: { height: MAX_DIMENSION } });
    }
  } else if (!params.width || !params.height) {
    actions.push({ resize: { width: MAX_DIMENSION } });
  }

  const manipulated = await ImageManipulator.manipulateAsync(params.uri, actions, {
    compress: JPEG_QUALITY,
    format: ImageManipulator.SaveFormat.JPEG,
    base64: true,
  });

  if (!manipulated.base64) {
    throw new Error('Could not prepare photo for upload.');
  }

  const fileBytes = decode(manipulated.base64);
  if (fileBytes.byteLength > 5 * 1024 * 1024) {
    throw new Error('Photo is larger than 5 MB after compression. Choose a smaller image.');
  }

  const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const path = `${params.companyId}/${params.userId}/${params.storeDate}/${uniqueId}.jpg`;

  const { error } = await supabase.storage
    .from('completion-photos')
    .upload(path, fileBytes, {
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
