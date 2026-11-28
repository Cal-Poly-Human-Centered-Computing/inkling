import { error } from '@sveltejs/kit';
import { isAdmin } from '$lib/server/admin';

export function load({ locals }) {
  if (!isAdmin(locals.user)) throw error(403, 'Forbidden');
}
