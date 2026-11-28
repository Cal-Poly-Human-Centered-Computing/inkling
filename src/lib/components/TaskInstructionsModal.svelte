<script lang="ts">
  import { Editor, type JSONContent } from '@tiptap/core';
  import Image from '@tiptap/extension-image';
  import StarterKit from '@tiptap/starter-kit';
  import { createEventDispatcher } from 'svelte';
  import { onMount } from 'svelte';
  import type { StudyTask } from '$lib/study/config';

  export let taskCount: number;
  export let currentTask: StudyTask;

  let editorElement: HTMLDivElement;

  const dispatch = createEventDispatcher();
  const emptyDocument: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };

  function close() {
    dispatch('close');
  }

  onMount(() => {
    const editor = new Editor({
      element: editorElement,
      content: currentTask.description ?? emptyDocument,
      editable: false,
      extensions: [StarterKit, Image.configure({ inline: true, allowBase64: true })]
    });

    return () => editor.destroy();
  });
</script>

<div class="modal is-active" role="dialog" aria-modal="true" aria-label="Current task instructions">
  <div
    class="modal-background"
    role="button"
    tabindex="0"
    aria-label="Close task instructions"
    on:click={close}
    on:keydown={(event) => {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape') close();
    }}
  ></div>
  <div class="modal-card">
    <header class="modal-card-head">
      <p class="modal-card-title">
        Task {currentTask.position} of {taskCount}: {currentTask.title}
      </p>
      <button class="delete" aria-label="Close" on:click={close}></button>
    </header>
    <section class="modal-card-body">
      <div class="task-instructions" bind:this={editorElement}></div>
    </section>
    <footer class="modal-card-foot">
      <button class="button" on:click={close}>Close</button>
    </footer>
  </div>
</div>

<style>
  .task-instructions :global(.tiptap ul),
  .task-instructions :global(.tiptap ol) {
    padding-left: 1.5rem;
  }

  .task-instructions :global(.tiptap ul) {
    list-style-type: disc;
  }

  .task-instructions :global(.tiptap ol) {
    list-style-type: decimal;
  }

  .task-instructions :global(.tiptap img) {
    max-width: 100%;
    height: auto;
  }
</style>
