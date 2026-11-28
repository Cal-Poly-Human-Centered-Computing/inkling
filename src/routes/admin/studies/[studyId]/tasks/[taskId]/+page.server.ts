import { error } from '@sveltejs/kit';
import { isAdmin } from '$lib/server/admin';
import { getStudyClient } from '$lib/server/study';
import { isUuid } from '$lib/study/config';

export async function load({ locals, params }) {
  if (!isAdmin(locals.user)) throw error(403, 'Forbidden');
  if (!isUuid(params.studyId) || !isUuid(params.taskId)) throw error(404, 'Task not found.');

  const { data, error: queryError } = await getStudyClient()
    .from('tasks')
    .select('id')
    .eq('study_id', params.studyId)
    .eq('id', params.taskId)
    .maybeSingle();
  if (queryError) throw queryError;
  if (!data) throw error(404, 'Task not found.');
}
