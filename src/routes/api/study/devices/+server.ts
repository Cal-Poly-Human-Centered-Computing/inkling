import { error, json, type RequestHandler } from '@sveltejs/kit';
import { DEVICE_OPTIONS, type DeviceOptionId } from '$lib/study/devices';
import { requireParticipant, saveStudyResponse } from '$lib/server/study';
import { parseObjectBody } from '$lib/server/study/validation';

const validOptions = new Set<string>(DEVICE_OPTIONS.map(({ id }) => id));

export const POST: RequestHandler = async (event) => {
  try {
    const { participant } = await requireParticipant(
      event.locals,
      event.url.searchParams.get('study')
    );
    const body = parseObjectBody(await event.request.json().catch(() => null));
    if (
      !Array.isArray(body.selected) ||
      body.selected.length > DEVICE_OPTIONS.length ||
      !body.selected.every(
        (option): option is DeviceOptionId => typeof option === 'string' && validOptions.has(option)
      )
    ) {
      throw error(400, 'Select one or more valid devices.');
    }

    const selected = [...new Set(body.selected)];
    if (selected.length !== body.selected.length) {
      throw error(400, 'Select each device only once.');
    }

    await saveStudyResponse(participant.id, 'devices', { selected });
    return json({ ok: true });
  } catch (err) {
    if (err && typeof err === 'object' && 'status' in err) throw err;
    console.error('[study] device response failed:', err);
    return json({ error: 'Unable to save your device selection.' }, { status: 503 });
  }
};
