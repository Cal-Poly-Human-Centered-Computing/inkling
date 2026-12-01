import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: { DISABLE_AUTH: 'false' } }));
vi.mock('$lib/server/study', () => ({ setStudyFlowCookie: vi.fn() }));

import { env } from '$env/dynamic/private';
import { load } from './+layout.server';

beforeEach(() => {
  env.DISABLE_AUTH = 'false';
});

test('requires authentication for study links when auth is disabled', () => {
  env.DISABLE_AUTH = 'true';
  const studyId = 'a81c2d4b-d1a5-4421-a9b0-d87cf8f78ab6';
  const event = {
    locals: { user: null },
    url: new URL(`/study/start?study=${studyId}`, 'http://localhost'),
    cookies: {}
  } as unknown as Parameters<typeof load>[0];

  let redirect: unknown;
  try {
    load(event);
  } catch (err) {
    redirect = err;
  }
  expect(redirect).toMatchObject({
    status: 303,
    location: `/auth?redirect=${encodeURIComponent(`/study/start?study=${studyId}`)}`
  });
});

test('allows non-study URLs when auth is disabled', () => {
  env.DISABLE_AUTH = 'true';
  const event = {
    locals: { user: null },
    url: new URL('/', 'http://localhost'),
    cookies: {}
  } as unknown as Parameters<typeof load>[0];

  expect(load(event)).toEqual({ user: null });
});

test.each(['/admin', '/admin/studies/example/tasks/task'])(
  'requires authentication for %s when auth is disabled',
  (path) => {
    env.DISABLE_AUTH = 'true';
    const event = {
      locals: { user: null },
      url: new URL(path, 'http://localhost'),
      cookies: {}
    } as unknown as Parameters<typeof load>[0];

    let redirect: unknown;
    try {
      load(event);
    } catch (err) {
      redirect = err;
    }
    expect(redirect).toMatchObject({
      status: 303,
      location: `/auth?redirect=${encodeURIComponent(path)}`
    });
  }
);

test('allows signed-in users to access admin routes when auth is disabled', () => {
  env.DISABLE_AUTH = 'true';
  const user = { id: 'user-id' };
  const event = {
    locals: { user },
    url: new URL('/admin', 'http://localhost'),
    cookies: {}
  } as unknown as Parameters<typeof load>[0];

  expect(load(event)).toEqual({ user });
});

test('sends signed-out study visitors to the access-code page before auth', async () => {
  const studyId = 'a81c2d4b-d1a5-4421-a9b0-d87cf8f78ab6';
  const event = {
    locals: { user: null },
    url: new URL(`/study?study=${studyId}`, 'http://localhost'),
    cookies: {}
  } as unknown as Parameters<typeof load>[0];

  let redirect: unknown;
  try {
    await load(event);
  } catch (err) {
    redirect = err;
  }
  expect(redirect).toMatchObject({
    status: 303,
    location: `/study/access?study=${studyId}`
  });
});
