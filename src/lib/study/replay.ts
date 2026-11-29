import type { StudyEvent } from './telemetry';

export type ReplayState = {
  code: string;
  canvas: { objects?: unknown[]; [key: string]: unknown };
  nl: string[];
};

export function replayTask(
  start: ReplayState,
  events: Array<{ event_type: string; payload: unknown }>
) {
  const state: ReplayState = {
    code: start.code,
    canvas: { ...start.canvas, objects: [...(start.canvas.objects ?? [])] },
    nl: [...start.nl]
  };

  for (const event of events as StudyEvent[]) {
    const payload = event.payload as Record<string, unknown>;
    switch (event.event_type) {
      case 'code_edit':
      case 'llm_result_applied':
        if (typeof payload.code === 'string') state.code = payload.code;
        break;
      case 'stroke_add':
        state.canvas.objects?.push(payload.stroke);
        break;
      case 'textbox_add':
        state.canvas.objects?.push(payload.textbox);
        break;
      case 'stroke_delete':
        state.canvas.objects = state.canvas.objects?.filter(
          (stroke) => JSON.stringify(stroke) !== JSON.stringify(payload.stroke)
        );
        break;
      case 'nl_submit':
        if (typeof payload.text === 'string') state.nl.push(payload.text);
        break;
    }
  }
  return state;
}

export function devCheckReplay(
  start: ReplayState,
  events: Array<{ event_type: string; payload: unknown }>,
  end: ReplayState
) {
  if (!import.meta.env.DEV) return true;
  const replayed = JSON.stringify(replayTask(start, events));
  const expected = JSON.stringify(end);
  if (replayed !== expected) {
    console.warn('[study] replayed state differs from end snapshot');
    return false;
  }
  return true;
}
