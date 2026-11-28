import { json, type RequestHandler } from '@sveltejs/kit';
import { enrollParticipant } from '$lib/server/study/enrollment';
import { clearStudyEntryCookie, studyEntryCookie } from '$lib/server/study';

export const POST: RequestHandler = async (event) => {
  try {
    const body = await event.request.json().catch(() => ({}));
    const code = event.locals.user
      ? body.code
      : studyEntryCookie(event, typeof body.study === 'string' ? body.study : '');
    const participant = await enrollParticipant({
      locals: event.locals,
      cookies: event.cookies,
      studyId: body.study,
      code
    });
    clearStudyEntryCookie(event);
    return json({
      participant_id: participant.id,
      study_id: participant.study_id,
      study_group: participant.study_group
    });
  } catch (err) {
    if (err && typeof err === 'object' && 'status' in err && 'body' in err) {
      const { status, body } = err;
      if (
        typeof status === 'number' &&
        body &&
        typeof body === 'object' &&
        'message' in body &&
        typeof body.message === 'string'
      ) {
        return json({ error: body.message }, { status });
      }
      throw err;
    }
    console.error('[study] enrollment failed:', err);
    return json({ error: 'Study enrollment is temporarily unavailable.' }, { status: 503 });
  }
};
