import { afterEach, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import AdminPage from './+page.svelte';

afterEach(() => {
  vi.restoreAllMocks();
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
