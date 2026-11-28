import { env } from '$env/dynamic/private';

export function isAdmin(
  user: { email?: string | null; email_confirmed_at?: string | null } | null
) {
  if (!user?.email || !user.email_confirmed_at) return false;
  const allowed = (env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(user.email.toLowerCase());
}
