import { expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import RichTextEditor from './RichTextEditor.svelte';

test('pasted image files are embedded as inline data URIs in the JSON document', async () => {
  const screen = await render(RichTextEditor, { content: null });
  const editor = screen.container.querySelector('.tiptap');
  expect(editor).not.toBeNull();

  const imageFile = new File(['image-data'], 'image.png', { type: 'image/png' });
  const clipboard = new DataTransfer();
  clipboard.items.add(imageFile);
  expect(clipboard.items.length).toBe(1);
  expect(clipboard.items[0].kind).toBe('file');
  expect(clipboard.items[0].type).toBe('image/png');
  const pasteEvent = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(pasteEvent, 'clipboardData', { value: clipboard });
  editor!.dispatchEvent(pasteEvent);

  await expect
    .poll(() => {
      const input = screen.container.querySelector<HTMLInputElement>('input[name="description"]');
      if (!input) return null;
      const document = JSON.parse(input.value);
      type Node = { type: string; attrs?: { src?: string }; content?: Node[] };
      const findImageSource = (nodes: Node[]): string | undefined => {
        for (const node of nodes) {
          if (node.type === 'image') return node.attrs?.src;
          if (node.content) {
            const nestedSource: string | undefined = findImageSource(node.content);
            if (nestedSource) return nestedSource;
          }
        }
        return undefined;
      };
      return findImageSource(document.content);
    })
    .toBe(`data:image/png;base64,${btoa('image-data')}`);
  screen.unmount();
});
