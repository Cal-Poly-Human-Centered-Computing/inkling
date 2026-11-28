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
  maybeSingle: vi.fn()
};
const studyId = '00000000-0000-4000-8000-000000000001';
const values = {
  name: 'New study',
  description: 'Study description',
  enrollment_open: true,
  access_code: 'abc123_-'
};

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
    from: vi.fn(() => query)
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

test('creates a study using validated fields and redirects to admin', async () => {
  await expect(
    actions.create(
      makeEvent('create', {
        ...values,
        enrollment_open: 'on'
      })
    )
  ).rejects.toMatchObject({ status: 303, location: '/admin' });
  expect(query.insert).toHaveBeenCalledWith(values);
});

test('updates a study using validated fields and redirects to admin', async () => {
  await expect(
    actions.update(
      makeEvent('update', {
        id: studyId,
        ...values,
        enrollment_open: 'on'
      })
    )
  ).rejects.toMatchObject({ status: 303, location: '/admin' });
  expect(query.update).toHaveBeenCalledWith(values);
  expect(query.eq).toHaveBeenCalledWith('id', studyId);
});

test('rejects invalid study fields without writing', async () => {
  const result = await actions.create(makeEvent('create', { name: '', access_code: 'short' }));
  expect(result).toMatchObject({ status: 400 });
  expect(query.insert).not.toHaveBeenCalled();
});

test('checks admin permissions again before mutations', async () => {
  vi.mocked(isAdmin).mockReturnValue(false);
  await expect(actions.create(makeEvent('create', { name: 'Blocked' }))).rejects.toMatchObject({
    status: 403
  });
  expect(query.insert).not.toHaveBeenCalled();
});
