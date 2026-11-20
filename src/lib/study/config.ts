export const TASKS = ['convergent-1', 'convergent-2', 'divergent-1', 'divergent-2'] as const;

export type TaskId = (typeof TASKS)[number];
export type StudyGroup = 'sketch' | 'nl';
export type Modality = 'code' | 'sketch' | 'nl';

// TODO(owner): list the task ids where the group restricts modality
export const GROUP_RESTRICTED_TASKS: TaskId[] = [];

export function isTaskId(value: unknown): value is TaskId {
  return typeof value === 'string' && (TASKS as readonly string[]).includes(value);
}

export function allowedModalities(taskId: TaskId, group: StudyGroup): Modality[] {
  if (!GROUP_RESTRICTED_TASKS.includes(taskId)) return ['code', 'sketch', 'nl'];
  return ['code', group === 'sketch' ? 'sketch' : 'nl'];
}
