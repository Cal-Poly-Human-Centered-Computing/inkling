import { error, type RequestEvent } from '@sveltejs/kit';
import { timingSafeEqual } from 'node:crypto';
import { isUuid } from '$lib/study/config';
import {
  getParticipant,
  getStudyClient,
  setStudyFlowCookie,
  studyFlowCookie,
  type Participant
} from './index';

type EnrollmentEvent = {
  locals: RequestEvent['locals'];
  cookies: RequestEvent['cookies'];
  setCookie?: boolean;
  studyId?: unknown;
  code?: unknown;
};

function constantTimeEqual(actual: string, expected: string) {
  const actualBytes = Buffer.from(actual);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

function accessCodeMatches(code: unknown, expected: string | null) {
  return !expected || (typeof code === 'string' && constantTimeEqual(code, expected));
}

export async function validateStudyAccessCode(studyId: unknown, code: unknown) {
  if (!isUuid(studyId)) throw error(400, 'Invalid study link.');

  const { data: study, error: studyError } = await getStudyClient()
    .from('studies')
    .select('access_code')
    .eq('id', studyId)
    .maybeSingle();
  if (studyError) throw studyError;
  if (!study) throw error(404, 'Study not found.');
  if (!accessCodeMatches(code, study.access_code)) {
    throw error(403, 'The access code was incorrect. Please try again.');
  }
  return studyId;
}

export async function enrollParticipant(event: EnrollmentEvent): Promise<Participant> {
  if (!event.locals.user) throw error(401, 'You must be signed in.');

  if (!isUuid(event.studyId)) throw error(400, 'Invalid study link.');
  const studyId = event.studyId;

  const existing = await getParticipant(event.locals.user.id, studyId);
  if (existing) return existing;

  if (!studyFlowCookie(event)) {
    throw error(403, 'This account did not arrive through the study sign-in link.');
  }

  const { data: study, error: studyError } = await getStudyClient()
    .from('studies')
    .select('access_code')
    .eq('id', studyId)
    .maybeSingle();
  if (studyError) throw studyError;
  if (!study) throw error(404, 'Study not found.');

  if (!accessCodeMatches(event.code, study.access_code)) {
    throw error(403, 'The access code was incorrect. Please try again.');
  }

  const { data, error: rpcError } = await getStudyClient().rpc('assign_participant', {
    p_user_id: event.locals.user.id,
    p_study_id: studyId
  });
  if (rpcError) {
    if (rpcError.message.includes('enrollment_closed')) {
      throw error(403, 'Enrollment for this study is closed.');
    }
    if (rpcError.message.includes('study_not_found')) {
      throw error(404, 'Study not found.');
    }
    throw rpcError;
  }
  if (!data) throw new Error('Study participant assignment returned no row.');
  if (event.setCookie) setStudyFlowCookie(event);
  return data as Participant;
}
