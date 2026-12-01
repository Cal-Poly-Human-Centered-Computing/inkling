import { expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import TaskInstructionsModal from './TaskInstructionsModal.svelte';

test('renders rich task instructions and inline images', async () => {
  const imageSource = 'data:image/png;base64,aW1hZ2U=';
  const screen = await render(TaskInstructionsModal, {
    taskCount: 2,
    currentTask: {
      id: '00000000-0000-4000-8000-000000000001',
      study_id: '00000000-0000-4000-8000-000000000002',
      position: 1,
      title: 'Explore the data',
      restricted: false,
      description: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Create a ', marks: [{ type: 'bold' }] },
              { type: 'text', text: 'visualization.' },
              { type: 'image', attrs: { src: imageSource, alt: 'Example chart' } }
            ]
          }
        ]
      },
      starting_code: null,
      dataset_url: null,
      dataset_text: null,
      dataset_name: null,
      created_at: '',
      updated_at: ''
    }
  });

  expect(screen.container.querySelector('.modal-card-title')?.textContent).toContain(
    'Task 1 of 2: Explore the data'
  );
  expect(screen.container.querySelector('strong')?.textContent).toBe('Create a ');
  expect(screen.container.textContent).toContain('visualization.');
  expect(screen.container.querySelector('img')).toMatchObject({
    src: imageSource,
    alt: 'Example chart'
  });
  screen.unmount();
});
