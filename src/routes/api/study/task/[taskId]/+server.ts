import { error, json, type RequestHandler } from '@sveltejs/kit';
import { getTask, requireParticipant } from '$lib/server/study';

export const GET: RequestHandler = async ({ locals, params, url }) => {
  try {
    const { participant } = await requireParticipant(locals, url.searchParams.get('study'));
    if (!params.taskId) throw error(404, 'Study task not found.');
    const task = await getTask(params.taskId, participant.study_id);
    if (!task) throw error(404, 'Study task not found.');
    return json(task);
  } catch (err) {
    if (err && typeof err === 'object' && 'status' in err) throw err;
    console.error('[study] task fetch failed:', err);
    return json({ error: 'Unable to fetch study task.' }, { status: 503 });
  }
};
