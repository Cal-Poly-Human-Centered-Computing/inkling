import { getRequestEvent } from '$app/server';
import type Anthropic from '@anthropic-ai/sdk';
import { isUuid } from '$lib/study/config';
import { getParticipant, getStudyClient, taskBelongsToStudy, type Participant } from './index';

type CallInfo = {
  model: string;
  system: string;
  messages: Anthropic.MessageParam[];
  response: Anthropic.Message | null;
  usage: Anthropic.Usage | null;
  latencyMs: number;
  error: string | null;
};

function jsonSafe(value: unknown): unknown {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value == null) return value;
  if (Array.isArray(value)) return value.map(jsonSafe);
  if (typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, jsonSafe(item)]));
  }
  return String(value);
}

function sanitizeMessages(messages: Anthropic.MessageParam[]) {
  return messages.map((message) => ({
    role: message.role,
    content:
      typeof message.content === 'string'
        ? message.content
        : message.content.map((block) =>
            block.type === 'image' && block.source.type === 'base64'
              ? {
                  type: 'image',
                  source: { type: 'base64', media_type: block.source.media_type }
                }
              : jsonSafe(block)
          )
  }));
}

function scheduleLogging(event: ReturnType<typeof getRequestEvent>, task: Promise<void>) {
  const waitUntil = (
    event.platform as { context?: { waitUntil?: (promise: Promise<unknown>) => void } } | undefined
  )?.context?.waitUntil;
  if (waitUntil) {
    waitUntil(task);
  }
  void task;
}

async function logCall(info: CallInfo, participant: Participant, taskId: string | null) {
  const request = { system: info.system, messages: sanitizeMessages(info.messages) };
  const response = info.response ? jsonSafe(info.response) : null;
  const { error: insertError } = await getStudyClient()
    .from('llm_calls')
    .insert({
      participant_id: participant.id,
      task_id: taskId,
      model: info.model,
      request,
      response,
      latency_ms: info.latencyMs,
      input_tokens: info.usage?.input_tokens ?? null,
      output_tokens: info.usage?.output_tokens ?? null,
      error: info.error
    });
  if (insertError) throw insertError;
}

export function createStudyCallObserver() {
  return (info: CallInfo) => {
    try {
      const event = getRequestEvent();
      const user = event.locals.user;
      // No study-flow cookie check: enrolled participants who return straight to /study never get
      // one. The ?study= param (only sent in study mode) and the participant lookup are enough.
      if (!user) return;
      const studyId = new URL(event.request.url).searchParams.get('study');
      if (!isUuid(studyId)) return;
      const task = (async () => {
        const participant = await getParticipant(user.id, studyId);
        if (!participant) return;

        const headerTask = event.request.headers.get('x-study-task-id');
        let taskId: string | null = null;
        if (isUuid(headerTask)) {
          try {
            if (await taskBelongsToStudy(headerTask, participant.study_id)) taskId = headerTask;
          } catch (error) {
            console.warn('[study] LLM task validation failed:', error);
          }
        }
        await logCall(info, participant, taskId);
      })().catch((error) => {
        console.warn('[study] LLM call logging failed:', error);
      });
      scheduleLogging(event, task);
    } catch (error) {
      console.warn('[study] LLM observer skipped:', error);
    }
  };
}
