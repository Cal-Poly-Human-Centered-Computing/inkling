import { error, redirect } from '@sveltejs/kit';
import { isUuid } from '$lib/study/config';
import { enrollParticipant } from '$lib/server/study/enrollment';
import {
  clearStudyEntryCookie,
  getParticipant,
  getStudyClient,
  setStudyFlowCookie,
  studyEntryCookie
} from '$lib/server/study';

export async function load({ locals, url, cookies }) {
  const studyId = url.searchParams.get('study');
  if (!isUuid(studyId)) throw error(400, 'A valid study id is required.');

  if (locals.user) {
    const existing = await getParticipant(locals.user.id, studyId);
    if (existing) redirect(303, `/study?study=${encodeURIComponent(studyId)}`);
  }

  const { data: study, error: studyError } = await getStudyClient()
    .from('studies')
    .select('access_code')
    .eq('id', studyId)
    .maybeSingle();
  if (studyError) throw studyError;
  if (!study) throw error(404, 'Study not found.');

  if (!study.access_code) {
    if (!locals.user) {
      redirect(
        303,
        `/auth?redirect=${encodeURIComponent(`/study/start?study=${encodeURIComponent(studyId)}`)}`
      );
    }
    setStudyFlowCookie({ cookies });
    const participant = await enrollParticipant({
      locals,
      cookies,
      studyId,
      code: null,
      setCookie: true
    });
    redirect(303, `/study?study=${encodeURIComponent(participant.study_id)}`);
  }

  const code = studyEntryCookie({ cookies }, studyId);
  if (locals.user && code) {
    setStudyFlowCookie({ cookies });
    const participant = await enrollParticipant({
      locals,
      cookies,
      studyId,
      code,
      setCookie: true
    });
    clearStudyEntryCookie({ cookies });
    redirect(303, `/study?study=${encodeURIComponent(participant.study_id)}`);
  }

  return { studyId, userSignedIn: !!locals.user };
}
