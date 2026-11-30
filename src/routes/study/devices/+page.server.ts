import { redirect } from '@sveltejs/kit';
import { getStudyResponse, requireParticipant } from '$lib/server/study';

export async function load({ locals, url }) {
  const { participant } = await requireParticipant(locals, url.searchParams.get('study'));
  const response = await getStudyResponse(participant.id, 'devices');
  if (response) redirect(303, `/study?study=${encodeURIComponent(participant.study_id)}`);
  return { studyId: participant.study_id };
}
