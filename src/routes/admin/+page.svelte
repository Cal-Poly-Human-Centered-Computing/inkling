<script lang="ts">
  import { resolve } from '$app/paths';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
</script>

<svelte:head>
  <title>Admin - Studies</title>
</svelte:head>

<main class="section">
  <div class="container">
    <h1 class="title">Study administration</h1>
    <p class="subtitle">Create and edit studies and browse their tasks.</p>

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
              <textarea class="textarea" id="new-description" name="description"></textarea>
            </div>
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
      {#if data.studies.length === 0}
        <p>No studies yet.</p>
      {:else}
        {#each data.studies as study (study.id)}
          <article class="box" id={`study-${study.id}`}>
            <h3 class="title is-5">{study.name}</h3>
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
                  <textarea class="textarea" id={`description-${study.id}`} name="description"
                    >{study.description ?? ''}</textarea
                  >
                </div>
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
              {#if study.tasks.length === 0}
                <p>No tasks yet.</p>
              {:else}
                <table class="table is-fullwidth is-hoverable task-table">
                  <tbody>
                    {#each study.tasks as task (task.id)}
                      <tr>
                        <td class="task-position">{task.position}</td>
                        <td>
                          <a
                            class="task-row"
                            href={resolve('/admin/studies/[studyId]/tasks/[taskId]', {
                              studyId: study.id,
                              taskId: task.id
                            })}
                          >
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

  .task-table .task-position {
    width: 3.5rem;
    padding: 0.75rem;
    color: var(--bulma-text-weak, #7a7a7a);
    text-align: center;
    font-variant-numeric: tabular-nums;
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
</style>
