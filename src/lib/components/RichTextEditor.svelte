<script lang="ts">
  import { Editor, type JSONContent } from '@tiptap/core';
  import Image from '@tiptap/extension-image';
  import StarterKit from '@tiptap/starter-kit';
  import { onMount, untrack } from 'svelte';

  let { content }: { content: JSONContent | null } = $props();

  const emptyDocument: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };
  let editorElement: HTMLDivElement;
  let editor = $state<Editor | null>(null);
  let pasteError = $state('');
  let descriptionJson = $state(JSON.stringify(untrack(() => content ?? emptyDocument)));

  function readImageAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Could not read the pasted image.'));
      };
      reader.onerror = () => reject(reader.error ?? new Error('Could not read the pasted image.'));
      reader.readAsDataURL(file);
    });
  }

  async function insertPastedImages(files: File[]) {
    try {
      const sources = await Promise.all(files.map(readImageAsDataUrl));
      editor
        ?.chain()
        .focus()
        .insertContent(sources.map((src) => ({ type: 'image', attrs: { src } })))
        .run();
    } catch {
      pasteError = 'Could not paste the image. Try copying it again.';
    }
  }

  onMount(() => {
    editor = new Editor({
      element: editorElement,
      content: content ?? emptyDocument,
      extensions: [StarterKit, Image.configure({ inline: true, allowBase64: true })],
      editorProps: {
        attributes: { 'aria-label': 'Task description' },
        handlePaste: (_view, event) => {
          const imageFiles = Array.from(event.clipboardData?.items ?? [])
            .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
            .map((item) => item.getAsFile())
            .filter((file): file is File => file !== null);
          if (imageFiles.length === 0) return false;
          pasteError = '';
          void insertPastedImages(imageFiles);
          return true;
        }
      },
      onUpdate: ({ editor: currentEditor }) => {
        descriptionJson = JSON.stringify(currentEditor.getJSON());
      }
    });

    return () => editor?.destroy();
  });
</script>

<div class="field">
  <span class="label">Task description</span>
  {#if editor}
    <div class="buttons are-small mb-2" aria-label="Text formatting">
      <button
        class="button"
        type="button"
        onclick={() => editor?.chain().focus().toggleBold().run()}
      >
        Bold
      </button>
      <button
        class="button"
        type="button"
        onclick={() => editor?.chain().focus().toggleItalic().run()}
      >
        Italic
      </button>
      <button
        class="button"
        type="button"
        onclick={() => editor?.chain().focus().toggleBulletList().run()}
      >
        Bulleted list
      </button>
      <button
        class="button"
        type="button"
        onclick={() => editor?.chain().focus().toggleOrderedList().run()}
      >
        Numbered list
      </button>
    </div>
  {/if}
  <div class="rich-text-editor" bind:this={editorElement}></div>
  <input type="hidden" name="description" bind:value={descriptionJson} />
  <p class="help">Paste images into the editor to embed them in the task description.</p>
  {#if pasteError}
    <p class="help is-danger" role="alert">{pasteError}</p>
  {/if}
</div>

<style>
  .rich-text-editor {
    min-height: 12rem;
    padding: 0.75rem;
    border: 1px solid var(--bulma-border, #dbdbdb);
    border-radius: var(--bulma-radius, 4px);
  }

  .rich-text-editor :global(.tiptap) {
    min-height: 10rem;
    outline: none;
  }

  .rich-text-editor :global(.tiptap img) {
    max-width: 100%;
  }
</style>
