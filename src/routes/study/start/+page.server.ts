import { error, redirect } from '@sveltejs/kit';
import { isUuid } from '$lib/study/config';
import { enrollParticipant } from '$lib/server/study/enrollment';
import {
  clearStudyEntryCookie,
  getParticipant,
  getStudyClient,
  studyEntryCookie
} from '$lib/server/study';

export async function load({ locals, url, cookies }) {
  if (!locals.user) throw error(401, 'You must be signed in.');

  const studyId = url.searchParams.get('study');
  if (!isUuid(studyId)) throw error(400, 'A valid study id is required.');

  const existing = await getParticipant(locals.user.id, studyId);
  if (existing) {
    clearStudyEntryCookie({ cookies });
    redirect(303, `/study?study=${encodeURIComponent(studyId)}`);
  }

  const { data: study, error: studyError } = await getStudyClient()
    .from('studies')
    .select('access_code')
    .eq('id', studyId)
    .maybeSingle();
  if (studyError) throw studyError;
  if (!study) throw error(404, 'Study not found.');

  const code = study.access_code ? studyEntryCookie({ cookies }, studyId) : null;
  if (study.access_code && !code) {
    redirect(303, `/study/access?study=${encodeURIComponent(studyId)}`);
  }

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
