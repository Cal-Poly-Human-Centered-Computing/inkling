import type { TaskId } from './config';
import type { StudyEvent, createStudyTelemetry } from './telemetry';

type TaskTelemetry = ReturnType<typeof createStudyTelemetry>;

export function createStudyHooks(options: {
  telemetry: Pick<TaskTelemetry, 'logEvent'>;
  getTaskId: () => TaskId | null;
}) {
  let editTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingEdit: { changes: unknown; source: 'user' | 'llm'; code: string } | null = null;

  function log(event: StudyEvent) {
    const taskId = options.getTaskId();
    if (taskId) options.telemetry.logEvent(taskId, event);
  }

  function codeEdit(changes: unknown, source: 'user' | 'llm', code: string) {
    if (source === 'llm') return;
    pendingEdit = { changes, source, code };
    if (editTimer) clearTimeout(editTimer);
    editTimer = setTimeout(() => {
      const edit = pendingEdit;
      pendingEdit = null;
      if (edit) {
        log({
          event_type: 'code_edit',
          payload: { changes: edit.changes, source: edit.source, code: edit.code }
        });
      }
    }, 2000);
  }

  function llmApplied(code: string, llmCallId: string | null) {
    log({
      event_type: 'llm_result_applied',
      payload: { code, llm_call_id: llmCallId }
    });
  }

  function applyChanges(code: string, chatMessage: string | null, imageDataUrl: string | null) {
    log({
      event_type: 'apply_changes',
      payload: { code, chat_message: chatMessage, image_data_url: imageDataUrl }
    });
  }

  function stroke(type: 'add' | 'delete', stroke: unknown) {
    log({
      event_type: type === 'add' ? 'stroke_add' : 'stroke_delete',
      payload: { stroke }
    });
  }

  function textbox(textbox: unknown) {
    log({ event_type: 'textbox_add', payload: { textbox } });
  }

  function history(type: 'undo' | 'redo', targetSeq: number | null) {
    log({ event_type: type, payload: { target_seq: targetSeq } });
  }

  function tool(tool: string) {
    log({ event_type: 'tool_switch', payload: { tool } });
  }

  function dispose() {
    if (editTimer) clearTimeout(editTimer);
  }

  return { codeEdit, llmApplied, applyChanges, stroke, textbox, history, tool, dispose };
}
