import { getStudyClient, getTaskSummaries, requireParticipant } from '$lib/server/study';

export async function load({ locals, url }) {
  const { participant } = await requireParticipant(locals, url.searchParams.get('study'));
  const tasks = await getTaskSummaries(participant.study_id);
  const { data, error } = await getStudyClient()
    .from('progress')
    .select('step, started_at, completed_at')
    .eq('participant_id', participant.id);
  if (error) throw error;

  const progress = data ?? [];
  const completedTaskIds = new Set(
    progress
      .filter((row) => row.completed_at && row.step.startsWith('task:'))
      .map((row) => row.step.slice('task:'.length))
  );
  let resumeTaskId: string | null = null;
  let hasCompletedTask = false;
  for (const { id: taskId } of tasks) {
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
  const studyComplete = tasks.length > 0 && tasks.every((task) => completedTaskIds.has(task.id));

  return { participant, tasks, resumeTaskId, studyComplete };
}
