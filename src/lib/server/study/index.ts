import { env as publicEnv } from '$env/dynamic/public';
import { env as privateEnv } from '$env/dynamic/private';
import { dev } from '$app/environment';
import { error, type RequestEvent } from '@sveltejs/kit';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { StudyGroup, TaskId } from '$lib/study/config';

export type Participant = {
  id: string;
  user_id: string;
  study_group: StudyGroup;
  task_order: TaskId[];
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

export async function getParticipant(userId: string): Promise<Participant | null> {
  const { data, error: queryError } = await getServiceClient()
    .from('participants')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (queryError) throw queryError;
  return data as Participant | null;
}

export async function requireParticipant(locals: App.Locals): Promise<{
  user: NonNullable<App.Locals['user']>;
  participant: Participant;
}> {
  if (!locals.user) throw error(401, 'You must be signed in.');
  const participant = await getParticipant(locals.user.id);
  if (!participant) throw error(403, 'You are not enrolled in the study.');
  return { user: locals.user, participant };
}

export function studyFlowCookie(event: Pick<RequestEvent, 'cookies'>) {
  return event.cookies.get('study-flow') === '1';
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
