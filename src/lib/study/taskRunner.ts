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
  taskIndex: number;
  taskId: TaskId | null;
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
  const initialIndex = resumeIndex >= 0 ? resumeIndex : 0;
  const initialTask = tasks[initialIndex];
  const state: StudyTaskState = {
    taskIndex: initialIndex,
    taskId: initialTask?.id ?? null,
    currentTask: null,
    taskKey: 0,
    taskStarted: resumeIndex >= 0,
    completed: options.completed ?? false,
    modalities: initialTask
      ? allowedModalities(initialTask, options.participant.study_group)
      : ['code', 'sketch', 'nl'],
    canSketch: true,
    canNl: true
  };

  function updateModalities() {
    const task = tasks[state.taskIndex];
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
    if (!state.taskId) return;
    state.currentTask = await fetchCurrentTask(state.taskId);
    options.resetState();
    state.taskStarted = true;
    state.taskKey += 1;
    publish();
    await options.telemetry.startTask(
      state.taskId,
      options.getState(),
      options.participant.study_group,
      [...state.modalities]
    );
    try {
      await fetch(`/api/study/progress?study=${encodeURIComponent(options.participant.study_id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: `task:${state.taskId}`, action: 'start' })
      });
    } catch {
      // Progress is best-effort.
    }
  }

  async function resume() {
    if (!options.resumeTaskId || !state.taskId || state.completed) return;
    state.currentTask = await fetchCurrentTask(state.taskId);
    options.resetState();
    state.taskKey += 1;
    publish();
    await options.telemetry.startTask(
      state.taskId,
      options.getState(),
      options.participant.study_group,
      [...state.modalities]
    );
    try {
      await fetch(`/api/study/progress?study=${encodeURIComponent(options.participant.study_id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: `task:${state.taskId}`, action: 'start' })
      });
    } catch {
      // Progress is best-effort.
    }
  }

  async function finish() {
    if (!state.taskId) return;
    await options.telemetry.finishTask(state.taskId, options.getState());
    try {
      await fetch(`/api/study/progress?study=${encodeURIComponent(options.participant.study_id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: `task:${state.taskId}`, action: 'complete' })
      });
    } catch {
      // Progress is best-effort.
    }
    if (state.taskIndex < tasks.length - 1) {
      state.taskIndex += 1;
      state.taskId = tasks[state.taskIndex].id;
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
