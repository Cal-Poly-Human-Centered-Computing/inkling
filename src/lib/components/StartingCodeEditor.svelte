<script lang="ts">
  import type * as Monaco from 'monaco-editor';
  import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
  import { onDestroy, onMount, untrack } from 'svelte';

  let { value }: { value: string } = $props();
  let editorContainer: HTMLDivElement;
  let monaco: typeof Monaco | null = null;
  let editorView: Monaco.editor.IStandaloneCodeEditor | null = null;
  let editorModel: Monaco.editor.ITextModel | null = null;
  let code = $state(untrack(() => value));
  let destroyed = false;

  onMount(async () => {
    self.MonacoEnvironment = {
      getWorker() {
        return new EditorWorker();
      }
    };

    monaco = await import('monaco-editor');
    if (destroyed) return;
    editorView = monaco.editor.create(editorContainer, {
      value: code,
      language: 'json',
      ariaLabel: 'Starting code',
      autoIndent: 'full',
      automaticLayout: true,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      tabSize: 2,
      insertSpaces: true,
      formatOnPaste: true,
      formatOnType: true
    });
    editorModel = editorView.getModel();
    editorView.onDidChangeModelContent(() => {
      if (editorModel) code = editorModel.getValue();
    });
  });

  onDestroy(() => {
    destroyed = true;
    editorView?.dispose();
    editorModel?.dispose();
  });
</script>

<div class="starting-code-editor" bind:this={editorContainer}></div>
<input type="hidden" name="starting_code" bind:value={code} />

<style>
  .starting-code-editor {
    height: 18rem;
    overflow: hidden;
    border: 1px solid var(--bulma-border, #dbdbdb);
    border-radius: var(--bulma-radius, 4px);
  }
</style>
