import { json, redirect, type RequestHandler } from '@sveltejs/kit';
import { enrollParticipant } from '$lib/server/study/enrollment';

export const GET: RequestHandler = async (event) => {
  try {
    const participant = await enrollParticipant({
      locals: event.locals,
      cookies: event.cookies,
      setCookie: true,
      studyId: event.url.searchParams.get('study'),
      code: event.url.searchParams.get('code')
    });
    redirect(303, `/study?study=${encodeURIComponent(participant.study_id)}`);
  } catch (err) {
    if (err && typeof err === 'object' && 'status' in err) throw err;
    console.error('[study] enrollment failed:', err);
    return json(
      { ok: false, error: 'Study enrollment is temporarily unavailable.' },
      { status: 503 }
    );
  }
};
