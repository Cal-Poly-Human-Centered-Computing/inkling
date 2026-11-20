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
};

type TaskTelemetry = ReturnType<typeof createStudyTelemetry>;

export function createStudyTaskRunner(options: {
  participant: StudyTaskParticipant;
  telemetry: TaskTelemetry;
  getState: () => unknown;
  resetState: () => void;
  onStateChange: (state: StudyTaskState) => void;
}) {
  const tasks = options.participant.task_order.filter((task) => TASKS.includes(task));
  const state: StudyTaskState = {
    taskIndex: 0,
    taskId: tasks[0] ?? TASKS[0],
    taskKey: 0,
    taskStarted: false,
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
      state.taskStarted = false;
      state.taskKey += 1;
      publish();
    }
  }

  return {
    begin,
    finish,
    get state() {
      return state;
    },
    taskCount: tasks.length
  };
}
