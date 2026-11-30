import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStudyHooks } from './hooks';

describe('study hooks', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('logs the code returned by an applied LLM response', () => {
    const telemetry = { logEvent: vi.fn() };
    const taskId = '00000000-0000-4000-8000-000000000002';
    const llmCallId = 'call-123';
    const code = '{"data":{"name":"dataset"},"mark":"bar"}';
    const hooks = createStudyHooks({
      telemetry,
      getTaskId: () => taskId
    });

    hooks.llmApplied(code, llmCallId);

    expect(telemetry.logEvent).toHaveBeenCalledExactlyOnceWith(taskId, {
      event_type: 'llm_result_applied',
      payload: { code, llm_call_id: llmCallId }
    });
  });

  it('logs the current code and nullable chat message before applying changes', () => {
    const telemetry = { logEvent: vi.fn() };
    const taskId = '00000000-0000-4000-8000-000000000002';
    const code = '{"mark":"bar"}';
    const hooks = createStudyHooks({
      telemetry,
      getTaskId: () => taskId
    });

    const imageDataUrl = 'data:image/png;base64,aGVsbG8=';
    hooks.applyChanges(code, 'make it a bar chart', imageDataUrl);
    hooks.applyChanges(code, null, null);

    expect(telemetry.logEvent).toHaveBeenNthCalledWith(1, taskId, {
      event_type: 'apply_changes',
      payload: {
        code,
        chat_message: 'make it a bar chart',
        image_data_url: imageDataUrl
      }
    });
    expect(telemetry.logEvent).toHaveBeenNthCalledWith(2, taskId, {
      event_type: 'apply_changes',
      payload: { code, chat_message: null, image_data_url: null }
    });
  });

  it('does not log code edits caused by applying an LLM result', () => {
    vi.useFakeTimers();
    const telemetry = { logEvent: vi.fn() };
    const hooks = createStudyHooks({
      telemetry,
      getTaskId: () => '00000000-0000-4000-8000-000000000002'
    });

    hooks.codeEdit([], 'llm', '{"mark":"bar"}');
    vi.advanceTimersByTime(500);

    expect(telemetry.logEvent).not.toHaveBeenCalled();
  });
});
