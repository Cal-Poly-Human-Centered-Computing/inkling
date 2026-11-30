import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('$lib/server/study', () => ({
  getStudyConsentDescription: vi.fn(),
  requireParticipant: vi.fn(),
  saveStudyResponse: vi.fn()
}));

import {
  getStudyConsentDescription,
  requireParticipant,
  saveStudyResponse
} from '$lib/server/study';
import { POST } from './+server';

const studyId = '00000000-0000-4000-8000-000000000001';
const participant = { id: 'participant', study_id: studyId };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requireParticipant).mockResolvedValue({
    user: { id: 'user' },
    participant
  } as never);
  vi.mocked(getStudyConsentDescription).mockResolvedValue({
    type: 'doc',
    content: [{ type: 'paragraph' }]
  });
});

function eventFor(body: unknown) {
  return {
    locals: { user: { id: 'user' } },
    url: new URL(`/api/study/consent?study=${studyId}`, 'http://localhost'),
    request: new Request('http://localhost/api/study/consent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
  } as unknown as Parameters<typeof POST>[0];
}

test('saves an unchecked consent answer', async () => {
  const response = await POST(eventFor({ accepted: false }));

  expect(response.status).toBe(200);
  expect(saveStudyResponse).toHaveBeenCalledWith(participant.id, 'consent', { accepted: false });
});

test('rejects a missing consent form or non-boolean answer', async () => {
  vi.mocked(getStudyConsentDescription).mockResolvedValue(null);
  await expect(POST(eventFor({ accepted: true }))).rejects.toMatchObject({ status: 400 });

  vi.mocked(getStudyConsentDescription).mockResolvedValue({
    type: 'doc',
    content: [{ type: 'paragraph' }]
  });
  await expect(POST(eventFor({ accepted: 'yes' }))).rejects.toMatchObject({ status: 400 });
  expect(saveStudyResponse).not.toHaveBeenCalled();
});
