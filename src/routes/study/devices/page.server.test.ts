import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('$lib/server/study', () => ({
  getStudyResponse: vi.fn(),
  requireParticipant: vi.fn()
}));

import { getStudyResponse, requireParticipant } from '$lib/server/study';
import { load } from './+page.server';

const studyId = '00000000-0000-4000-8000-000000000001';
const participant = { id: 'participant', study_id: studyId };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requireParticipant).mockResolvedValue({
    user: { id: 'user' },
    participant
  } as never);
});

test('returns the study id when a device response is missing', async () => {
  vi.mocked(getStudyResponse).mockResolvedValue(null);

  await expect(
    load({
      locals: { user: { id: 'user' } },
      url: new URL(`/study/devices?study=${studyId}`, 'http://localhost')
    } as never)
  ).resolves.toEqual({ studyId });

  expect(getStudyResponse).toHaveBeenCalledWith(participant.id, 'devices');
});

test('redirects participants who already submitted their device response', async () => {
  vi.mocked(getStudyResponse).mockResolvedValue({ id: 1, answers: {} });

  await expect(
    load({
      locals: { user: { id: 'user' } },
      url: new URL(`/study/devices?study=${studyId}`, 'http://localhost')
    } as never)
  ).rejects.toMatchObject({ status: 303, location: `/study?study=${studyId}` });
});
