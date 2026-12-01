import { expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import StartingCodeEditor from './StartingCodeEditor.svelte';

test('renders Monaco and submits the initial starting code value', async () => {
  const initialCode = 'const answer = 42;\n';
  const runtimeErrors: string[] = [];
  const onError = (event: ErrorEvent) => runtimeErrors.push(event.message);
  const onRejection = (event: PromiseRejectionEvent) => runtimeErrors.push(String(event.reason));
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  const screen = await render(StartingCodeEditor, { value: initialCode });

  await expect
    .poll(() => screen.container.querySelector('.monaco-editor'), { timeout: 10000 })
    .not.toBeNull();
  expect(
    screen.container.querySelector<HTMLInputElement>('input[name="starting_code"]')?.value
  ).toBe(initialCode);
  expect(runtimeErrors).toEqual([]);
  window.removeEventListener('error', onError);
  window.removeEventListener('unhandledrejection', onRejection);
  screen.unmount();
});
