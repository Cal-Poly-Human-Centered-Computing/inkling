import { redirect } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { setStudyFlowCookie } from '$lib/server/study';

/**
 * Sends signed-out visitors to /auth, unless `DISABLE_AUTH=true` is set.
 * Auth stays wired up either way; the flag only skips the redirect.
 * Study entry links and admin routes always require auth.
 */
export const load = ({ locals, url, cookies }) => {
  const studyEntryLink = url.pathname === '/study/start' && url.searchParams.has('study');
  const adminRoute = url.pathname === '/admin' || url.pathname.startsWith('/admin/');
  const authRequired = env.DISABLE_AUTH !== 'true' || studyEntryLink || adminRoute;
  // STUDY HOOK
  if (locals.user) {
    const directStudyMarker = url.pathname === '/' && url.searchParams.has('study');
    const redirectTarget = url.pathname === '/auth' ? url.searchParams.get('redirect') : null;
    const encodedStudyUrl = redirectTarget?.startsWith('/')
      ? new URL(redirectTarget, url.origin)
      : null;
    const studyMarkerOnRedirect = encodedStudyUrl?.searchParams.has('study') ?? false;
    const directAuthStudyMarker = url.pathname === '/auth' && url.searchParams.has('study');
    const studyId =
      (directStudyMarker ? url.searchParams.get('study') : null) ??
      encodedStudyUrl?.searchParams.get('study') ??
      (directAuthStudyMarker ? url.searchParams.get('study') : null);

    if (directStudyMarker || studyMarkerOnRedirect || directAuthStudyMarker) {
      setStudyFlowCookie({ cookies });
      const target = new URL('/study/start', url.origin);
      if (studyId !== null) target.searchParams.set('study', studyId);
      redirect(303, `${target.pathname}${target.search}`);
    }
  }
  const publicStudyEntry = url.pathname === '/study/access';
  if (authRequired && !url.pathname.startsWith('/auth') && !publicStudyEntry && !locals.user) {
    if (url.pathname === '/study' && url.searchParams.has('study')) {
      redirect(303, `/study/access?study=${encodeURIComponent(url.searchParams.get('study')!)}`);
    }
    redirect(303, `/auth?redirect=${encodeURIComponent(url.pathname + url.search)}`);
  }

  return { user: locals.user };
};
