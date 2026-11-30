import { afterEach, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import AdminPage from './+page.svelte';

afterEach(() => {
  vi.restoreAllMocks();
});

test('copies the public start link for a study', async () => {
  const studyId = '00000000-0000-4000-8000-000000000001';
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText }
  });
  const screen = await render(AdminPage, {
    params: {},
    data: {
      user: null,
      studies: [
        {
          id: studyId,
          name: 'Study',
          description: null,
          consent_description: null,
          enrollment_open: false,
          access_code: null,
          created_at: '',
          updated_at: '',
          tasks: []
        }
      ]
    },
    form: null
  });

  const studyLinkInput = screen.container.querySelector<HTMLInputElement>(
    '[aria-label="Study link for Study"]'
  );
  expect(studyLinkInput?.readOnly).toBe(true);
  expect(studyLinkInput?.value).toBe(`${window.location.origin}/study/start?study=${studyId}`);
  screen.container.querySelector<HTMLButtonElement>('[aria-label="Copy link to Study"]')?.click();
  await expect
    .poll(() => writeText.mock.calls[0]?.[0])
    .toBe(`${window.location.origin}/study/start?study=${studyId}`);
  await expect
    .poll(() => screen.container.querySelector('[aria-label="Study link copied"]'))
    .not.toBeNull();
  expect(screen.container.querySelector('[aria-label="Study link copied"]')?.classList).toContain(
    'is-success'
  );
  expect(screen.container.querySelectorAll('input[name="description"]')).toHaveLength(2);
  expect(screen.container.querySelectorAll('textarea[name="study_description"]')).toHaveLength(2);
  expect(screen.container.textContent).toContain('Consent form description');
  screen.unmount();
});

test('dragging a task row updates order and submits the new task list', async () => {
  const studyId = '00000000-0000-4000-8000-000000000001';
  const firstTaskId = '00000000-0000-4000-8000-000000000002';
  const secondTaskId = '00000000-0000-4000-8000-000000000003';
  const screen = await render(AdminPage, {
    params: {},
    data: {
      user: null,
      studies: [
        {
          id: studyId,
          name: 'Study',
          description: null,
          consent_description: null,
          enrollment_open: false,
          access_code: null,
          created_at: '',
          updated_at: '',
          tasks: [
            { id: firstTaskId, position: 1, title: 'First', restricted: false },
            { id: secondTaskId, position: 2, title: 'Second', restricted: true }
          ]
        }
      ]
    },
    form: { action: 'reorderTasks', studyId, success: true }
  });
  expect(screen.container.querySelector('[role="alert"]')).toBeNull();
  const requestSubmit = vi
    .spyOn(HTMLFormElement.prototype, 'requestSubmit')
    .mockImplementation(() => {});
  const [firstRow, secondRow] =
    screen.container.querySelectorAll<HTMLTableRowElement>('tr[data-task-id]');
  const dataTransfer = new DataTransfer();

  firstRow.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer }));
  secondRow.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true }));
  secondRow.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));

  await expect
    .poll(() =>
      Array.from(screen.container.querySelectorAll<HTMLInputElement>('input[name="task_ids"]')).map(
        (input) => input.value
      )
    )
    .toEqual([secondTaskId, firstTaskId]);
  expect(requestSubmit).toHaveBeenCalledOnce();
  screen.unmount();
});
