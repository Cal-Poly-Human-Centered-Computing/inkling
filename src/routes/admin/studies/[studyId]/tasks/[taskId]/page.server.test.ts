import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('$lib/server/admin', () => ({ isAdmin: vi.fn() }));
vi.mock('$lib/server/study', () => ({ getStudyClient: vi.fn() }));

import { isAdmin } from '$lib/server/admin';
import { getStudyClient } from '$lib/server/study';
import { load } from './+page.server';

const studyId = '00000000-0000-4000-8000-000000000001';
const taskId = '00000000-0000-4000-8000-000000000002';
const query = {
  select: vi.fn(),
  eq: vi.fn(),
  maybeSingle: vi.fn()
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(isAdmin).mockReturnValue(true);
  for (const method of Object.values(query)) method.mockReturnValue(query);
  query.maybeSingle.mockResolvedValue({ data: { id: taskId }, error: null });
  vi.mocked(getStudyClient).mockReturnValue({ from: vi.fn(() => query) } as never);
});

test('allows an admin to navigate to a task belonging to the study', async () => {
  await expect(
    load({
      locals: { user: { email: 'admin@example.com' } },
      params: { studyId, taskId }
    } as Parameters<typeof load>[0])
  ).resolves.toBeUndefined();
  expect(query.eq).toHaveBeenNthCalledWith(1, 'study_id', studyId);
  expect(query.eq).toHaveBeenNthCalledWith(2, 'id', taskId);
});

test('forbids non-admins from the task route', async () => {
  vi.mocked(isAdmin).mockReturnValue(false);
  await expect(
    load({
      locals: { user: null },
      params: { studyId, taskId }
    } as Parameters<typeof load>[0])
  ).rejects.toMatchObject({ status: 403 });
  expect(getStudyClient).not.toHaveBeenCalled();
});

test('returns not found when the task does not belong to the study', async () => {
  query.maybeSingle.mockResolvedValue({ data: null, error: null });
  await expect(
    load({
      locals: { user: { email: 'admin@example.com' } },
      params: { studyId, taskId }
    } as Parameters<typeof load>[0])
  ).rejects.toMatchObject({ status: 404 });
});
