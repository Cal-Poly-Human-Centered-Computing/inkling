import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStudyTaskRunner } from './taskRunner';

const studyId = '00000000-0000-4000-8000-000000000001';
const taskId = '00000000-0000-4000-8000-000000000002';

describe('createStudyTaskRunner', () => {
  const fetchMock = vi.fn();
  const telemetry = {
    logEvent: vi.fn(),
    startTask: vi.fn().mockResolvedValue(undefined),
    finishTask: vi.fn().mockResolvedValue(undefined),
    flush: vi.fn().mockResolvedValue(undefined),
    isActive: vi.fn()
  };

  beforeEach(() => {
    vi.clearAllMocks();
    fetchMock.mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ id: taskId })
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fetches the current task when starting or resuming it', async () => {
    const task = {
      id: taskId,
      study_id: studyId,
      position: 1,
      title: 'Task',
      description: 'Instructions',
      starting_code: null,
      restricted: false,
      dataset_url: null,
      dataset_text: null,
      dataset_name: null,
      created_at: '',
      updated_at: ''
    };
    fetchMock.mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue(task)
    });
    const createRunner = (resumeTaskId?: string) =>
      createStudyTaskRunner({
        participant: { study_id: studyId, study_group: 'sketch' },
        tasks: [{ id: taskId, position: 1, title: 'Task', restricted: false }],
        telemetry,
        getState: () => ({}),
        resetState: vi.fn(),
        onStateChange: vi.fn(),
        resumeTaskId
      });

    let startedState: unknown;
    let resumedState: unknown;
    const startRunner = createRunner();
    const resumeRunner = createRunner(taskId);
    await startRunner.begin();
    await resumeRunner.resume();
    startedState = startRunner.state.currentTask;
    resumedState = resumeRunner.state.currentTask;

    const taskFetches = fetchMock.mock.calls.filter(([url]) =>
      String(url).startsWith('/api/study/task/')
    );
    expect(taskFetches).toHaveLength(2);
    expect(taskFetches[0][0]).toBe(`/api/study/task/${taskId}?study=${studyId}`);
    expect(taskFetches[1][0]).toBe(`/api/study/task/${taskId}?study=${studyId}`);
    expect(startedState).toEqual(task);
    expect(resumedState).toEqual(task);
  });
});
