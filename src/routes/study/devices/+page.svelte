<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { Editor } from '@tiptap/core';
  import Image from '@tiptap/extension-image';
  import StarterKit from '@tiptap/starter-kit';
  import { untrack } from 'svelte';
  import type { PageProps } from './$types';
  import { DEVICE_OPTIONS, type DeviceOptionId } from '$lib/study/devices';

  let { data }: PageProps = $props();

  let stage = $state(
    untrack(() => (data.needsConsent ? ('consent' as const) : ('devices' as const)))
  );
  let consentAccepted = $state(false);
  let selected = $state<DeviceOptionId[]>([]);
  let errorMessage = $state('');
  let saving = $state(false);
  let consentElement = $state<HTMLDivElement | undefined>();

  const consentDescription = $derived(data.consentDescription);

  $effect(() => {
    const studyId = data.studyId;
    const needsConsent = data.needsConsent;
    if (studyId !== previousStudyId) {
      previousStudyId = studyId;
      stage = needsConsent ? 'consent' : 'devices';
      consentAccepted = false;
      selected = [];
      errorMessage = '';
    }
  });

  let previousStudyId = untrack(() => data.studyId);

  $effect(() => {
    const description = consentDescription;
    const needsConsent = data.needsConsent;
    const element = consentElement;
    if (!description || !needsConsent || !element) return;
    const editor = new Editor({
      element,
      content: description,
      editable: false,
      extensions: [StarterKit, Image.configure({ inline: true, allowBase64: true })],
      editorProps: { attributes: { 'aria-label': 'Consent form' } }
    });
    return () => editor.destroy();
  });

  async function continueFromConsent(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;

    errorMessage = '';
    saving = true;
    try {
      const response = await fetch(`/api/study/consent?study=${encodeURIComponent(data.studyId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accepted: consentAccepted })
      });
      const result = await response.json();

      if (!response.ok) {
        errorMessage = result.error ?? 'Unable to save your consent response. Please try again.';
        return;
      }

      errorMessage = '';
      stage = 'devices';
    } catch (err) {
      console.error('[study] consent response request failed:', err);
      errorMessage = 'Your consent response could not be saved. Please try again.';
    } finally {
      saving = false;
    }
  }

  async function submitDevices(event: SubmitEvent) {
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
        {#if stage === 'consent' && consentDescription}
          <h1 class="title">Consent form</h1>
          <div class="consent-scroll" aria-label="Consent form text">
            <div class="consent-content" bind:this={consentElement}></div>
          </div>
          <form onsubmit={continueFromConsent}>
            <div class="field mt-4">
              <label class="checkbox">
                <input type="checkbox" bind:checked={consentAccepted} disabled={saving} />
                I agree
              </label>
            </div>
            <button class="button is-primary is-fullwidth mt-4" type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Next'}
            </button>
          </form>
        {:else}
          <h1 class="title">Which of the following devices are you using?</h1>
          <p class="mb-4">Select all that apply:</p>
          <form onsubmit={submitDevices}>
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
        {/if}
        {#if errorMessage}
          <p class="help is-danger mt-4" role="alert">{errorMessage}</p>
        {/if}
      </div>
    </div>
  </div>
</main>

<style>
  .consent-scroll {
    max-height: 45vh;
    overflow-y: auto;
    padding: 1rem;
    border: 1px solid var(--bulma-border, #dbdbdb);
    border-radius: var(--bulma-radius, 4px);
  }

  .consent-content :global(ul),
  .consent-content :global(ol) {
    padding-left: 1.5rem;
  }

  .consent-content :global(ul) {
    list-style-type: disc;
  }

  .consent-content :global(ol) {
    list-style-type: decimal;
  }

  .consent-content :global(img) {
    max-width: 100%;
    height: auto;
  }
</style>
