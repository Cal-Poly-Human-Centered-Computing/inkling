import { getRequestEvent } from '$app/server';
import { createHash } from 'node:crypto';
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

type Image = {
  base64: string;
  mediaType: string;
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

function findFirstImage(messages: Anthropic.MessageParam[]): Image | null {
  for (const message of messages) {
    if (typeof message.content === 'string') continue;
    for (const block of message.content) {
      if (block.type !== 'image' || block.source.type !== 'base64') continue;
      return { base64: block.source.data, mediaType: block.source.media_type };
    }
  }
  return null;
}

function extensionForMediaType(mediaType: string) {
  return mediaType === 'image/jpeg'
    ? 'jpg'
    : mediaType === 'image/gif'
      ? 'gif'
      : mediaType === 'image/webp'
        ? 'webp'
        : 'png';
}

const imageUploadLocks = new Map<
  string,
  Promise<{ path: string; sha256: string; mediaType: string }>
>();

export async function uploadCanvasImage(
  participantId: string,
  taskId: string | null,
  callId: number,
  base64: string,
  mediaType: string
) {
  const bytes = Buffer.from(base64, 'base64');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const lockKey = `${participantId}:${sha256}`;
  const existingLock = imageUploadLocks.get(lockKey);
  if (existingLock) return existingLock;

  const uploadPromise = uploadCanvasImageOnce(
    participantId,
    taskId,
    callId,
    bytes,
    sha256,
    mediaType
  ).finally(() => imageUploadLocks.delete(lockKey));
  imageUploadLocks.set(lockKey, uploadPromise);
  return uploadPromise;
}

async function uploadCanvasImageOnce(
  participantId: string,
  taskId: string | null,
  callId: number,
  bytes: Buffer,
  sha256: string,
  mediaType: string
) {
  const client = getStudyClient();

  const { data: existing, error: existingError } = await client
    .from('llm_calls')
    .select('image_path,image_sha256,image_media_type')
    .eq('participant_id', participantId)
    .eq('image_sha256', sha256)
    .not('image_path', 'is', null)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (existingError) throw existingError;
  if (existing?.image_path) {
    return {
      path: existing.image_path,
      sha256,
      mediaType: existing.image_media_type ?? mediaType
    };
  }

  const path = `${participantId}/${taskId ?? 'unknown'}/${callId}.${extensionForMediaType(mediaType)}`;
  const { error: uploadError } = await client.storage
    .from('canvas-images')
    .upload(path, bytes, { contentType: mediaType, upsert: false });
  if (uploadError) throw uploadError;
  return { path, sha256, mediaType };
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
  const image = findFirstImage(info.messages);
  const request = { system: info.system, messages: sanitizeMessages(info.messages) };
  const response = info.response ? jsonSafe(info.response) : null;
  const { data: row, error: insertError } = await getStudyClient()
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
    })
    .select('id')
    .single();
  if (insertError) throw insertError;

  if (!image) return;
  try {
    const uploaded = await uploadCanvasImage(
      participant.id,
      taskId,
      row.id,
      image.base64,
      image.mediaType
    );
    const { error: updateError } = await getStudyClient()
      .from('llm_calls')
      .update({
        image_path: uploaded.path,
        image_sha256: uploaded.sha256,
        image_media_type: uploaded.mediaType
      })
      .eq('id', row.id);
    if (updateError) throw updateError;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await getStudyClient()
      .from('llm_calls')
      .update({ error: info.error ?? message })
      .eq('id', row.id);
    console.warn('[study] canvas image upload failed:', error);
  }
}

export function createStudyCallObserver() {
  return (info: CallInfo) => {
    try {
      const event = getRequestEvent();
      const user = event.locals.user;
      if (!user || event.cookies.get('study-flow') !== '1') return;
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
