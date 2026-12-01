import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('$lib/server/study', () => ({
  clearStudyEntryCookie: vi.fn(),
  getParticipant: vi.fn(),
  getStudyClient: vi.fn()
}));
vi.mock('$lib/server/study/enrollment', () => ({
  enrollParticipant: vi.fn()
}));

import { getParticipant, getStudyClient } from '$lib/server/study';
import { enrollParticipant } from '$lib/server/study/enrollment';
import { load } from './+page.server';

const studyId = '00000000-0000-4000-8000-000000000001';

beforeEach(() => {
  vi.resetAllMocks();
});

test('returns participants to their study without looking up an access code', async () => {
  vi.mocked(getParticipant).mockResolvedValue({
    id: 'participant',
    user_id: 'user',
    study_id: studyId,
    study_group: 'sketch',
    seq_number: 1,
    status: 'in_progress',
    consented_at: null,
    created_at: '',
    completed_at: null
  });

  const event = {
    locals: { user: { id: 'user' } },
    url: new URL(`/study/start?study=${studyId}`, 'http://localhost'),
    cookies: { delete: vi.fn() }
  } as unknown as Parameters<typeof load>[0];

  await expect(load(event)).rejects.toMatchObject({
    status: 303,
    location: `/study?study=${studyId}`
  });
  expect(getStudyClient).not.toHaveBeenCalled();
  expect(enrollParticipant).not.toHaveBeenCalled();
});
