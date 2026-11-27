import { json, type RequestHandler } from '@sveltejs/kit';
import { enrollParticipant } from '$lib/server/study/enrollment';

export const POST: RequestHandler = async (event) => {
  try {
    const body = await event.request.json().catch(() => ({}));
    const participant = await enrollParticipant({
      locals: event.locals,
      cookies: event.cookies,
      studyId: body.study,
      code: body.code
    });
    return json({
      participant_id: participant.id,
      study_id: participant.study_id,
      study_group: participant.study_group
    });
  } catch (err) {
    if (err && typeof err === 'object' && 'status' in err) throw err;
    console.error('[study] enrollment failed:', err);
    return json({ error: 'Study enrollment is temporarily unavailable.' }, { status: 503 });
  }
};
