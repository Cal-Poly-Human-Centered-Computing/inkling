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
      canvas: { objects: [{ type: 'i-text', text: 'annotation' }] },
      nl: ['make a chart']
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
});
