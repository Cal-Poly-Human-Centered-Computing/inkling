import { redirect, type RequestHandler } from '@sveltejs/kit';
import { setStudyFlowCookie } from '$lib/server/study';

const STUDY_START = '/study/start';

export const GET: RequestHandler = async ({ url, locals, cookies }) => {
  const authCode = url.searchParams.get('code');
  const studyId = url.searchParams.get('study');
  const accessCode = url.searchParams.get('study_code');
  const next = url.searchParams.get('next') ?? STUDY_START;

  if (next !== STUDY_START || !authCode) {
    redirect(
      303,
      `/auth?error=${encodeURIComponent('This magic link is invalid or has expired. Please request a new one.')}`
    );
  }

  const { error: exchangeError } = await locals.supabase.auth.exchangeCodeForSession(authCode);
  if (exchangeError) {
    redirect(
      303,
      `/auth?error=${encodeURIComponent('This magic link is invalid or has expired. Please request a new one.')}`
    );
  }

  setStudyFlowCookie({ cookies });
  const target = new URL(STUDY_START, url.origin);
  if (studyId !== null) target.searchParams.set('study', studyId);
  if (accessCode !== null) target.searchParams.set('code', accessCode);
  redirect(303, `${target.pathname}${target.search}`);
};
