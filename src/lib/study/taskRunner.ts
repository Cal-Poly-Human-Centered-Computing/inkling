import { allowedModalities, TASKS, type Modality, type StudyGroup, type TaskId } from './config';
import type { createStudyTelemetry } from './telemetry';

export type StudyTaskParticipant = {
  study_group: StudyGroup;
  task_order: TaskId[];
};

export type StudyTaskState = {
  taskIndex: number;
  taskId: TaskId;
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
  telemetry: TaskTelemetry;
  getState: () => unknown;
  resetState: () => void;
  onStateChange: (state: StudyTaskState) => void;
  resumeTaskId?: TaskId | null;
  completed?: boolean;
}) {
  const tasks = options.participant.task_order.filter((task) => TASKS.includes(task));
  const resumeIndex = options.resumeTaskId
    ? tasks.findIndex((task) => task === options.resumeTaskId)
    : -1;
  const state: StudyTaskState = {
    taskIndex: resumeIndex >= 0 ? resumeIndex : 0,
    taskId: resumeIndex >= 0 ? tasks[resumeIndex] : (tasks[0] ?? TASKS[0]),
    taskKey: 0,
    taskStarted: resumeIndex >= 0,
    completed: options.completed ?? false,
    modalities: allowedModalities(tasks[0] ?? TASKS[0], options.participant.study_group),
    canSketch: true,
    canNl: true
  };

  function updateModalities() {
    state.modalities = allowedModalities(state.taskId, options.participant.study_group);
    state.canSketch = state.modalities.includes('sketch');
    state.canNl = state.modalities.includes('nl');
  }

  function publish() {
    updateModalities();
    options.onStateChange({ ...state, modalities: [...state.modalities] });
  }

  publish();

  async function begin() {
    await beginCurrentTask();
  }

  async function beginCurrentTask() {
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
      await fetch('/api/study/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: `task:${state.taskId}`, action: 'start' })
      });
    } catch {
      // Progress is best-effort.
    }
  }

  async function resume() {
    if (!options.resumeTaskId || state.completed) return;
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
      await fetch('/api/study/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: `task:${state.taskId}`, action: 'start' })
      });
    } catch {
      // Progress is best-effort.
    }
  }

  async function finish() {
    await options.telemetry.finishTask(state.taskId, options.getState());
    try {
      await fetch('/api/study/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: `task:${state.taskId}`, action: 'complete' })
      });
    } catch {
      // Progress is best-effort.
    }
    if (state.taskIndex < tasks.length - 1) {
      state.taskIndex += 1;
      state.taskId = tasks[state.taskIndex];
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
