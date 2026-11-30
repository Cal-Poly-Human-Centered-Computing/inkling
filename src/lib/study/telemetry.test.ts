import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStudyTelemetry } from './telemetry';

const taskId = '00000000-0000-4000-8000-000000000002';

describe('study telemetry snapshots', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ highest_seq: null })
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stores only code in start and end snapshots', async () => {
    const telemetry = createStudyTelemetry('00000000-0000-4000-8000-000000000001');
    const state = {
      code: '{"data":{"name":"dataset"}}',
      canvas: { objects: [{ type: 'i-text', text: 'annotation' }] }
    };

    await telemetry.startTask(taskId, state, 'sketch', ['code', 'sketch', 'nl']);
    await telemetry.finishTask(taskId, state);

    const snapshots = fetchMock.mock.calls
      .filter(([url]) => String(url).startsWith('/api/study/snapshots'))
      .map(([, request]) => JSON.parse(request.body as string));
    expect(snapshots.map(({ reason, state: snapshotState }) => [reason, snapshotState])).toEqual([
      ['start', { code: state.code }],
      ['end', { code: state.code }]
    ]);
  });

  it('sends image-bearing event batches without keepalive', async () => {
    const telemetry = createStudyTelemetry('00000000-0000-4000-8000-000000000001');
    const state = { code: '', canvas: { objects: [] } };

    await telemetry.startTask(taskId, state, 'sketch', ['code', 'sketch', 'nl']);
    fetchMock.mockClear();
    telemetry.logEvent(taskId, {
      event_type: 'apply_changes',
      payload: { code: '', chat_message: null, image_data_url: 'data:image/png;base64,aGVsbG8=' }
    });
    telemetry.logEvent(taskId, {
      event_type: 'apply_changes',
      payload: { code: '', chat_message: null, image_data_url: 'data:image/png;base64,d29ybGQ=' }
    });

    await telemetry.flush();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());

    const request = fetchMock.mock.calls[0][1] as RequestInit;
    const body = JSON.parse(request.body as string);
    expect(
      body.events.filter((event: { event_type: string }) => event.event_type === 'apply_changes')
    ).toHaveLength(2);
    expect(fetchMock.mock.calls.every(([, request]) => request.keepalive !== true)).toBe(true);
  });
});
