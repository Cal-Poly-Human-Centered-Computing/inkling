import { error } from '@sveltejs/kit';
import { isTaskId, type TaskId } from '$lib/study/config';

export const MAX_EVENT_BATCH = 200;
export const MAX_EVENT_PAYLOAD_BYTES = 64 * 1024;
export const MAX_SNAPSHOT_STATE_BYTES = 256 * 1024;

export function parseTaskId(value: unknown): TaskId {
  if (!isTaskId(value)) throw error(400, 'Invalid task_id.');
  return value;
}

export function parseSeq(value: unknown) {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw error(400, 'seq must be a non-negative integer.');
  }
  return value as number;
}

export function parseClientTimestamp(value: unknown) {
  if (value == null) return null;
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    throw error(400, 'client_ts must be an ISO timestamp.');
  }
  return value;
}

export function jsonByteLength(value: unknown) {
  return Buffer.byteLength(JSON.stringify(value));
}

export function parseObjectBody(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw error(400, 'Request body must be a JSON object.');
  }
  return body as Record<string, unknown>;
}
