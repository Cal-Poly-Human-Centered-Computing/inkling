import { requireParticipant } from '$lib/server/study';
import { getStudyClient } from '$lib/server/study';
import { TASKS, isTaskId } from '$lib/study/config';

export async function load({ locals }) {
  const { participant } = await requireParticipant(locals);
  const { data, error } = await getStudyClient()
    .from('progress')
    .select('step, started_at, completed_at')
    .eq('participant_id', participant.id);
  if (error) throw error;

  const progress = data ?? [];
  const taskIds = participant.task_order.filter(isTaskId);
  const completedTaskIds = new Set(
    progress
      .filter((row) => row.completed_at && row.step.startsWith('task:'))
      .map((row) => row.step.slice('task:'.length))
      .filter(isTaskId)
  );
  let resumeTaskId: (typeof taskIds)[number] | null = null;
  let hasCompletedTask = false;
  for (const taskId of taskIds) {
    const row = progress.find((candidate) => candidate.step === `task:${taskId}`);
    if (row?.completed_at) {
      hasCompletedTask = true;
      continue;
    }
    if (row && row.completed_at === null) {
      resumeTaskId = taskId;
    } else if (hasCompletedTask) {
      resumeTaskId = taskId;
    }
    if (resumeTaskId) break;
  }
  const studyComplete =
    taskIds.length === TASKS.length &&
    taskIds.every((taskId) => completedTaskIds.has(taskId));

  return { participant, resumeTaskId, studyComplete };
}
