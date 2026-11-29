import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStudyTaskRunner } from './taskRunner';

const studyId = '00000000-0000-4000-8000-000000000001';
const taskId = '00000000-0000-4000-8000-000000000002';

describe('createStudyTaskRunner', () => {
  const fetchMock = vi.fn();
  const telemetry = {
    logEvent: vi.fn(),
    startTask: vi.fn().mockResolvedValue(undefined),
    resumeTask: vi.fn().mockResolvedValue(undefined),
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

  it('starts fresh tasks and resumes existing tasks without logging a start', async () => {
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
        getState: () => ({ code: '', canvas: { objects: [] }, nl: [] }),
        resetState: vi.fn(),
        onStateChange: vi.fn(),
        resumeTaskId
      });

    const startRunner = createRunner();
    const resumeRunner = createRunner(taskId);
    await startRunner.begin();
    const taskFetches = fetchMock.mock.calls.filter(([url]) =>
      String(url).startsWith('/api/study/task/')
    );
    expect(taskFetches[0][0]).toBe(`/api/study/task/${taskId}?study=${studyId}`);
    expect(startRunner.state.currentTask).toEqual(task);
    expect(telemetry.startTask).toHaveBeenCalledExactlyOnceWith(
      taskId,
      { code: '', canvas: { objects: [] }, nl: [] },
      'sketch',
      ['code', 'sketch', 'nl']
    );
    expect(telemetry.resumeTask).not.toHaveBeenCalled();
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).startsWith('/api/study/progress'))
    ).toHaveLength(1);

    telemetry.startTask.mockClear();
    telemetry.resumeTask.mockClear();
    fetchMock.mockClear();

    await resumeRunner.resume();
    const resumedTaskFetches = fetchMock.mock.calls.filter(([url]) =>
      String(url).startsWith('/api/study/task/')
    );
    expect(resumedTaskFetches).toHaveLength(1);
    expect(resumedTaskFetches[0][0]).toBe(`/api/study/task/${taskId}?study=${studyId}`);
    expect(resumeRunner.state.currentTask).toEqual(task);
    expect(telemetry.resumeTask).toHaveBeenCalledExactlyOnceWith(taskId, {
      code: '',
      canvas: { objects: [] },
      nl: []
    });
    expect(telemetry.startTask).not.toHaveBeenCalled();
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).startsWith('/api/study/progress'))
    ).toHaveLength(0);
  });
});
