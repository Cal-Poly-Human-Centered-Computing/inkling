import { onDestroy } from 'svelte';
import type { TaskId } from './config';
import { devCheckReplay, type ReplayState } from './replay';

export type StudyEvent =
  | {
      event_type: 'code_edit';
      payload: { changes: unknown; source: 'user' | 'llm'; code?: string };
    }
  | { event_type: 'stroke_add'; payload: { stroke: unknown } }
  | { event_type: 'stroke_delete'; payload: { stroke: unknown } }
  | { event_type: 'textbox_add'; payload: { textbox: unknown } }
  | {
      event_type: 'llm_result_applied';
      payload: { code: string; llm_call_id: string | null };
    }
  | {
      event_type: 'apply_changes';
      payload: {
        code: string;
        chat_message: string | null;
        image_data_url: string | null;
      };
    }
  | { event_type: 'undo' | 'redo'; payload: { target_seq: number | null } }
  | { event_type: 'tool_switch'; payload: { tool: string } }
  | { event_type: 'task_start'; payload: { group: string; allowed_modalities: string[] } }
  | { event_type: 'task_end'; payload: { reason: 'finish' } };

type PendingEvent = StudyEvent & { seq: number; client_ts: string };

const FLUSH_MS = 2000;
const MAX_BATCH = 200;

export function createStudyTelemetry(studyId: string) {
  const studyQuery = `?study=${encodeURIComponent(studyId)}`;
  let activeTask: TaskId | null = null;
  let nextSeq = 1;
  let queue: PendingEvent[] = [];
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  let flushPromise: Promise<void> | null = null;
  let startState: ReplayState | null = null;
  let taskEvents: Array<{ event_type: string; payload: unknown }> = [];

  function isActive(taskId: TaskId) {
    return activeTask === taskId;
  }

  async function resume(taskId: TaskId) {
    try {
      const response = await fetch(`/api/study/events${studyQuery}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task_id: taskId, events: [] })
      });
      if (!response.ok) return;
      const result = (await response.json()) as { highest_seq?: number | null };
      nextSeq = Math.max(1, (result.highest_seq ?? 0) + 1);
    } catch {
      // The first real event remains queued if the resume probe fails.
    }
  }

  function scheduleFlush() {
    if (flushTimer !== null) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flush();
    }, FLUSH_MS);
  }

  async function flush() {
    if (flushPromise || !activeTask || queue.length === 0) return flushPromise ?? Promise.resolve();
    const taskId = activeTask;
    const batch = queue.slice(0, MAX_BATCH);
    const hasImage = batch.some(
      (event) => event.event_type === 'apply_changes' && event.payload.image_data_url !== null
    );
    let continueFlushing = false;
    flushPromise = (async () => {
      try {
        const response = await fetch(`/api/study/events${studyQuery}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ task_id: taskId, events: batch }),
          // Browsers restrict keepalive request bodies to small payloads.
          keepalive: !hasImage
        });
        if (!response.ok) return;
        const result = (await response.json()) as { highest_seq?: number | null };
        queue = queue.slice(batch.length);
        nextSeq = Math.max(nextSeq, (result.highest_seq ?? 0) + 1);
        continueFlushing = queue.length > 0;
      } catch {
        // Keep the batch and retry on the next timer/page lifecycle event.
      } finally {
        flushPromise = null;
        if (continueFlushing) void flush();
      }
    })();
    return flushPromise;
  }

  function logEvent(taskId: TaskId, event: StudyEvent) {
    if (!isActive(taskId)) return;
    taskEvents.push(event);
    queue.push({ ...event, seq: nextSeq++, client_ts: new Date().toISOString() });
    if (queue.length >= MAX_BATCH) void flush();
    else scheduleFlush();
  }

  async function startTask(
    taskId: TaskId,
    state: ReplayState,
    group: string,
    allowedModalities: string[]
  ) {
    await prepareTask(taskId, state);
    logEvent(taskId, {
      event_type: 'task_start',
      payload: { group, allowed_modalities: allowedModalities }
    });
    try {
      await fetch(`/api/study/snapshots${studyQuery}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task_id: taskId,
          seq: 0,
          reason: 'start',
          client_ts: new Date().toISOString(),
          state: { code: state.code }
        }),
        keepalive: true
      });
    } catch {
      // Snapshot delivery is best-effort.
    }
  }

  async function resumeTask(taskId: TaskId, state: ReplayState) {
    await prepareTask(taskId, state);
  }

  async function prepareTask(taskId: TaskId, state: ReplayState) {
    await flush();
    activeTask = null;
    nextSeq = 1;
    queue = [];
    startState = state;
    taskEvents = [];
    await resume(taskId);
    activeTask = taskId;
  }

  async function finishTask(taskId: TaskId, state: ReplayState) {
    if (!isActive(taskId)) return;
    logEvent(taskId, { event_type: 'task_end', payload: { reason: 'finish' } });
    if (startState) devCheckReplay(startState, taskEvents, state);
    await flush();
    try {
      await fetch(`/api/study/snapshots${studyQuery}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task_id: taskId,
          seq: Math.max(0, nextSeq - 1),
          reason: 'end',
          client_ts: new Date().toISOString(),
          state: { code: state.code }
        }),
        keepalive: true
      });
    } catch {
      // Snapshot delivery is best-effort.
    }
    activeTask = null;
  }

  function handleLifecycleFlush() {
    void flush();
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('visibilitychange', handleLifecycleFlush);
    window.addEventListener('pagehide', handleLifecycleFlush);
    onDestroy(() => {
      window.removeEventListener('visibilitychange', handleLifecycleFlush);
      window.removeEventListener('pagehide', handleLifecycleFlush);
    });
  }

  return { logEvent, startTask, resumeTask, finishTask, flush, isActive };
}
