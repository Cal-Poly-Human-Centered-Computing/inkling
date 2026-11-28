import { error, fail, redirect } from '@sveltejs/kit';
import { isAdmin } from '$lib/server/admin';
import { getStudyClient } from '$lib/server/study';
import { loadDatasetFromFile } from '$lib/utils/datasetLoader';
import { isUuid } from '$lib/study/config';

type TaskValues = {
  title: string;
  description: Record<string, unknown> | null;
  starting_code: string | null;
  restricted: boolean;
  dataset_url: string | null;
  dataset_text: string | null;
  dataset_name: string | null;
};

const MAX_DATASET_BYTES = 5 * 1024 * 1024;

function getString(formData: FormData, key: string, trim = true): string | null {
  const value = formData.get(key);
  return typeof value === 'string' ? (trim ? value.trim() : value) : null;
}

function parseTaskValues(formData: FormData): {
  values?: Omit<TaskValues, 'dataset_text' | 'dataset_name'>;
  datasetSource?: 'url' | 'file';
  message?: string;
} {
  const descriptionInput = getString(formData, 'description') ?? '';
  let description: Record<string, unknown> | null = null;
  if (descriptionInput) {
    if (new TextEncoder().encode(descriptionInput).byteLength > 5 * 1024 * 1024) {
      return { message: 'Task description must be no larger than 5 MB.' };
    }

    try {
      const parsed: unknown = JSON.parse(descriptionInput);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        Array.isArray(parsed) ||
        !('type' in parsed) ||
        parsed.type !== 'doc' ||
        !('content' in parsed) ||
        !Array.isArray(parsed.content)
      ) {
        return { message: 'Task description has an invalid rich-text document.' };
      }
      description = parsed as Record<string, unknown>;
    } catch {
      return { message: 'Task description has an invalid rich-text document.' };
    }
  }

  const datasetSource = getString(formData, 'dataset_source');
  if (datasetSource !== 'url' && datasetSource !== 'file') {
    return { message: 'Select a dataset source.' };
  }
  const datasetUrlInput = datasetSource === 'url' ? (getString(formData, 'dataset_url') ?? '') : '';
  if (datasetUrlInput) {
    try {
      const url = new URL(datasetUrlInput);
      if (url.protocol !== 'http:' && url.protocol !== 'https:')
        throw new Error('Invalid protocol');
    } catch {
      return { message: 'Dataset URL must be a valid HTTP or HTTPS URL.' };
    }
  }

  return {
    values: {
      title: getString(formData, 'title') ?? '',
      description,
      starting_code: getString(formData, 'starting_code', false)?.replace(/\r\n/g, '\n') || null,
      restricted: formData.get('restricted') === 'on',
      dataset_url: datasetUrlInput || null
    },
    datasetSource
  };
}

function requireAdmin(user: App.Locals['user']) {
  if (!isAdmin(user)) throw error(403, 'Forbidden');
}

export async function load({ locals, params }) {
  requireAdmin(locals.user);
  if (!isUuid(params.studyId) || !isUuid(params.taskId)) throw error(404, 'Task not found.');

  const { data, error: queryError } = await getStudyClient()
    .from('tasks')
    .select(
      'id,study_id,position,title,description,starting_code,restricted,dataset_url,dataset_text,dataset_name,created_at,updated_at'
    )
    .eq('study_id', params.studyId)
    .eq('id', params.taskId)
    .maybeSingle();
  if (queryError) throw queryError;
  if (!data) throw error(404, 'Task not found.');

  return { task: data };
}

export const actions = {
  deleteTask: async ({ locals, params }) => {
    requireAdmin(locals.user);
    if (!isUuid(params.studyId) || !isUuid(params.taskId)) throw error(404, 'Task not found.');

    const client = getStudyClient();
    const { data, error: deleteError } = await client
      .from('tasks')
      .delete()
      .eq('study_id', params.studyId)
      .eq('id', params.taskId)
      .select('id')
      .maybeSingle();
    if (deleteError) {
      if (deleteError.code === '23503') {
        return fail(409, {
          message: 'This task has participant activity and cannot be deleted.'
        });
      }
      throw deleteError;
    }
    if (!data) throw error(404, 'Task not found.');

    const { data: remainingTasks, error: queryError } = await client
      .from('tasks')
      .select('id')
      .eq('study_id', params.studyId)
      .order('position', { ascending: true });
    if (queryError) throw queryError;

    const { error: reorderError } = await client.rpc('reorder_study_tasks', {
      p_study_id: params.studyId,
      p_task_ids: (remainingTasks ?? []).map((task) => task.id)
    });
    if (reorderError) throw reorderError;

    redirect(303, '/admin');
  },
  deleteDataset: async ({ locals, params }) => {
    requireAdmin(locals.user);
    if (!isUuid(params.studyId) || !isUuid(params.taskId)) throw error(404, 'Task not found.');

    const { data, error: updateError } = await getStudyClient()
      .from('tasks')
      .update({ dataset_text: null, dataset_name: null })
      .eq('study_id', params.studyId)
      .eq('id', params.taskId)
      .select('id')
      .maybeSingle();
    if (updateError) throw updateError;
    if (!data) throw error(404, 'Task not found.');

    redirect(303, `/admin/studies/${params.studyId}/tasks/${params.taskId}`);
  },
  save: async ({ locals, params, request }) => {
    requireAdmin(locals.user);
    if (!isUuid(params.studyId) || !isUuid(params.taskId)) throw error(404, 'Task not found.');

    const formData = await request.formData();
    const parsed = parseTaskValues(formData);
    if (!parsed.values) return fail(400, { message: parsed.message });

    const client = getStudyClient();
    const { data: existingTask, error: taskError } = await client
      .from('tasks')
      .select('id,dataset_text,dataset_name')
      .eq('study_id', params.studyId)
      .eq('id', params.taskId)
      .maybeSingle();
    if (taskError) throw taskError;
    if (!existingTask) throw error(404, 'Task not found.');

    let datasetText: string | null = null;
    let datasetName: string | null = null;
    if (parsed.datasetSource === 'file') {
      const uploadedFile = formData.get('dataset_file');
      if (uploadedFile !== null && typeof uploadedFile === 'string' && uploadedFile !== '') {
        return fail(400, { message: 'Choose a valid dataset file.' });
      }

      if (uploadedFile && typeof uploadedFile !== 'string' && uploadedFile.name) {
        if (uploadedFile.size > MAX_DATASET_BYTES) {
          return fail(400, { message: 'Dataset text must be no larger than 5 MB.' });
        }
        try {
          await loadDatasetFromFile(uploadedFile);
        } catch (datasetError) {
          return fail(400, {
            message:
              datasetError instanceof Error
                ? datasetError.message
                : 'The uploaded file is not valid CSV or JSON data.'
          });
        }
        datasetText = await uploadedFile.text();
        if (new TextEncoder().encode(datasetText).byteLength > MAX_DATASET_BYTES) {
          return fail(400, { message: 'Dataset text must be no larger than 5 MB.' });
        }
        datasetName = uploadedFile.name;
      } else {
        datasetText = existingTask.dataset_text;
        datasetName = existingTask.dataset_name;
      }
    }

    const { data, error: updateError } = await client
      .from('tasks')
      .update({ ...parsed.values, dataset_text: datasetText, dataset_name: datasetName })
      .eq('study_id', params.studyId)
      .eq('id', params.taskId)
      .select('id')
      .maybeSingle();
    if (updateError) throw updateError;
    if (!data) throw error(404, 'Task not found.');

    redirect(303, `/admin/studies/${params.studyId}/tasks/${params.taskId}`);
  }
};
