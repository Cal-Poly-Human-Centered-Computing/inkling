import { env as publicEnv } from '$env/dynamic/public';
import { env as privateEnv } from '$env/dynamic/private';
import { dev } from '$app/environment';
import { error, type RequestEvent } from '@sveltejs/kit';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { JSONContent } from '@tiptap/core';
import {
  isUuid,
  type StudyGroup,
  type StudyTask,
  type StudyTaskSummary,
  type TaskId
} from '$lib/study/config';

export type Participant = {
  id: string;
  user_id: string;
  study_id: string;
  study_group: StudyGroup;
  seq_number: number;
  status: 'in_progress' | 'completed' | 'abandoned' | 'withdrawn';
  consented_at: string | null;
  created_at: string;
  completed_at: string | null;
};

let client: SupabaseClient | undefined;

function getServiceClient() {
  if (client) return client;
  const url = publicEnv.PUBLIC_SUPABASE_URL;
  const key = privateEnv.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Study Supabase service credentials are not configured.');
  client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  return client;
}

export function getStudyClient() {
  return getServiceClient();
}

export async function getParticipant(
  userId: string,
  studyId?: string
): Promise<Participant | null> {
  let query = getServiceClient().from('participants').select('*').eq('user_id', userId);
  if (studyId) query = query.eq('study_id', studyId);
  const { data, error: queryError } = await query.maybeSingle();
  if (queryError) throw queryError;
  return data as Participant | null;
}

export async function getTaskSummaries(studyId: string): Promise<StudyTaskSummary[]> {
  if (!isUuid(studyId)) throw new Error('Invalid study id.');
  const { data, error: queryError } = await getServiceClient()
    .from('tasks')
    .select('id,position,title,restricted')
    .eq('study_id', studyId)
    .order('position', { ascending: true });
  if (queryError) throw queryError;
  return (data ?? []) as StudyTaskSummary[];
}

export async function getStudyResponse(participantId: string, instrumentId: string) {
  const { data, error: queryError } = await getServiceClient()
    .from('responses')
    .select('id,answers')
    .eq('participant_id', participantId)
    .eq('instrument_id', instrumentId)
    .maybeSingle();
  if (queryError) throw queryError;
  return data as { id: number; answers: unknown } | null;
}

export async function getStudyConsentDescription(studyId: string) {
  const { data, error: queryError } = await getServiceClient()
    .from('studies')
    .select('consent_description')
    .eq('id', studyId)
    .maybeSingle();
  if (queryError) throw queryError;
  return (data?.consent_description ?? null) as JSONContent | null;
}

export async function saveStudyResponse(
  participantId: string,
  instrumentId: string,
  answers: unknown
) {
  const { error: queryError } = await getServiceClient().from('responses').upsert(
    {
      participant_id: participantId,
      instrument_id: instrumentId,
      answers,
      submitted_at: new Date().toISOString()
    },
    { onConflict: 'participant_id,instrument_id' }
  );
  if (queryError) throw queryError;
}

export async function getTask(taskId: string, studyId: string): Promise<StudyTask | null> {
  if (!isUuid(taskId) || !isUuid(studyId)) return null;
  const { data, error: queryError } = await getServiceClient()
    .from('tasks')
    .select(
      'id,study_id,position,title,description,starting_code,restricted,dataset_url,dataset_text,dataset_name,created_at,updated_at'
    )
    .eq('id', taskId)
    .eq('study_id', studyId)
    .maybeSingle();
  if (queryError) throw queryError;
  return data as StudyTask | null;
}

export async function taskBelongsToStudy(taskId: string, studyId: string): Promise<boolean> {
  if (!isUuid(taskId) || !isUuid(studyId)) return false;
  const { data, error: queryError } = await getServiceClient()
    .from('tasks')
    .select('id')
    .eq('id', taskId)
    .eq('study_id', studyId)
    .maybeSingle();
  if (queryError) throw queryError;
  return data !== null;
}

export async function requireParticipant(
  locals: App.Locals,
  studyId: unknown
): Promise<{
  user: NonNullable<App.Locals['user']>;
  participant: Participant;
}> {
  if (!locals.user) throw error(401, 'You must be signed in.');
  if (!isUuid(studyId)) throw error(400, 'A valid study id is required.');
  const participant = await getParticipant(locals.user.id, studyId);
  if (!participant) throw error(403, 'You are not enrolled in the study.');
  return { user: locals.user, participant };
}

export function studyFlowCookie(event: Pick<RequestEvent, 'cookies'>) {
  return event.cookies.get('study-flow') === '1';
}

export function studyEntryCookie(event: Pick<RequestEvent, 'cookies'>, studyId: string) {
  const value = event.cookies.get('study-entry');
  if (!value) return null;

  try {
    const entry: unknown = JSON.parse(value);
    if (
      entry &&
      typeof entry === 'object' &&
      'studyId' in entry &&
      entry.studyId === studyId &&
      'code' in entry &&
      typeof entry.code === 'string'
    ) {
      return entry.code;
    }
  } catch {
    return null;
  }
  return null;
}

export function setStudyEntryCookie(
  event: Pick<RequestEvent, 'cookies'>,
  studyId: string,
  code: string
) {
  event.cookies.set('study-entry', JSON.stringify({ studyId, code }), {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: !dev,
    maxAge: 60 * 60
  });
}

export function clearStudyEntryCookie(event: Pick<RequestEvent, 'cookies'>) {
  event.cookies.delete('study-entry', { path: '/' });
}

export function setStudyFlowCookie(event: Pick<RequestEvent, 'cookies'>) {
  event.cookies.set('study-flow', '1', {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: !dev,
    maxAge: 60 * 60 * 24 * 30
  });
}
