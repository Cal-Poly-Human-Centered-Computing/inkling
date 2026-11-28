import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('$lib/server/admin', () => ({ isAdmin: vi.fn() }));
vi.mock('$lib/server/study', () => ({ getStudyClient: vi.fn() }));

import { isAdmin } from '$lib/server/admin';
import { getStudyClient } from '$lib/server/study';
import { actions, load } from './+page.server';

const studyId = '00000000-0000-4000-8000-000000000001';
const taskId = '00000000-0000-4000-8000-000000000002';
const task = {
  id: taskId,
  study_id: studyId,
  position: 1,
  title: 'First task',
  description: { type: 'doc', content: [{ type: 'paragraph' }] },
  starting_code: 'const x = 1;',
  restricted: true,
  dataset_url: 'https://example.com/data.csv',
  dataset_text: null,
  dataset_name: 'data.csv',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z'
};
const query = {
  select: vi.fn(),
  eq: vi.fn(),
  neq: vi.fn(),
  delete: vi.fn(),
  maybeSingle: vi.fn(),
  update: vi.fn(),
  order: vi.fn(),
  rpc: vi.fn()
};

function makeEvent(formFields: Record<string, string | File>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(formFields)) formData.append(key, value);
  return {
    locals: { user: { email: 'admin@example.com' } },
    params: { studyId, taskId },
    request: new Request(`http://localhost/admin/studies/${studyId}/tasks/${taskId}?/save`, {
      method: 'POST',
      body: formData
    })
  } as Parameters<(typeof actions)['save']>[0];
}

function validFormData(overrides: Record<string, string | File> = {}) {
  return {
    title: 'First task',
    description: JSON.stringify(task.description),
    starting_code: task.starting_code!,
    restricted: 'on',
    dataset_source: 'url',
    dataset_url: task.dataset_url!,
    ...overrides
  };
}

function mockExistingTaskAndUpdate(
  existingTask: { dataset_text: string | null; dataset_name: string | null } = task
) {
  query.maybeSingle.mockResolvedValueOnce({
    data: {
      id: taskId,
      dataset_text: existingTask.dataset_text,
      dataset_name: existingTask.dataset_name
    },
    error: null
  });
  query.maybeSingle.mockResolvedValueOnce({ data: { id: taskId }, error: null });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(isAdmin).mockReturnValue(true);
  for (const method of Object.values(query)) method.mockReturnValue(query);
  query.maybeSingle.mockResolvedValue({ data: task, error: null });
  vi.mocked(getStudyClient).mockReturnValue({
    from: vi.fn(() => query),
    rpc: query.rpc
  } as never);
});

