import { expect, test, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: { DISABLE_AUTH: 'false' } }));
vi.mock('$lib/server/study', () => ({ setStudyFlowCookie: vi.fn() }));

import { load } from './+layout.server';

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
