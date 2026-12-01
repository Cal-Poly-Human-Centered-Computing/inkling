import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('$lib/server/study', () => ({
  getTask: vi.fn(),
  requireParticipant: vi.fn()
}));

import { getTask, requireParticipant } from '$lib/server/study';
import { GET } from '../../../routes/api/study/task/[taskId]/+server';

const studyId = '00000000-0000-4000-8000-000000000001';
const taskId = '00000000-0000-4000-8000-000000000002';
const task = {
  id: taskId,
  study_id: studyId,
  position: 1,
  title: 'Task',
  description: 'Instructions',
  starting_code: null,
  restricted: false,
  dataset_url: null,
  dataset_text: null,
  dataset_name: null,
  created_at: '',
  updated_at: ''
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requireParticipant).mockResolvedValue({
    user: { id: 'user' },
    participant: { study_id: studyId }
  } as never);
});

it('returns the requested task for the authenticated participant study', async () => {
  vi.mocked(getTask).mockResolvedValue(task as never);
  const response = await GET({
    locals: { user: { id: 'user' } },
    params: { taskId },
    url: new URL(`http://localhost/api/study/task/${taskId}?study=${studyId}`)
  } as Parameters<typeof GET>[0]);

  expect(getTask).toHaveBeenCalledWith(taskId, studyId);
  await expect(response.json()).resolves.toEqual(task);
});

it('returns not found when the task does not belong to the participant study', async () => {
  vi.mocked(getTask).mockResolvedValue(null);
  const response = GET({
    locals: { user: { id: 'user' } },
    params: { taskId },
    url: new URL(`http://localhost/api/study/task/${taskId}?study=${studyId}`)
  } as Parameters<typeof GET>[0]);

  await expect(response).rejects.toMatchObject({ status: 404 });
});
