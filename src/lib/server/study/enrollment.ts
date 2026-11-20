import { env } from '$env/dynamic/private';
import { error, type RequestEvent } from '@sveltejs/kit';
import { timingSafeEqual } from 'node:crypto';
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
  code?: unknown;
};

function constantTimeEqual(actual: string, expected: string) {
  const actualBytes = Buffer.from(actual);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

function accessCodeMatches(code: unknown) {
  const expected = env.STUDY_ACCESS_CODE;
  return !expected || (typeof code === 'string' && constantTimeEqual(code, expected));
}

export async function enrollParticipant(event: EnrollmentEvent): Promise<Participant> {
  if (!event.locals.user) throw error(401, 'You must be signed in.');

  const existing = await getParticipant(event.locals.user.id);
  if (existing) return existing;

  if (env.STUDY_ENROLLMENT_OPEN !== 'true') {
    throw error(403, 'Study enrollment is closed.');
  }

  if (!studyFlowCookie(event)) {
    throw error(403, 'This account did not arrive through the study sign-in link.');
  }

  if (!accessCodeMatches(event.code)) {
    throw error(403, 'The study access code is invalid.');
  }

  const { data, error: rpcError } = await getStudyClient().rpc('assign_participant', {
    p_user_id: event.locals.user.id
  });
  if (rpcError) throw rpcError;
  if (!data) throw new Error('Study participant assignment returned no row.');
  if (event.setCookie) setStudyFlowCookie(event);
  return data as Participant;
}
