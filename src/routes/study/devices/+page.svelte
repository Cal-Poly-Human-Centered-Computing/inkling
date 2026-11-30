<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import type { PageProps } from './$types';
  import { DEVICE_OPTIONS, type DeviceOptionId } from '$lib/study/devices';

  let { data }: PageProps = $props();

  let selected = $state<DeviceOptionId[]>([]);
  let errorMessage = $state('');
  let saving = $state(false);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;

    errorMessage = '';

    saving = true;
    try {
      const response = await fetch(`/api/study/devices?study=${encodeURIComponent(data.studyId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selected })
      });
      const result = await response.json();

      if (!response.ok) {
        errorMessage = result.error ?? 'Unable to save your selection. Please try again.';
        return;
      }

      await goto(resolve(`/study?study=${encodeURIComponent(data.studyId)}`));
    } catch (err) {
      console.error('[study] device selection request failed:', err);
      errorMessage = 'Your selection could not be saved. Please try again.';
    } finally {
      saving = false;
    }
  }
</script>

<main class="hero is-fullheight">
  <div class="hero-body">
    <div class="container" style="max-width: 34rem;">
      <div class="box">
        <h1 class="title">Which of the following devices are you using?</h1>
        <p class="mb-4">Select all that apply:</p>
        <form onsubmit={submit}>
          <fieldset disabled={saving}>
            <legend class="is-sr-only">Devices in use</legend>
            {#each DEVICE_OPTIONS as option (option.id)}
              <div class="field">
                <label class="checkbox">
                  <input type="checkbox" value={option.id} bind:group={selected} />
                  {option.label}
                </label>
              </div>
            {/each}
          </fieldset>

          <button class="button is-primary is-fullwidth mt-4" type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Continue'}
          </button>
        </form>
        {#if errorMessage}
          <p class="help is-danger mt-4" role="alert">{errorMessage}</p>
        {/if}
      </div>
    </div>
  </div>
</main>