test('loads task fields for an admin when the task belongs to the study', async () => {
  await expect(
    load({
      locals: { user: { email: 'admin@example.com' } },
      params: { studyId, taskId }
    } as Parameters<typeof load>[0])
  ).resolves.toEqual({ task });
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

test('deletes an uploaded dataset and keeps the task', async () => {
  await expect(actions.deleteDataset(makeEvent({}))).rejects.toMatchObject({
    status: 303,
    location: `/admin/studies/${studyId}/tasks/${taskId}`
  });
  expect(query.update).toHaveBeenCalledWith({ dataset_text: null, dataset_name: null });
  expect(query.eq).toHaveBeenNthCalledWith(1, 'study_id', studyId);
  expect(query.eq).toHaveBeenNthCalledWith(2, 'id', taskId);
});

test('deletes a task and redirects to the study admin page', async () => {
  const remainingTaskIds = ['00000000-0000-4000-8000-000000000003'];
  query.order.mockResolvedValueOnce({
    data: remainingTaskIds.map((id) => ({ id })),
    error: null
  });
  query.rpc.mockResolvedValueOnce({ error: null });

  await expect(actions.deleteTask(makeEvent({}))).rejects.toMatchObject({
    status: 303,
    location: '/admin'
  });
  expect(query.delete).toHaveBeenCalledOnce();
  expect(query.eq).toHaveBeenNthCalledWith(1, 'study_id', studyId);
  expect(query.eq).toHaveBeenNthCalledWith(2, 'id', taskId);
  expect(query.order).toHaveBeenCalledWith('position', { ascending: true });
  expect(query.rpc).toHaveBeenCalledWith('reorder_study_tasks', {
    p_study_id: studyId,
    p_task_ids: remainingTaskIds
  });
});

test('preserves tasks that have participant activity', async () => {
  query.maybeSingle.mockResolvedValueOnce({
    data: null,
    error: { code: '23503', message: 'foreign key violation' }
  });
  const result = await actions.deleteTask(makeEvent({}));
  expect(result).toMatchObject({
    status: 409,
    data: { message: 'This task has participant activity and cannot be deleted.' }
  });
});

test('checks admin permissions before deleting a task', async () => {
  vi.mocked(isAdmin).mockReturnValue(false);
  await expect(actions.deleteTask(makeEvent({}))).rejects.toMatchObject({ status: 403 });
  expect(query.delete).not.toHaveBeenCalled();
});

test('checks admin permissions before deleting an uploaded dataset', async () => {
  vi.mocked(isAdmin).mockReturnValue(false);
  await expect(actions.deleteDataset(makeEvent({}))).rejects.toMatchObject({ status: 403 });
  expect(query.update).not.toHaveBeenCalled();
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

test('saves editable task fields and redirects back to the task', async () => {
  mockExistingTaskAndUpdate();

  await expect(actions.save(makeEvent(validFormData()))).rejects.toMatchObject({
    status: 303,
    location: `/admin/studies/${studyId}/tasks/${taskId}`
  });
  expect(query.update).toHaveBeenCalledWith({
    title: 'First task',
    description: task.description,
    starting_code: task.starting_code,
    restricted: true,
    dataset_url: task.dataset_url,
    dataset_text: null,
    dataset_name: null
  });
});

test('preserves whitespace in starting code and stores uploaded file contents and name', async () => {
  mockExistingTaskAndUpdate();
  const startingCode = '\n  const value = 1;\n';
  const datasetText = 'a,b\n 1,2\n';
  const datasetFile = new File([datasetText], 'data.csv', { type: 'text/csv' });

  await expect(
    actions.save(
      makeEvent(
        validFormData({
          starting_code: startingCode,
          dataset_source: 'file',
          dataset_file: datasetFile
        })
      )
    )
  ).rejects.toMatchObject({ status: 303 });

  expect(query.update).toHaveBeenCalledWith(
    expect.objectContaining({
      starting_code: startingCode,
      dataset_url: null,
      dataset_text: datasetText,
      dataset_name: 'data.csv'
    })
  );
});

test('preserves an existing uploaded dataset when no replacement file is selected', async () => {
  const existingFileTask = {
    ...task,
    dataset_url: null,
    dataset_text: 'value\none\n',
    dataset_name: 'existing.csv'
  };
  mockExistingTaskAndUpdate(existingFileTask);

  await expect(
    actions.save(makeEvent(validFormData({ dataset_source: 'file', dataset_url: '' })))
  ).rejects.toMatchObject({ status: 303 });

  expect(query.update).toHaveBeenCalledWith(
    expect.objectContaining({
      dataset_url: null,
      dataset_text: existingFileTask.dataset_text,
      dataset_name: existingFileTask.dataset_name
    })
  );
});

test('rejects invalid uploaded data without attempting an update', async () => {
  query.maybeSingle.mockResolvedValueOnce({
    data: { id: taskId, dataset_text: null, dataset_name: null },
    error: null
  });
  const invalidFile = new File(['not json'], 'data.json', { type: 'application/json' });
  const result = await actions.save(
    makeEvent(validFormData({ dataset_source: 'file', dataset_file: invalidFile }))
  );
  expect(result).toMatchObject({ status: 400 });
  expect(query.update).not.toHaveBeenCalled();
});

test('rejects invalid dataset URLs without attempting an update', async () => {
  const result = await actions.save(
    makeEvent(validFormData({ dataset_url: 'file://local/data.csv' }))
  );
  expect(result).toMatchObject({ status: 400 });
  expect(query.update).not.toHaveBeenCalled();
});

test('checks admin permissions before saving', async () => {
  vi.mocked(isAdmin).mockReturnValue(false);
  await expect(actions.save(makeEvent(validFormData()))).rejects.toMatchObject({ status: 403 });
  expect(query.update).not.toHaveBeenCalled();
});
