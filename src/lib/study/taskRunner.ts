import {
  allowedModalities,
  type Modality,
  type StudyGroup,
  type StudyTask,
  type StudyTaskSummary,
  type TaskId
} from './config';
import type { createStudyTelemetry } from './telemetry';

export type StudyTaskParticipant = {
  study_id: string;
  study_group: StudyGroup;
};

export type StudyTaskState = {
  currentTask: StudyTask | null;
  taskKey: number;
  taskStarted: boolean;
  modalities: Modality[];
  canSketch: boolean;
  canNl: boolean;
  completed: boolean;
};

type TaskTelemetry = ReturnType<typeof createStudyTelemetry>;

export function createStudyTaskRunner(options: {
  participant: StudyTaskParticipant;
  tasks: StudyTaskSummary[];
  telemetry: TaskTelemetry;
  getState: () => unknown;
  resetState: () => void;
  onStateChange: (state: StudyTaskState) => void;
  resumeTaskId?: string | null;
  completed?: boolean;
}) {
  const tasks = options.tasks;
  const resumeIndex = options.resumeTaskId
    ? tasks.findIndex((task) => task.id === options.resumeTaskId)
    : -1;
  let taskCursor = resumeIndex >= 0 ? resumeIndex : 0;
  const initialTask = tasks[taskCursor];
  const state: StudyTaskState = {
    currentTask: null,
    taskKey: 0,
    taskStarted: false,
    completed: options.completed ?? false,
    modalities: initialTask
      ? allowedModalities(initialTask, options.participant.study_group)
      : ['code', 'sketch', 'nl'],
    canSketch: true,
    canNl: true
  };

  function updateModalities() {
    const task = tasks[taskCursor];
    state.modalities = task
      ? allowedModalities(task, options.participant.study_group)
      : ['code', 'sketch', 'nl'];
    state.canSketch = state.modalities.includes('sketch');
    state.canNl = state.modalities.includes('nl');
  }

  function publish() {
    updateModalities();
    options.onStateChange({ ...state, modalities: [...state.modalities] });
  }

  async function fetchCurrentTask(taskId: TaskId): Promise<StudyTask> {
    const response = await fetch(
      `/api/study/task/${encodeURIComponent(taskId)}?study=${encodeURIComponent(options.participant.study_id)}`
    );
    if (!response.ok) {
      throw new Error(`Unable to fetch current study task (${response.status}).`);
    }
    return (await response.json()) as StudyTask;
  }

  publish();

  async function begin() {
    await beginCurrentTask();
  }

  async function beginCurrentTask() {
    const taskId = tasks[taskCursor]?.id;
    if (!taskId) return;
    state.currentTask = await fetchCurrentTask(taskId);
    options.resetState();
    state.taskStarted = true;
    state.taskKey += 1;
    publish();
    await options.telemetry.startTask(
      state.currentTask.id,
      options.getState(),
      options.participant.study_group,
      [...state.modalities]
    );
    try {
      await fetch(`/api/study/progress?study=${encodeURIComponent(options.participant.study_id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: `task:${state.currentTask.id}`, action: 'start' })
      });
    } catch {
      // Progress is best-effort.
    }
  }

  async function resume() {
    if (!options.resumeTaskId || !tasks[taskCursor] || state.completed) return;
    state.currentTask = await fetchCurrentTask(tasks[taskCursor].id);
    options.resetState();
    state.taskStarted = true;
    state.taskKey += 1;
    publish();
    await options.telemetry.startTask(
      state.currentTask.id,
      options.getState(),
      options.participant.study_group,
      [...state.modalities]
    );
    try {
      await fetch(`/api/study/progress?study=${encodeURIComponent(options.participant.study_id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: `task:${state.currentTask.id}`, action: 'start' })
      });
    } catch {
      // Progress is best-effort.
    }
  }

  async function finish() {
    const currentTask = state.currentTask;
    if (!currentTask) return;
    await options.telemetry.finishTask(currentTask.id, options.getState());
    try {
      await fetch(`/api/study/progress?study=${encodeURIComponent(options.participant.study_id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: `task:${currentTask.id}`, action: 'complete' })
      });
    } catch {
      // Progress is best-effort.
    }
    if (taskCursor < tasks.length - 1) {
      taskCursor += 1;
      state.currentTask = null;
      state.taskStarted = false;
      publish();
      await beginCurrentTask();
    } else {
      state.completed = true;
      state.taskStarted = false;
      publish();
    }
  }

  return {
    begin,
    resume,
    finish,
    get state() {
      return state;
    },
    taskCount: tasks.length
  };
}
