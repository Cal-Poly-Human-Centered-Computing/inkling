import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('$lib/server/study', () => ({
  getParticipant: vi.fn(),
  getStudyConsentDescription: vi.fn(),
  getStudyClient: vi.fn(),
  getStudyResponse: vi.fn(),
  getTaskSummaries: vi.fn(),
  requireParticipant: vi.fn()
}));

import {
  getStudyConsentDescription,
  getStudyResponse,
  getTaskSummaries,
  requireParticipant
} from '$lib/server/study';
import { getParticipant } from '$lib/server/study';
import { load } from './+page.server';

const studyId = '00000000-0000-4000-8000-000000000001';

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getParticipant).mockResolvedValue({ id: 'participant', study_id: studyId } as never);
  vi.mocked(getStudyConsentDescription).mockResolvedValue(null);
  vi.mocked(requireParticipant).mockResolvedValue({
    user: { id: 'user' },
    participant: { id: 'participant', study_id: studyId }
  } as never);
  vi.mocked(getStudyResponse).mockResolvedValue(null);
});

test('redirects participants to the device questionnaire before loading tasks', async () => {
  await expect(
    load({
      locals: { user: { id: 'user' } },
      url: new URL(`/study?study=${studyId}`, 'http://localhost')
    } as never)
  ).rejects.toMatchObject({
    status: 303,
    location: `/study/devices?study=${studyId}`
  });

  expect(getStudyResponse).toHaveBeenCalledWith('participant', 'devices');
  expect(getTaskSummaries).not.toHaveBeenCalled();
});

test('requires a consent response before task access when consent is configured', async () => {
  vi.mocked(getStudyConsentDescription).mockResolvedValue({
    type: 'doc',
    content: [{ type: 'paragraph' }]
  });
  vi.mocked(getStudyResponse).mockImplementation(async (_participantId, instrumentId) =>
    instrumentId === 'devices' ? { id: 2, answers: { selected: [] } } : null
  );

  await expect(
    load({
      locals: { user: { id: 'user' } },
      url: new URL(`/study?study=${studyId}`, 'http://localhost')
    } as never)
  ).rejects.toMatchObject({
    status: 303,
    location: `/study/devices?study=${studyId}`
  });

  expect(getStudyResponse).toHaveBeenCalledWith('participant', 'consent');
  expect(getTaskSummaries).not.toHaveBeenCalled();
});
