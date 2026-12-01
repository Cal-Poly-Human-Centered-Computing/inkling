import { json, type RequestHandler } from '@sveltejs/kit';
import { enrollParticipant, validateStudyAccessCode } from '$lib/server/study/enrollment';
import { clearStudyEntryCookie, setStudyEntryCookie, setStudyFlowCookie } from '$lib/server/study';

export const POST: RequestHandler = async (event) => {
  try {
    const body = await event.request.json().catch(() => ({}));
    const studyId = await validateStudyAccessCode(body.study, body.code);

    if (event.locals.user) {
      setStudyFlowCookie(event);
      const participant = await enrollParticipant({
        locals: event.locals,
        cookies: event.cookies,
        studyId,
        code: body.code,
        setCookie: true
      });
      clearStudyEntryCookie(event);
      return json({ redirectTo: `/study?study=${encodeURIComponent(participant.study_id)}` });
    }

    setStudyEntryCookie(event, studyId, body.code);
    const redirectTarget = `/study/start?study=${encodeURIComponent(studyId)}`;
    return json({ redirectTo: `/auth?redirect=${encodeURIComponent(redirectTarget)}` });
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
    console.error('[study] access-code validation failed:', err);
    return json({ error: 'Study access is temporarily unavailable.' }, { status: 503 });
  }
};
