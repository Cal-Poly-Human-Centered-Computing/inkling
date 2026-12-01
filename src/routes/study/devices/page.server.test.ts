import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('$lib/server/study', () => ({
  getStudyConsentDescription: vi.fn(),
  getStudyResponse: vi.fn(),
  requireParticipant: vi.fn()
}));

import {
  getStudyConsentDescription,
  getStudyResponse,
  requireParticipant
} from '$lib/server/study';
import { load } from './+page.server';

const studyId = '00000000-0000-4000-8000-000000000001';
const participant = { id: 'participant', study_id: studyId };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requireParticipant).mockResolvedValue({
    user: { id: 'user' },
    participant
  } as never);
  vi.mocked(getStudyConsentDescription).mockResolvedValue(null);
  vi.mocked(getStudyResponse).mockResolvedValue(null);
});

test('returns the study id when a device response is missing', async () => {
  await expect(
    load({
      locals: { user: { id: 'user' } },
      url: new URL(`/study/devices?study=${studyId}`, 'http://localhost')
    } as never)
  ).resolves.toEqual({ studyId, consentDescription: null, needsConsent: false });

  expect(getStudyConsentDescription).toHaveBeenCalledWith(studyId);
  expect(getStudyResponse).toHaveBeenCalledWith(participant.id, 'consent');
  expect(getStudyResponse).toHaveBeenCalledWith(participant.id, 'devices');
});

test('redirects participants who already submitted their device response', async () => {
  vi.mocked(getStudyResponse).mockImplementation(async (_participantId, instrumentId) =>
    instrumentId === 'devices' ? { id: 1, answers: {} } : null
  );

  await expect(
    load({
      locals: { user: { id: 'user' } },
      url: new URL(`/study/devices?study=${studyId}`, 'http://localhost')
    } as never)
  ).rejects.toMatchObject({ status: 303, location: `/study?study=${studyId}` });
});

test('shows configured consent before device selection when unanswered', async () => {
  const consentDescription = { type: 'doc', content: [{ type: 'paragraph' }] };
  vi.mocked(getStudyConsentDescription).mockResolvedValue(consentDescription);

  await expect(
    load({
      locals: { user: { id: 'user' } },
      url: new URL(`/study/devices?study=${studyId}`, 'http://localhost')
    } as never)
  ).resolves.toEqual({ studyId, consentDescription, needsConsent: true });
});
