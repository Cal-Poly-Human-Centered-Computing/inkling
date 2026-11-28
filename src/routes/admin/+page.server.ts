import { error, fail, redirect } from '@sveltejs/kit';
import { isAdmin } from '$lib/server/admin';
import { getStudyClient } from '$lib/server/study';
import { isUuid } from '$lib/study/config';

type StudyValues = {
  name: string;
  description: string | null;
  enrollment_open: boolean;
  access_code: string | null;
};

function requireAdmin(user: App.Locals['user']) {
  if (!isAdmin(user)) throw error(403, 'Forbidden');
}

function parseStudyValues(formData: FormData): StudyValues | null {
  const name = String(formData.get('name') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim();
  const accessCode = String(formData.get('access_code') ?? '').trim();

  if (!name || (accessCode && !/^[A-Za-z0-9_-]{8}$/.test(accessCode))) return null;

  return {
    name,
    description: description || null,
    enrollment_open: formData.get('enrollment_open') === 'on',
    access_code: accessCode || null
  };
}

export async function load({ locals }) {
  requireAdmin(locals.user);

  const { data, error: queryError } = await getStudyClient()
    .from('studies')
    .select('id,name,description,enrollment_open,access_code,created_at,updated_at')
    .order('created_at', { ascending: false });
  if (queryError) throw queryError;

  return { studies: data ?? [] };
}

export const actions = {
  create: async ({ locals, request }) => {
    requireAdmin(locals.user);

    const values = parseStudyValues(await request.formData());
    if (!values) {
      return fail(400, {
        action: 'create',
        message:
          'Enter a study name and an access code of exactly 8 valid characters, or leave it blank.'
      });
    }

    const { error: insertError } = await getStudyClient().from('studies').insert(values);
    if (insertError) throw insertError;

    redirect(303, '/admin');
  },

  update: async ({ locals, request }) => {
    requireAdmin(locals.user);

    const formData = await request.formData();
    const id = String(formData.get('id') ?? '');
    const values = parseStudyValues(formData);
    if (!isUuid(id)) return fail(400, { action: 'update', studyId: id, message: 'Invalid study.' });
    if (!values) {
      return fail(400, {
        action: 'update',
        studyId: id,
        message:
          'Enter a study name and an access code of exactly 8 valid characters, or leave it blank.'
      });
    }

    const { data, error: updateError } = await getStudyClient()
      .from('studies')
      .update(values)
      .eq('id', id)
      .select('id')
      .maybeSingle();
    if (updateError) throw updateError;
    if (!data) return fail(404, { action: 'update', studyId: id, message: 'Study not found.' });

    redirect(303, '/admin');
  }
};
