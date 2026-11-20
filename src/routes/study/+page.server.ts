import { requireParticipant } from '$lib/server/study';

export async function load({ locals }) {
  const { participant } = await requireParticipant(locals);
  return { participant };
}
