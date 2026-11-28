import { error, json, type RequestHandler } from '@sveltejs/kit';
import { getStudyClient, requireParticipant, taskBelongsToStudy } from '$lib/server/study';
import {
  MAX_SNAPSHOT_STATE_BYTES,
  jsonByteLength,
  parseClientTimestamp,
  parseObjectBody,
  parseSeq,
  parseTaskId
} from '$lib/server/study/validation';

export const POST: RequestHandler = async (event) => {
  try {
    const { participant } = await requireParticipant(
      event.locals,
      event.url.searchParams.get('study')
    );
    const body = parseObjectBody(await event.request.json().catch(() => null));
    const taskId = parseTaskId(body.task_id);
    if (!(await taskBelongsToStudy(taskId, participant.study_id))) {
      throw error(400, 'Invalid task_id.');
    }
    const reason = body.reason;
    if (reason !== 'start' && reason !== 'end') {
      throw error(400, "reason must be 'start' or 'end'.");
    }
    if (body.state === undefined || jsonByteLength(body.state) > MAX_SNAPSHOT_STATE_BYTES) {
      throw error(400, 'state is required and must not be too large.');
    }

    const { error: insertError } = await getStudyClient()
      .from('snapshots')
      .upsert(
        {
          participant_id: participant.id,
          task_id: taskId,
          seq: parseSeq(body.seq),
          reason,
          client_ts: parseClientTimestamp(body.client_ts),
          state: body.state
        },
        { onConflict: 'participant_id,task_id,seq,reason', ignoreDuplicates: true }
      );
    if (insertError) throw insertError;
    return json({ ok: true });
  } catch (err) {
    if (err && typeof err === 'object' && 'status' in err) throw err;
    console.error('[study] snapshot logging failed:', err);
    return json({ error: 'Unable to record study snapshot.' }, { status: 503 });
  }
};
