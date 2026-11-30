import { expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import DatasetToolbar from './DatasetToolbar.svelte';

const toolbarProps = {
  studyMode: true,
  taskCount: 1,
  currentTask: {
    id: '00000000-0000-4000-8000-000000000001',
    study_id: '00000000-0000-4000-8000-000000000002',
    position: 1,
    title: 'Explore the data',
    restricted: false,
    description: { type: 'doc', content: [{ type: 'paragraph' }] },
    starting_code: null,
    dataset_url: null,
    dataset_text: null,
    dataset_name: null,
    created_at: '',
    updated_at: ''
  }
};

test('opens task instructions when explicitly starting a new task', async () => {
  const screen = await render(DatasetToolbar, {
    ...toolbarProps,
    openTaskInstructions: true
  });
  expect(screen.container.querySelector('.modal[role="dialog"]')).not.toBeNull();
  expect(screen.container.querySelector('.modal-card-title')?.textContent).toContain(
    'Task 1 of 1: Explore the data'
  );

  screen.unmount();
});

test('does not open task instructions by default', async () => {
  const screen = await render(DatasetToolbar, toolbarProps);

  expect(screen.container.querySelector('.modal[role="dialog"]')).toBeNull();

  screen.unmount();
});

test.each([
  ['URL', { dataset_url: 'https://example.com/data.csv' }],
  ['inline text', { dataset_text: 'value\n1' }]
])('disables dataset attachment when the task has a %s dataset', async (_, datasetSource) => {
  const screen = await render(DatasetToolbar, {
    ...toolbarProps,
    currentTask: { ...toolbarProps.currentTask, ...datasetSource }
  });

  const attachButton = screen.container.querySelector<HTMLButtonElement>(
    'button[aria-label="Attach dataset"]'
  );
  expect(attachButton?.disabled).toBe(true);

  screen.unmount();
});
