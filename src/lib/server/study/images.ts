import { error } from '@sveltejs/kit';
import { createHash } from 'node:crypto';
import { getStudyClient } from './index';

const MAX_CANVAS_IMAGE_BYTES = 5 * 1024 * 1024;

type MediaType = 'image/gif' | 'image/jpeg' | 'image/png' | 'image/webp';

const MEDIA_TYPE_EXTENSIONS: Record<MediaType, string> = {
  'image/gif': 'gif',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};

export function parseCanvasImageDataUrl(value: unknown) {
  if (typeof value !== 'string') throw error(400, 'Invalid canvas image.');

  const separator = value.indexOf(',');
  if (separator < 0) throw error(400, 'Invalid canvas image.');
  const header = value.slice(0, separator);
  const base64 = value.slice(separator + 1);
  const match = /^data:(image\/(?:gif|jpeg|png|webp));base64$/.exec(header);
  if (
    !match ||
    base64.length === 0 ||
    base64.length > Math.ceil(MAX_CANVAS_IMAGE_BYTES / 3) * 4 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)
  ) {
    throw error(400, 'Invalid canvas image.');
  }

  const bytes = Buffer.from(base64, 'base64');
  if (
    bytes.length === 0 ||
    bytes.length > MAX_CANVAS_IMAGE_BYTES ||
    bytes.toString('base64') !== base64
  ) {
    throw error(400, 'Invalid canvas image.');
  }

  return { bytes, mediaType: match[1] as MediaType };
}

export type ParsedCanvasImage = ReturnType<typeof parseCanvasImageDataUrl>;

export async function uploadCanvasImage(
  participantId: string,
  taskId: string,
  timestamp: string | null,
  image: ParsedCanvasImage
) {
  const { bytes, mediaType } = image;
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const fileTimestamp = (timestamp ? new Date(timestamp) : new Date())
    .toISOString()
    .replace(/:/g, '-');
  const path = `${participantId}/${taskId}/${fileTimestamp}.${MEDIA_TYPE_EXTENSIONS[mediaType]}`;
  const { error: uploadError } = await getStudyClient()
    .storage.from('canvas-images')
    .upload(path, bytes, { contentType: mediaType, upsert: true });
  if (uploadError) throw uploadError;

  return {
    image_path: path,
    image_sha256: sha256,
    image_media_type: mediaType
  };
}

export async function persistApplyChangesPayload(
  participantId: string,
  taskId: string,
  timestamp: string | null,
  payload: Record<string, unknown>
) {
  const { image_data_url: imageDataUrl, ...persistedPayload } = payload;
  const hasImage = imageDataUrl !== undefined && imageDataUrl !== null;
  let imageMetadata: Awaited<ReturnType<typeof uploadCanvasImage>> | null = null;
  let imageUploadFailed = false;
  if (hasImage) {
    try {
      const parsedImage = parseCanvasImageDataUrl(imageDataUrl);
      imageMetadata = await uploadCanvasImage(participantId, taskId, timestamp, parsedImage);
    } catch (uploadError) {
      imageUploadFailed = true;
      console.warn('[study] apply_changes image upload failed:', uploadError);
    }
  }

  return {
    ...persistedPayload,
    image_path: imageMetadata?.image_path ?? null,
    image_sha256: imageMetadata?.image_sha256 ?? null,
    image_media_type: imageMetadata?.image_media_type ?? null,
    image_upload_failed: imageUploadFailed
  };
}
