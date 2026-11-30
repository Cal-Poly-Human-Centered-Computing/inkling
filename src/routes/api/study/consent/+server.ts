import { error, json, type RequestHandler } from '@sveltejs/kit';
import {
  getStudyConsentDescription,
  requireParticipant,
  saveStudyResponse
} from '$lib/server/study';
import { parseObjectBody } from '$lib/server/study/validation';

export const POST: RequestHandler = async (event) => {
  try {
    const { participant } = await requireParticipant(
      event.locals,
      event.url.searchParams.get('study')
    );
    const consentDescription = await getStudyConsentDescription(participant.study_id);
    if (!consentDescription) throw error(400, 'This study has no consent form.');

    const body = parseObjectBody(await event.request.json().catch(() => null));
    if (typeof body.accepted !== 'boolean') {
      throw error(400, 'accepted must be a boolean.');
    }

    await saveStudyResponse(participant.id, 'consent', { accepted: body.accepted });
    return json({ ok: true });
  } catch (err) {
    if (err && typeof err === 'object' && 'status' in err) throw err;
    console.error('[study] consent response failed:', err);
    return json({ error: 'Unable to save your consent response.' }, { status: 503 });
  }
};
