<script lang="ts">
  import { enhance } from '$app/forms';
  import { browser } from '$app/environment';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import Fa from 'svelte-fa';
  import { faCheck } from '@fortawesome/free-solid-svg-icons/faCheck';
  import { faCopy } from '@fortawesome/free-solid-svg-icons/faCopy';
  import RichTextEditor from '$lib/components/RichTextEditor.svelte';
  import { tick } from 'svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  type Task = (typeof data.studies)[number]['tasks'][number];
  let taskOrders = $state<Record<string, Task[]>>({});
  let draggedTaskId = $state('');
  let copiedStudyId = $state('');
  let copyError = $state('');

  function studyLink(studyId: string) {
    const pageOrigin = page.url?.origin;
    const origin =
      pageOrigin && pageOrigin !== 'null'
        ? pageOrigin
        : browser
          ? window.location.origin
          : undefined;
    const path = resolve('/study/start');
    if (!origin) {
      return `${path}?${new URLSearchParams({ study: studyId }).toString()}`;
    }

    const link = new URL(path, origin);
    link.searchParams.set('study', studyId);
    return link.toString();
  }

  async function copyStudyLink(studyId: string) {
    copyError = '';
    try {
      await navigator.clipboard.writeText(studyLink(studyId));
      copiedStudyId = studyId;
      window.setTimeout(() => {
        if (copiedStudyId === studyId) copiedStudyId = '';
      }, 2000);
    } catch (error) {
      console.error('Failed to copy study link:', error);
      copiedStudyId = '';
      copyError = 'Could not copy the study link. Check clipboard permissions and try again.';
    }
  }

  async function dropTask(event: DragEvent, studyId: string) {
    event.preventDefault();
    const targetRow = event.currentTarget;
    if (!(targetRow instanceof HTMLTableRowElement)) return;

    const sourceId = event.dataTransfer?.getData('text/plain') || draggedTaskId;
    const targetId = targetRow.dataset.taskId;
    if (!sourceId || !targetId || sourceId === targetId) return;

    const study = data.studies.find((candidate) => candidate.id === studyId);
    if (!study) return;
    const tasks = [...(taskOrders[studyId] ?? study.tasks)];
    const sourceIndex = tasks.findIndex((task) => task.id === sourceId);
    const targetIndex = tasks.findIndex((task) => task.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;

    const [movedTask] = tasks.splice(sourceIndex, 1);
    tasks.splice(targetIndex, 0, movedTask);
    taskOrders[studyId] = tasks;
    draggedTaskId = '';

    await tick();
    targetRow.closest('form')?.requestSubmit();
  }
</script>

<svelte:head>
  <title>Admin - Studies</title>
</svelte:head>

<main class="section">
  <div class="container">
    <h1 class="title">Study administration</h1>
    <p class="subtitle">Create and edit studies and their tasks.</p>

    <section class="box mb-5">
      <details>
        <summary class="title is-4 mb-0">Create a study</summary>
        {#if form?.action === 'create'}
          <p class="help is-danger mb-3">{form.message}</p>
        {/if}
        <form method="POST" action="?/create">
          <div class="field">
            <label class="label" for="new-name">Name</label>
            <div class="control">
              <input class="input" id="new-name" name="name" required />
            </div>
          </div>
          <div class="field">
            <label class="label" for="new-description">Description</label>
            <div class="control">
              <textarea class="textarea" id="new-description" name="study_description"></textarea>
            </div>
          </div>
          <div class="field">
            <span class="label">Consent form</span>
            <RichTextEditor content={null} />
          </div>
          <div class="field">
            <label class="checkbox">
              <input type="checkbox" name="enrollment_open" />
              Enrollment open
            </label>
          </div>
          <div class="field">
            <label class="label" for="new-access-code">Access code (optional, 8 characters)</label>
            <div class="control">
              <input
                class="input"
                id="new-access-code"
                name="access_code"
                maxlength="8"
                pattern="[A-Za-z0-9_-]{8}"
              />
            </div>
          </div>
          <button class="button is-primary" type="submit">Create study</button>
        </form>
      </details>
    </section>

    <section aria-labelledby="studies-heading">
      <h2 class="title is-4" id="studies-heading">Studies</h2>
      {#if form?.action === 'reorderTasks'}
        <p class="help is-danger mb-3">{form.message}</p>
      {/if}
      {#if data.studies.length === 0}
        <p>No studies yet.</p>
      {:else}
        {#each data.studies as study (study.id)}
          <article class="box" id={`study-${study.id}`}>
            <div class="is-flex is-align-items-center is-justify-content-space-between mb-4">
              <h3 class="title is-5 mb-0">{study.name}</h3>
              <div class="field has-addons mb-0 study-link-control">
                <div class="control">
                  <input
                    class="input is-small"
                    type="text"
                    value={studyLink(study.id)}
                    title={studyLink(study.id)}
                    aria-label="Study link for {study.name}"
                    readonly
                  />
                </div>
                <div class="control">
                  <button
                    class="button is-small"
                    class:is-success={copiedStudyId === study.id}
                    type="button"
                    aria-label={copiedStudyId === study.id
                      ? 'Study link copied'
                      : `Copy link to ${study.name}`}
                    title={copiedStudyId === study.id ? 'Copied' : 'Copy link'}
                    onclick={() => copyStudyLink(study.id)}
                  >
                    <span class="icon is-small">
                      {#if copiedStudyId === study.id}
                        <Fa icon={faCheck} aria-hidden="true" />
                      {:else}
                        <Fa icon={faCopy} aria-hidden="true" />
                      {/if}
                    </span>
                  </button>
                </div>
              </div>
            </div>
            {#if copyError}
              <p class="help is-danger mb-3" role="alert">{copyError}</p>
            {/if}
            {#if form?.action === 'update' && form.studyId === study.id}
              <p class="help is-danger mb-3">{form.message}</p>
            {/if}
            <form method="POST" action="?/update">
              <input type="hidden" name="id" value={study.id} />
              <div class="field">
                <label class="label" for={`name-${study.id}`}>Name</label>
                <div class="control">
                  <input
                    class="input"
                    id={`name-${study.id}`}
                    name="name"
                    value={study.name}
                    required
                  />
                </div>
              </div>
              <div class="field">
                <label class="label" for={`description-${study.id}`}>Description</label>
                <div class="control">
                  <textarea class="textarea" id={`description-${study.id}`} name="study_description"
                    >{study.description ?? ''}</textarea
                  >
                </div>
              </div>
              <div class="field">
                <span class="label">Consent form</span>
                <RichTextEditor content={study.consent_description} />
              </div>
              <div class="field">
                <label class="checkbox">
                  <input type="checkbox" name="enrollment_open" checked={study.enrollment_open} />
                  Enrollment open
                </label>
              </div>
              <div class="field">
                <label class="label" for={`access-code-${study.id}`}
                  >Access code (optional, 8 characters)</label
                >
                <div class="control">
                  <input
                    class="input"
                    id={`access-code-${study.id}`}
                    name="access_code"
                    value={study.access_code ?? ''}
                    maxlength="8"
                    pattern="[A-Za-z0-9_-]{8}"
                  />
                </div>
              </div>
              <p class="help mb-3">
                Last updated: <time datetime={study.updated_at}>{study.updated_at}</time>
              </p>
              <button class="button is-link" type="submit">Save changes</button>
            </form>

            <section class="mt-5" aria-labelledby={`tasks-heading-${study.id}`}>
              <h4 class="title is-6" id={`tasks-heading-${study.id}`}>Tasks</h4>
              {#if form?.action === 'reorderTasks' && form.studyId === study.id && form.message}
                <p class="notification is-danger is-light" role="alert">{form.message}</p>
              {/if}
              {#if study.tasks.length === 0}
                <p>No tasks yet.</p>
              {:else}
                <p class="help mb-2">Drag a row to change task order. Changes save immediately.</p>
                <form
                  method="POST"
                  action="?/reorderTasks"
                  use:enhance={({ formData }) => {
                    const studyId = String(formData.get('study_id') ?? '');
                    return async ({ result, update }) => {
                      if (result.type !== 'success') {
                        const study = data.studies.find((candidate) => candidate.id === studyId);
                        if (study) taskOrders[studyId] = study.tasks;
                      }
                      await update({ reset: false, invalidateAll: false });
                    };
                  }}
                >
                  <input type="hidden" name="study_id" value={study.id} />
                  {#each taskOrders[study.id] ?? study.tasks as task (task.id)}
                    <input type="hidden" name="task_ids" value={task.id} />
                  {/each}
                  <table class="table is-fullwidth is-hoverable task-table">
                    <tbody>
                      {#each taskOrders[study.id] ?? study.tasks as task (task.id)}
                        <tr
                          class:dragging={draggedTaskId === task.id}
                          data-task-id={task.id}
                          draggable="true"
                          ondragstart={(event) => {
                            draggedTaskId = task.id;
                            event.dataTransfer?.setData('text/plain', task.id);
                            if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
                          }}
                          ondragend={() => (draggedTaskId = '')}
                          ondragover={(event) => event.preventDefault()}
                          ondrop={(event) => dropTask(event, study.id)}
                        >
                          <td class="task-position">{task.position}</td>
                          <td>
                            <a
                              class="task-row"
                              href={resolve('/admin/studies/[studyId]/tasks/[taskId]', {
                                studyId: study.id,
                                taskId: task.id
                              })}
                            >
                              <span class="task-drag-handle" aria-hidden="true">⠿</span>
                              <span>{task.title || 'Untitled task'}</span>
                              {#if task.restricted}
                                <span class="tag is-warning is-light">Modalities Restricted</span>
                              {/if}
                              <span class="task-row-arrow" aria-hidden="true">→</span>
                            </a>
                          </td>
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                </form>
              {/if}
              <form class="mt-3" method="POST" action="?/createTask">
                <input type="hidden" name="study_id" value={study.id} />
                <button class="button is-small is-primary" type="submit">Create task</button>
              </form>
            </section>
          </article>
        {/each}
      {/if}
    </section>
  </div>
</main>

<style>
  .task-table td {
    padding: 0;
  }

  .study-link-control {
    width: min(55vw, 30rem);
  }

  .study-link-control .control:first-child {
    flex: 1;
    min-width: 0;
  }

  .study-link-control .input {
    width: 100%;
    text-overflow: clip;
  }

  .task-table .task-position {
    width: 3.5rem;
    padding: 0.75rem;
    color: var(--bulma-text-weak, #7a7a7a);
    text-align: center;
    font-variant-numeric: tabular-nums;
  }

  .task-table tr {
    cursor: grab;
  }

  .task-table tr.dragging {
    opacity: 0.45;
  }

  .task-row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-height: 3rem;
    padding: 0.75rem 1rem;
    color: inherit;
    text-decoration: none;
  }

  .task-row:hover {
    background: var(--bulma-table-row-hover-background-color, #f5f5f5);
    color: var(--bulma-link-text, #485fc7);
  }

  .task-row:focus-visible {
    outline: 2px solid var(--bulma-link-text, #485fc7);
    outline-offset: -2px;
  }

  .task-row-arrow {
    margin-left: auto;
    color: var(--bulma-link-text, #485fc7);
  }

  .task-drag-handle {
    color: var(--bulma-text-weak, #7a7a7a);
    cursor: grab;
    font-size: 1.25rem;
    line-height: 1;
  }
</style>
