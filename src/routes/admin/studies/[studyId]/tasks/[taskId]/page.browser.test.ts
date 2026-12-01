import { expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import TaskPage from './+page.svelte';

test('switches between dataset URL and file upload controls', async () => {
  const taskId = '00000000-0000-4000-8000-000000000002';
  const screen = await render(TaskPage, {
    params: {
      studyId: '00000000-0000-4000-8000-000000000001',
      taskId
    },
    data: {
      user: null,
      task: {
        id: taskId,
        study_id: '00000000-0000-4000-8000-000000000001',
        position: 1,
        title: 'Task',
        description: { type: 'doc', content: [{ type: 'paragraph' }] },
        starting_code: null,
        restricted: false,
        dataset_url: 'https://example.com/data.csv',
        dataset_text: null,
        dataset_name: null,
        created_at: '',
        updated_at: ''
      }
    },
    form: null
  });

  const sourceSelect = screen.container.querySelector<HTMLSelectElement>('#dataset-source')!;
  expect(screen.container.querySelector('#dataset-url')).not.toBeNull();
  expect(screen.container.querySelector('#dataset-file')).toBeNull();
  expect(screen.container.querySelector('[name="dataset_text"]')).toBeNull();

  sourceSelect.value = 'file';
  sourceSelect.dispatchEvent(new Event('change', { bubbles: true }));
  await expect.poll(() => screen.container.querySelector('#dataset-file')).not.toBeNull();
  expect(screen.container.querySelector('#dataset-url')).toBeNull();

  const fileInput = screen.container.querySelector<HTMLInputElement>('#dataset-file')!;
  const transfer = new DataTransfer();
  transfer.items.add(new File(['a,b\n1,2'], 'data.csv', { type: 'text/csv' }));
  Object.defineProperty(fileInput, 'files', { value: transfer.files });
  fileInput.dispatchEvent(new Event('change', { bubbles: true }));
  await expect.poll(() => screen.container.textContent).toContain('Selected: data.csv');
  expect(screen.container.textContent).not.toContain('a,b');

  const removeButton = screen.container.querySelector<HTMLButtonElement>(
    'button[formaction="?/deleteDataset"]'
  );
  expect(removeButton?.textContent).toContain('Remove file');
  removeButton?.click();
  await expect.poll(() => screen.container.textContent).not.toContain('Selected: data.csv');
  expect(screen.container.querySelector('button[formaction="?/deleteDataset"]')).toBeNull();
  expect(fileInput.value).toBe('');
  screen.unmount();
});

test('offers a delete action for a saved uploaded dataset', async () => {
  const taskId = '00000000-0000-4000-8000-000000000002';
  const screen = await render(TaskPage, {
    params: {
      studyId: '00000000-0000-4000-8000-000000000001',
      taskId
    },
    data: {
      user: null,
      task: {
        id: taskId,
        study_id: '00000000-0000-4000-8000-000000000001',
        position: 1,
        title: 'Task',
        description: { type: 'doc', content: [{ type: 'paragraph' }] },
        starting_code: null,
        restricted: false,
        dataset_url: null,
        dataset_text: 'a,b\n1,2',
        dataset_name: 'saved.csv',
        created_at: '',
        updated_at: ''
      }
    },
    form: null
  });

  const deleteButton = screen.container.querySelector<HTMLButtonElement>(
    'button[formaction="?/deleteDataset"]'
  );
  expect(deleteButton?.textContent).toContain('Remove file');
  expect(screen.container.textContent).toContain('Current file: saved.csv');
  expect(screen.container.querySelector('[name="dataset_text"]')).toBeNull();
  screen.unmount();
});

test('shows a separate delete-task form at the bottom of the editor', async () => {
  const taskId = '00000000-0000-4000-8000-000000000002';
  const screen = await render(TaskPage, {
    params: {
      studyId: '00000000-0000-4000-8000-000000000001',
      taskId
    },
    data: {
      user: null,
      task: {
        id: taskId,
        study_id: '00000000-0000-4000-8000-000000000001',
        position: 1,
        title: 'Task',
        description: { type: 'doc', content: [{ type: 'paragraph' }] },
        starting_code: null,
        restricted: false,
        dataset_url: null,
        dataset_text: null,
        dataset_name: null,
        created_at: '',
        updated_at: ''
      }
    },
    form: null
  });

  const deleteButton = screen.container.querySelector<HTMLButtonElement>(
    'button[formaction="?/deleteTask"]'
  );
  expect(deleteButton?.textContent).toContain('Delete task');
  expect(deleteButton?.previousElementSibling?.textContent).toContain('Save task');
  screen.unmount();
});
