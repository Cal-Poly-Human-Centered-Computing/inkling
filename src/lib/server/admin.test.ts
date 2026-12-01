import { beforeEach, expect, test, vi } from 'vitest';

const env = vi.hoisted(() => ({ ADMIN_EMAILS: '' as string | undefined }));
vi.mock('$env/dynamic/private', () => ({ env }));

import { isAdmin } from './admin';

beforeEach(() => {
  env.ADMIN_EMAILS = ' admin@example.com,SECOND@example.com ,,';
});

test('allows confirmed users whose email matches the admin list case-insensitively', () => {
  expect(isAdmin({ email: 'ADMIN@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' })).toBe(
    true
  );
});

test('rejects users without a confirmed email or without an allowlisted email', () => {
  expect(isAdmin(null)).toBe(false);
  expect(isAdmin({ email: 'admin@example.com' })).toBe(false);
  expect(
    isAdmin({ email: 'not-admin@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' })
  ).toBe(false);
});

test('rejects everyone when no admin emails are configured', () => {
  env.ADMIN_EMAILS = '';
  expect(isAdmin({ email: 'admin@example.com', email_confirmed_at: 'confirmed' })).toBe(false);
});
