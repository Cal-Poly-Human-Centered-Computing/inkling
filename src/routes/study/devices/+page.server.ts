import { redirect } from '@sveltejs/kit';
import {
  getStudyConsentDescription,
  getStudyResponse,
  requireParticipant
} from '$lib/server/study';

export async function load({ locals, url }) {
  const { participant } = await requireParticipant(locals, url.searchParams.get('study'));
  const [consentDescription, consentResponse, deviceResponse] = await Promise.all([
    getStudyConsentDescription(participant.study_id),
    getStudyResponse(participant.id, 'consent'),
    getStudyResponse(participant.id, 'devices')
  ]);
  const needsConsent = !!consentDescription && !consentResponse;
  if (deviceResponse && !needsConsent) {
    redirect(303, `/study?study=${encodeURIComponent(participant.study_id)}`);
  }
  return { studyId: participant.study_id, consentDescription, needsConsent };
}
