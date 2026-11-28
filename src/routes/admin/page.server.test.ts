import { expect, test, vi } from 'vitest';

vi.mock('$lib/server/admin', () => ({ isAdmin: vi.fn() }));

import { isAdmin } from '$lib/server/admin';
import { load } from './+page.server';

test('returns page data for an admin', () => {
  vi.mocked(isAdmin).mockReturnValue(true);
  expect(
    load({ locals: { user: { email: 'admin@example.com' } } } as Parameters<typeof load>[0])
  ).toBeUndefined();
});

test('forbids users who are not admins', () => {
  vi.mocked(isAdmin).mockReturnValue(false);
  expect(() => load({ locals: { user: null } } as Parameters<typeof load>[0])).toThrowError(
    expect.objectContaining({ status: 403 })
  );
});
