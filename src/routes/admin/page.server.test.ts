import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('$lib/server/admin', () => ({ isAdmin: vi.fn() }));
vi.mock('$lib/server/study', () => ({ getStudyClient: vi.fn() }));

import { isAdmin } from '$lib/server/admin';
import { getStudyClient } from '$lib/server/study';
import { actions, load } from './+page.server';

const query = {
  select: vi.fn(),
  order: vi.fn(),
  insert: vi.fn(),
  single: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
  maybeSingle: vi.fn(),
  limit: vi.fn(),
  rpc: vi.fn()
};
const studyId = '00000000-0000-4000-8000-000000000001';
const taskId = '00000000-0000-4000-8000-000000000002';
const consentDescription = {
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Consent terms' }] }]
};
const values = {
  name: 'New study',
  description: 'Study description',
  consent_description: consentDescription,
  enrollment_open: true,
  access_code: 'abc123_-'
};

function studyFormFields() {
  return {
    name: values.name,
    study_description: values.description,
    description: JSON.stringify(values.consent_description),
    enrollment_open: 'on',
    access_code: values.access_code
  };
}

function makeEvent(action: keyof typeof actions, formData: Record<string, string>) {
  const body = new URLSearchParams(formData);
  return {
    locals: { user: { email: 'admin@example.com' } },
    request: new Request(`http://localhost/admin?/${action}`, {
      method: 'POST',
      body
    })
  } as Parameters<(typeof actions)[typeof action]>[0];
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(isAdmin).mockReturnValue(true);
  for (const method of Object.values(query)) method.mockReturnValue(query);
  query.order.mockResolvedValue({ data: [], error: null });
  query.single.mockResolvedValue({ data: { id: studyId }, error: null });
  query.maybeSingle.mockResolvedValue({ data: { id: studyId }, error: null });
  vi.mocked(getStudyClient).mockReturnValue({
    from: vi.fn(() => query),
    rpc: query.rpc
  } as never);
});

test('loads studies for admins and rejects non-admins', async () => {
  await expect(
    load({ locals: { user: { email: 'admin@example.com' } } } as Parameters<typeof load>[0])
  ).resolves.toEqual({ studies: [] });

  vi.mocked(isAdmin).mockReturnValue(false);
  await expect(
    load({ locals: { user: null } } as Parameters<typeof load>[0])
  ).rejects.toMatchObject({ status: 403 });
});

test('loads ordered task summaries for each study', async () => {
  const study = {
    id: studyId,
    name: 'New study',
    description: null,
    consent_description: null,
    enrollment_open: false,
    access_code: null,
    created_at: '',
    updated_at: ''
  };
  const tasks = [
    { id: 'later', study_id: studyId, position: 2, title: 'Second', restricted: true },
    { id: 'earlier', study_id: studyId, position: 1, title: 'First', restricted: false }
  ];
  query.order
    .mockResolvedValueOnce({ data: [study], error: null })
    .mockResolvedValueOnce({ data: tasks, error: null });

  await expect(
    load({ locals: { user: { email: 'admin@example.com' } } } as Parameters<typeof load>[0])
  ).resolves.toMatchObject({ studies: [{ tasks }] });
  expect(query.order).toHaveBeenNthCalledWith(2, 'position', { ascending: true });
});

test('creates a study using validated fields and redirects to admin', async () => {
  await expect(actions.create(makeEvent('create', studyFormFields()))).rejects.toMatchObject({
    status: 303,
    location: '/admin'
  });
  expect(query.insert).toHaveBeenCalledWith(values);
});

test('updates a study using validated fields and redirects to admin', async () => {
  await expect(
    actions.update(
      makeEvent('update', {
        id: studyId,
        ...studyFormFields()
      })
    )
  ).rejects.toMatchObject({ status: 303, location: '/admin' });
  expect(query.update).toHaveBeenCalledWith(values);
  expect(query.eq).toHaveBeenCalledWith('id', studyId);
});

