import type { JSONContent } from '@tiptap/core';

export type TaskId = string;
export type StudyGroup = 'sketch' | 'nl';
export type Modality = 'code' | 'sketch' | 'nl';

export type StudyTaskSummary = {
  id: TaskId;
  position: number;
  title: string;
  restricted: boolean;
};

export type StudyTask = StudyTaskSummary & {
  study_id: string;
  description: JSONContent | null;
  starting_code: string | null;
  dataset_url: string | null;
  dataset_text: string | null;
  dataset_name: string | null;
  created_at: string;
  updated_at: string;
};

export function isUuid(value: unknown): value is TaskId {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

export function allowedModalities(
  task: Pick<StudyTaskSummary, 'restricted'>,
  group: StudyGroup
): Modality[] {
  if (!task.restricted) return ['code', 'sketch', 'nl'];
  return ['code', group === 'sketch' ? 'sketch' : 'nl'];
}
