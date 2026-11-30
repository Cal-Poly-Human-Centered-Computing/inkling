import { error, fail, redirect } from '@sveltejs/kit';
import { isAdmin } from '$lib/server/admin';
import { getStudyClient } from '$lib/server/study';
import { isUuid } from '$lib/study/config';

type StudyValues = {
  name: string;
  description: string | null;
  consent_description: Record<string, unknown> | null;
  enrollment_open: boolean;
  access_code: string | null;
};

function requireAdmin(user: App.Locals['user']) {
  if (!isAdmin(user)) throw error(403, 'Forbidden');
}

function parseStudyValues(formData: FormData): StudyValues | null {
  const name = String(formData.get('name') ?? '').trim();
  const description = String(formData.get('study_description') ?? '').trim();
  const consentInput = String(formData.get('description') ?? '').trim();
  const accessCode = String(formData.get('access_code') ?? '').trim();

  if (!name || (accessCode && !/^[A-Za-z0-9_-]{8}$/.test(accessCode))) return null;

  let consentDescription: Record<string, unknown> | null = null;
  if (consentInput) {
    if (new TextEncoder().encode(consentInput).byteLength > 5 * 1024 * 1024) return null;
    try {
      const parsed: unknown = JSON.parse(consentInput);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        Array.isArray(parsed) ||
        !('type' in parsed) ||
        parsed.type !== 'doc' ||
        !('content' in parsed) ||
        !Array.isArray(parsed.content)
      ) {
        return null;
      }
      const document = parsed as Record<string, unknown>;
      const blocks = document.content as unknown[];
      const emptyParagraph =
        blocks.length === 0 ||
        (blocks.length === 1 &&
          !!blocks[0] &&
          typeof blocks[0] === 'object' &&
          !Array.isArray(blocks[0]) &&
          'type' in blocks[0] &&
          blocks[0].type === 'paragraph' &&
          (!('content' in blocks[0]) ||
            !Array.isArray(blocks[0].content) ||
            blocks[0].content.length === 0));
      consentDescription = emptyParagraph ? null : document;
    } catch {
      return null;
    }
  }

  return {
    name,
    description: description || null,
    consent_description: consentDescription,
    enrollment_open: formData.get('enrollment_open') === 'on',
    access_code: accessCode || null
  };
}

export async function load({ locals }) {
  requireAdmin(locals.user);

  const client = getStudyClient();
  const [studyResult, taskResult] = await Promise.all([
    client
      .from('studies')
      .select(
        'id,name,description,consent_description,enrollment_open,access_code,created_at,updated_at'
      )
      .order('created_at', { ascending: false }),
    client
      .from('tasks')
      .select('id,study_id,position,title,restricted')
      .order('position', { ascending: true })
  ]);
  if (studyResult.error) throw studyResult.error;
  if (taskResult.error) throw taskResult.error;

  const tasksByStudy = new Map<
    string,
    { id: string; position: number; title: string; restricted: boolean }[]
  >();
  for (const task of taskResult.data ?? []) {
    const tasks = tasksByStudy.get(task.study_id) ?? [];
    tasks.push(task);
    tasksByStudy.set(task.study_id, tasks);
  }

  return {
    studies: (studyResult.data ?? []).map((study) => ({
      ...study,
      tasks: tasksByStudy.get(study.id) ?? []
    }))
  };
}

export const actions = {
  create: async ({ locals, request }) => {
    requireAdmin(locals.user);

    const values = parseStudyValues(await request.formData());
    if (!values) {
      return fail(400, {
        action: 'create',
        message:
          'Enter a study name, valid consent description, and an access code of exactly 8 valid characters, or leave it blank.'
      });
    }

    const { error: insertError } = await getStudyClient().from('studies').insert(values);
    if (insertError) throw insertError;

    redirect(303, '/admin');
  },

  createTask: async ({ locals, request }) => {
    requireAdmin(locals.user);

    const formData = await request.formData();
    const studyId = String(formData.get('study_id') ?? '');
    if (!isUuid(studyId)) return fail(400, { action: 'createTask', message: 'Invalid study.' });

    const client = getStudyClient();
    const { data: study, error: studyError } = await client
      .from('studies')
      .select('id')
      .eq('id', studyId)
      .maybeSingle();
    if (studyError) throw studyError;
    if (!study) return fail(404, { action: 'createTask', message: 'Study not found.' });

    const { data: lastTask, error: taskQueryError } = await client
      .from('tasks')
      .select('position')
      .eq('study_id', studyId)
      .order('position', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (taskQueryError) throw taskQueryError;

    const { data: task, error: insertError } = await client
      .from('tasks')
      .insert({
        study_id: studyId,
        position: (lastTask?.position ?? 0) + 1,
        title: '',
        restricted: false
      })
      .select('id')
      .single();
    if (insertError) throw insertError;

    redirect(303, `/admin/studies/${studyId}/tasks/${task.id}`);
  },

  reorderTasks: async ({ locals, request }) => {
    requireAdmin(locals.user);

    const formData = await request.formData();
    const studyId = String(formData.get('study_id') ?? '');
    const rawTaskIds = formData.getAll('task_ids');
    if (!isUuid(studyId) || rawTaskIds.some((id) => typeof id !== 'string' || !isUuid(id))) {
      return fail(400, { action: 'reorderTasks', message: 'Invalid task order.' });
    }
    const taskIds = rawTaskIds as string[];

    const { error: reorderError } = await getStudyClient().rpc('reorder_study_tasks', {
      p_study_id: studyId,
      p_task_ids: taskIds
    });
    if (reorderError) {
      if (reorderError.message.includes('study_has_participants')) {
        return fail(409, {
          action: 'reorderTasks',
          studyId,
          message: 'Task order is locked because participants have enrolled in this study.'
        });
      }
      if (reorderError.message.includes('invalid_task_order')) {
        return fail(400, {
          action: 'reorderTasks',
          studyId,
          message: 'Task order is out of date. Reload the page and try again.'
        });
      }
      throw reorderError;
    }

    return { action: 'reorderTasks', studyId, success: true };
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
          'Enter a study name, valid consent description, and an access code of exactly 8 valid characters, or leave it blank.'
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