test('creates a blank task at the next position and redirects to its editor', async () => {
  query.order.mockReturnValue(query);
  query.maybeSingle
    .mockResolvedValueOnce({ data: { id: studyId }, error: null })
    .mockResolvedValueOnce({ data: { position: 2 }, error: null });
  query.single.mockResolvedValueOnce({ data: { id: taskId }, error: null });

  await expect(
    actions.createTask(makeEvent('createTask', { study_id: studyId }))
  ).rejects.toMatchObject({
    status: 303,
    location: `/admin/studies/${studyId}/tasks/${taskId}`
  });
  expect(query.insert).toHaveBeenCalledWith({
    study_id: studyId,
    position: 3,
    title: '',
    restricted: false
  });
  expect(query.limit).toHaveBeenCalledWith(1);
});

test('persists a reordered task list through the atomic reorder function', async () => {
  const taskIds = ['00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000004'];
  const request = new Request('http://localhost/admin?/reorderTasks', {
    method: 'POST',
    body: new URLSearchParams([
      ['study_id', studyId],
      ['task_ids', taskIds[0]],
      ['task_ids', taskIds[1]]
    ])
  });

  await expect(
    actions.reorderTasks({
      locals: { user: { email: 'admin@example.com' } },
      request
    } as Parameters<(typeof actions)['reorderTasks']>[0])
  ).resolves.toEqual({ action: 'reorderTasks', studyId, success: true });
  expect(query.rpc).toHaveBeenCalledWith('reorder_study_tasks', {
    p_study_id: studyId,
    p_task_ids: taskIds
  });
});

test('rejects invalid reordered task IDs without calling the database', async () => {
  const request = new Request('http://localhost/admin?/reorderTasks', {
    method: 'POST',
    body: new URLSearchParams([
      ['study_id', studyId],
      ['task_ids', 'not-a-uuid']
    ])
  });
  const result = await actions.reorderTasks({
    locals: { user: { email: 'admin@example.com' } },
    request
  } as Parameters<(typeof actions)['reorderTasks']>[0]);

  expect(result).toMatchObject({ status: 400 });
  expect(query.rpc).not.toHaveBeenCalled();
});

test('reports when the database locks task order after participant enrollment', async () => {
  query.rpc.mockResolvedValueOnce({ error: { message: 'study_has_participants' } });
  const result = await actions.reorderTasks({
    locals: { user: { email: 'admin@example.com' } },
    request: new Request('http://localhost/admin?/reorderTasks', {
      method: 'POST',
      body: new URLSearchParams([
        ['study_id', studyId],
        ['task_ids', taskId]
      ])
    })
  } as Parameters<(typeof actions)['reorderTasks']>[0]);

  expect(result).toMatchObject({
    status: 409,
    data: {
      action: 'reorderTasks',
      studyId,
      message: 'Task order is locked because participants have enrolled in this study.'
    }
  });
});

test('rejects invalid study fields without writing', async () => {
  const result = await actions.create(makeEvent('create', { name: '', access_code: 'short' }));
  expect(result).toMatchObject({ status: 400 });
  expect(query.insert).not.toHaveBeenCalled();
});

test('rejects malformed consent rich-text without writing', async () => {
  const result = await actions.create(
    makeEvent('create', {
      ...studyFormFields(),
      description: '{"type":"paragraph"}'
    })
  );
  expect(result).toMatchObject({ status: 400 });
  expect(query.insert).not.toHaveBeenCalled();
});

test('stores an empty consent editor as null', async () => {
  await expect(
    actions.create(
      makeEvent('create', {
        ...studyFormFields(),
        description: JSON.stringify({ type: 'doc', content: [{ type: 'paragraph' }] })
      })
    )
  ).rejects.toMatchObject({ status: 303, location: '/admin' });
  expect(query.insert).toHaveBeenCalledWith({ ...values, consent_description: null });
});

test('checks admin permissions again before mutations', async () => {
  vi.mocked(isAdmin).mockReturnValue(false);
  await expect(actions.create(makeEvent('create', { name: 'Blocked' }))).rejects.toMatchObject({
    status: 403
  });
  await expect(
    actions.createTask(makeEvent('createTask', { study_id: studyId }))
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    actions.reorderTasks({
      locals: { user: null },
      request: new Request('http://localhost/admin?/reorderTasks', {
        method: 'POST',
        body: new URLSearchParams([['study_id', studyId]])
      })
    } as Parameters<(typeof actions)['reorderTasks']>[0])
  ).rejects.toMatchObject({ status: 403 });
  expect(query.insert).not.toHaveBeenCalled();
  expect(query.rpc).not.toHaveBeenCalled();
});
