import { error, json, type RequestHandler } from '@sveltejs/kit';
import { getStudyClient, requireParticipant, taskBelongsToStudy } from '$lib/server/study';
import { parseObjectBody, parseTaskProgressStep } from '$lib/server/study/validation';

export const POST: RequestHandler = async (event) => {
  try {
    const { participant } = await requireParticipant(
      event.locals,
      event.url.searchParams.get('study')
    );
    const body = parseObjectBody(await event.request.json().catch(() => null));
    if (typeof body.step !== 'string' || !body.step.trim() || body.step.length > 128) {
      throw error(400, 'step must be a non-empty string of at most 128 characters.');
    }
    const taskId = parseTaskProgressStep(body.step);
    if (taskId && !(await taskBelongsToStudy(taskId, participant.study_id))) {
      throw error(400, 'Invalid task progress step.');
    }
    if (body.action !== 'start' && body.action !== 'complete') {
      throw error(400, "action must be 'start' or 'complete'.");
    }

    const client = getStudyClient();
    if (body.action === 'start') {
      const { error: startError } = await client
        .from('progress')
        .upsert(
          { participant_id: participant.id, step: body.step },
          { onConflict: 'participant_id,step', ignoreDuplicates: true }
        );
      if (startError) throw startError;
    } else {
      const { error: completeError } = await client
        .from('progress')
        .update({ completed_at: new Date().toISOString() })
        .eq('participant_id', participant.id)
        .eq('step', body.step);
      if (completeError) throw completeError;
    }
    return json({ ok: true });
  } catch (err) {
    if (err && typeof err === 'object' && 'status' in err) throw err;
    console.error('[study] progress logging failed:', err);
    return json({ error: 'Unable to record study progress.' }, { status: 503 });
  }
};
