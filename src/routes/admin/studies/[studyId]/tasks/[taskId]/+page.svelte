<script lang="ts">
  import { resolve } from '$app/paths';
  import type { PageProps } from './$types';
  import RichTextEditor from '$lib/components/RichTextEditor.svelte';
  import StartingCodeEditor from '$lib/components/StartingCodeEditor.svelte';

  let { data, form }: PageProps = $props();
  let datasetSource = $derived<'url' | 'file'>(data.task.dataset_text !== null ? 'file' : 'url');
  let selectedDatasetFileName = $state('');
  let datasetFileInput = $state<HTMLInputElement | null>(null);

  function onDatasetFileChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    selectedDatasetFileName = input.files?.[0]?.name ?? '';
  }

  function removeDataset(event: Event) {
    if (selectedDatasetFileName) {
      event.preventDefault();
      if (datasetFileInput) datasetFileInput.value = '';
      selectedDatasetFileName = '';
      return;
    }

    if (!window.confirm('Delete the uploaded dataset file?')) event.preventDefault();
  }

  function confirmDeleteTask(event: Event) {
    if (!window.confirm('Delete this task? This cannot be undone.')) event.preventDefault();
  }
</script>

<svelte:head>
  <title>Admin - Edit task</title>
</svelte:head>

<main class="section">
  <div class="container">
    <p class="mb-4"><a href={resolve('/admin')}>← Back to studies</a></p>
    <h1 class="title">Edit task</h1>
    {#if form?.message}
      <div class="notification is-danger" role="alert">{form.message}</div>
    {/if}

    {#key data.task.id}
      <p class="help mb-4">
        Study ID: <code>{data.task.study_id}</code>
        · Task ID: <code>{data.task.id}</code>
      </p>
      <form method="POST" action="?/save" enctype="multipart/form-data">
        <div class="field">
          <label class="label" for="title">Task title</label>
          <div class="control">
            <input class="input" id="title" name="title" value={data.task.title} />
          </div>
        </div>

        <div class="field">
          <span class="label">Task description</span>
          <RichTextEditor content={data.task.description} />
        </div>

        <div class="field">
          <span class="label">Starting code</span>
          <StartingCodeEditor value={data.task.starting_code ?? ''} />
        </div>

        <div class="field">
          <label class="checkbox">
            <input type="checkbox" name="restricted" checked={data.task.restricted} />
            Modalities restricted
          </label>
        </div>

        <div class="field">
          <label class="label" for="dataset-source">Dataset source</label>
          <div class="control">
            <div class="select">
              <select id="dataset-source" name="dataset_source" bind:value={datasetSource}>
                <option value="url">URL</option>
                <option value="file">File upload</option>
              </select>
            </div>
          </div>
        </div>

        {#if datasetSource === 'url'}
          <div class="field">
            <label class="label" for="dataset-url">Dataset URL</label>
            <div class="control">
              <input
                class="input"
                id="dataset-url"
                name="dataset_url"
                type="url"
                value={data.task.dataset_url ?? ''}
              />
            </div>
          </div>
        {:else}
          <div class="field">
            <label class="label" for="dataset-file">Dataset file (CSV or JSON)</label>
            <div class="control">
              <input
                class="input"
                id="dataset-file"
                name="dataset_file"
                type="file"
                accept=".csv,.json,text/csv,application/json"
                bind:this={datasetFileInput}
                onchange={onDatasetFileChange}
              />
            </div>
            <p class="help">
              {#if selectedDatasetFileName}
                Selected: {selectedDatasetFileName}
              {:else if data.task.dataset_text}
                Current file: {data.task.dataset_name ?? 'Dataset'}
              {/if}
            </p>
            {#if selectedDatasetFileName || data.task.dataset_text !== null}
              <button
                class="button is-danger is-light mt-2"
                type="submit"
                formaction="?/deleteDataset"
                formnovalidate
                onclick={removeDataset}
              >
                Remove file
              </button>
            {/if}
          </div>
        {/if}

        <p class="help mb-4">
          Created:
          <time datetime={data.task.created_at}>{data.task.created_at}</time>
          · Updated:
          <time datetime={data.task.updated_at}>{data.task.updated_at}</time>
        </p>
        <div class="buttons">
          <button class="button is-primary" type="submit">Save task</button>
          <button
            class="button is-danger is-light"
            type="submit"
            formaction="?/deleteTask"
            formnovalidate
            onclick={confirmDeleteTask}>Delete task</button
          >
        </div>
      </form>
    {/key}
  </div>
</main>
