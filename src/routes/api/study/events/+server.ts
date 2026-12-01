import { error, json, type RequestHandler } from '@sveltejs/kit';
import { getStudyClient, requireParticipant, taskBelongsToStudy } from '$lib/server/study';
import {
  MAX_EVENT_BATCH,
  MAX_EVENT_PAYLOAD_BYTES,
  jsonByteLength,
  parseClientTimestamp,
  parseObjectBody,
  parseSeq,
  parseTaskId
} from '$lib/server/study/validation';
import { persistApplyChangesPayload } from '$lib/server/study/images';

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
    if (!Array.isArray(body.events) || body.events.length > MAX_EVENT_BATCH) {
      return json(
        { error: `events must contain at most ${MAX_EVENT_BATCH} items.` },
        { status: 400 }
      );
    }

    const events = await Promise.all(
      body.events.map(async (item) => {
        const eventBody = parseObjectBody(item);
        const eventType = eventBody.event_type;
        if (typeof eventType !== 'string' || !eventType.trim() || eventType.length > 128) {
          throw error(400, 'event_type must be a non-empty string of at most 128 characters.');
        }
        const clientTs = parseClientTimestamp(eventBody.client_ts);
        let payload = eventBody.payload ?? null;
        if (eventType === 'apply_changes' && payload !== null) {
          payload = await persistApplyChangesPayload(
            participant.id,
            taskId,
            clientTs,
            parseObjectBody(payload)
          );
        }
        if (jsonByteLength(payload) > MAX_EVENT_PAYLOAD_BYTES) {
          throw error(400, 'event payload is too large.');
        }
        return {
          participant_id: participant.id,
          task_id: taskId,
          seq: parseSeq(eventBody.seq),
          client_ts: clientTs,
          event_type: eventType,
          payload
        };
      })
    );

    const { error: insertError } = await getStudyClient()
      .from('events')
      .upsert(events, { onConflict: 'participant_id,task_id,seq', ignoreDuplicates: true });
    if (insertError) throw insertError;

    const { data: latest, error: latestError } = await getStudyClient()
      .from('events')
      .select('seq')
      .eq('participant_id', participant.id)
      .eq('task_id', taskId)
      .order('seq', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latestError) throw latestError;
    return json({ highest_seq: latest?.seq ?? null });
  } catch (err) {
    if (err && typeof err === 'object' && 'status' in err) throw err;
    console.error('[study] event logging failed:', err);
    return json({ error: 'Unable to record study events.' }, { status: 503 });
  }
};
