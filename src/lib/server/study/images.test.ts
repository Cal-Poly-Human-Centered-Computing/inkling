import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';

const { uploadMock } = vi.hoisted(() => ({ uploadMock: vi.fn() }));

vi.mock('./index', () => ({
  getStudyClient: () => ({
    storage: {
      from: () => ({ upload: uploadMock })
    }
  })
}));

import { parseCanvasImageDataUrl, persistApplyChangesPayload, uploadCanvasImage } from './images';

describe('canvas image storage', () => {
  beforeEach(() => {
    uploadMock.mockReset().mockResolvedValue({ error: null });
  });

  it('parses a supported base64 data URL', () => {
    expect(parseCanvasImageDataUrl('data:image/png;base64,aGVsbG8=')).toEqual({
      bytes: Buffer.from('hello'),
      mediaType: 'image/png'
    });
  });

  it('rejects malformed or unsupported image data URLs', () => {
    expect(() => parseCanvasImageDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toThrow();
    expect(() => parseCanvasImageDataUrl('data:image/png;base64,%%%')).toThrow();
  });

  it('stores the image with its event timestamp in a participant- and task-scoped path', async () => {
    const bytes = Buffer.from('hello');
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const image = parseCanvasImageDataUrl('data:image/png;base64,aGVsbG8=');
    const timestamp = '2026-11-29T20:03:53.650Z';
    const path = 'participant-id/task-id/2026-11-29T20-03-53.650Z.png';

    await expect(uploadCanvasImage('participant-id', 'task-id', timestamp, image)).resolves.toEqual(
      {
        image_path: path,
        image_sha256: sha256,
        image_media_type: 'image/png'
      }
    );
    expect(uploadMock).toHaveBeenCalledExactlyOnceWith(path, bytes, {
      contentType: 'image/png',
      upsert: true
    });
  });

  it('stores image metadata on the event payload without retaining image bytes', async () => {
    const bytes = Buffer.from('hello');
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const payload = await persistApplyChangesPayload(
      'participant-id',
      'task-id',
      '2026-11-29T20:03:53.650Z',
      {
        code: '{"mark":"bar"}',
        chat_message: null,
        image_data_url: 'data:image/png;base64,aGVsbG8='
      }
    );

    expect(payload).toEqual({
      code: '{"mark":"bar"}',
      chat_message: null,
      image_path: 'participant-id/task-id/2026-11-29T20-03-53.650Z.png',
      image_sha256: sha256,
      image_media_type: 'image/png',
      image_upload_failed: false
    });
    expect(uploadMock).toHaveBeenCalledOnce();
  });
});
