import { json, type RequestHandler } from '@sveltejs/kit';
import { enrollParticipant } from '$lib/server/study/enrollment';

export const POST: RequestHandler = async (event) => {
  try {
    const body = await event.request.json().catch(() => ({}));
    const participant = await enrollParticipant({
      locals: event.locals,
      cookies: event.cookies,
      code: body.code
    });
    return json({
      study_group: participant.study_group,
      task_order: participant.task_order,
      participant_id: participant.id
    });
  } catch (err) {
    if (err && typeof err === 'object' && 'status' in err) throw err;
    console.error('[study] enrollment failed:', err);
    return json({ error: 'Study enrollment is temporarily unavailable.' }, { status: 503 });
  }
};
