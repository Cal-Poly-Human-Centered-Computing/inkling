<script lang="ts">
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
</script>

<svelte:head>
  <title>Admin - Studies</title>
</svelte:head>

<main class="section">
  <div class="container">
    <h1 class="title">Study administration</h1>
    <p class="subtitle">Create and edit studies. Task management will be added later.</p>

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
          </article>
        {/each}
      {/if}
    </section>
  </div>
</main>
