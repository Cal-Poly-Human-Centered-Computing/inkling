import { redirect } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { setStudyFlowCookie } from '$lib/server/study';

/**
 * Sends signed-out visitors to /auth, unless `DISABLE_AUTH=true` is set.
 * Auth stays wired up either way; the flag only skips the redirect.
 */
export const load = ({ locals, url, cookies }) => {
  const authRequired = env.DISABLE_AUTH !== 'true';
  // STUDY HOOK
  if (locals.user) {
    const directStudyMarker =
      url.pathname === '/' && (url.searchParams.has('study') || url.searchParams.has('code'));
    const redirectTarget = url.pathname === '/auth' ? url.searchParams.get('redirect') : null;
    const encodedStudyUrl = redirectTarget?.startsWith('/')
      ? new URL(redirectTarget, url.origin)
      : null;
    const studyMarkerOnRedirect =
      encodedStudyUrl?.searchParams.has('study') ||
      encodedStudyUrl?.searchParams.has('code') ||
      false;
    const directAuthStudyMarker =
      url.pathname === '/auth' && (url.searchParams.has('study') || url.searchParams.has('code'));
    const studyId =
      (directStudyMarker ? url.searchParams.get('study') : null) ??
      encodedStudyUrl?.searchParams.get('study') ??
      (directAuthStudyMarker ? url.searchParams.get('study') : null);
    const studyCode =
      (directStudyMarker ? url.searchParams.get('code') : null) ??
      encodedStudyUrl?.searchParams.get('code') ??
      (directAuthStudyMarker ? url.searchParams.get('code') : null);

    if (directStudyMarker || studyMarkerOnRedirect || directAuthStudyMarker) {
      setStudyFlowCookie({ cookies });
      const target = new URL('/study/start', url.origin);
      if (studyId !== null) target.searchParams.set('study', studyId);
      if (studyCode !== null) target.searchParams.set('code', studyCode);
      redirect(303, `${target.pathname}${target.search}`);
    }
  }
  if (authRequired && !url.pathname.startsWith('/auth') && !locals.user) {
    redirect(303, `/auth?redirect=${encodeURIComponent(url.pathname + url.search)}`);
  }

  return { user: locals.user };
};
