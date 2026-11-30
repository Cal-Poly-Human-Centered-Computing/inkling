import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('$lib/server/study', () => ({
  requireParticipant: vi.fn(),
  saveStudyResponse: vi.fn()
}));

import { requireParticipant, saveStudyResponse } from '$lib/server/study';
import { POST } from './+server';

const studyId = '00000000-0000-4000-8000-000000000001';
const participant = { id: 'participant', study_id: studyId };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requireParticipant).mockResolvedValue({
    user: { id: 'user' },
    participant
  } as never);
});

function eventFor(body: unknown) {
  return {
    locals: { user: { id: 'user' } },
    url: new URL(`/api/study/devices?study=${studyId}`, 'http://localhost'),
    request: new Request('http://localhost/api/study/devices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
  } as unknown as Parameters<typeof POST>[0];
}

test('stores the selected devices', async () => {
  const response = await POST(eventFor({ selected: ['keyboard', 'stylus'] }));

  expect(response.status).toBe(200);
  expect(saveStudyResponse).toHaveBeenCalledWith(participant.id, 'devices', {
    selected: ['keyboard', 'stylus']
  });
});

test('accepts an empty selection and rejects unknown devices', async () => {
  const response = await POST(eventFor({ selected: [] }));

  expect(response.status).toBe(200);
  expect(saveStudyResponse).toHaveBeenCalledWith(participant.id, 'devices', { selected: [] });
  await expect(POST(eventFor({ selected: ['other'] }))).rejects.toMatchObject({ status: 400 });
});

test('rejects duplicate device selections', async () => {
  await expect(POST(eventFor({ selected: ['keyboard', 'keyboard'] }))).rejects.toMatchObject({
    status: 400
  });
  expect(saveStudyResponse).not.toHaveBeenCalled();
});
