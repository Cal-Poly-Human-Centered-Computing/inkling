<script lang="ts">
  import { goto } from '$app/navigation';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();

  let accessCode = $state('');
  let errorMessage = $state('');
  let loading = $state(false);
  const signInHref = $derived(
    `/auth?redirect=${encodeURIComponent(`/study/start?study=${encodeURIComponent(data.studyId)}`)}`
  );

  async function submitAccessCode(event: SubmitEvent) {
    event.preventDefault();
    if (loading) return;

    errorMessage = '';
    loading = true;
    try {
      const response = await fetch('/api/study/access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ study: data.studyId, code: accessCode.trim() })
      });
      const result = await response.json();

      if (!response.ok) {
        errorMessage = result.error ?? 'Unable to continue. Please try again.';
        return;
      }

      await goto(result.redirectTo);
    } catch (err) {
      console.error('[study] access-code request failed:', err);
      errorMessage = 'Study access is temporarily unavailable. Please try again.';
    } finally {
      loading = false;
    }
  }
</script>

<svelte:head>
  <title>Enter Access Code</title>
</svelte:head>

<main class="hero is-fullheight">
  <div class="hero-body">
    <div class="container" style="max-width: 28rem;">
      <div class="box">
        <h1 class="title">Enter your study access code</h1>
        <p class="mb-4">Enter the access code provided by the study team to continue.</p>
        <form onsubmit={submitAccessCode}>
          <div class="field">
            <label class="label" for="access-code">Access code</label>
            <div class="control">
              <input
                class="input"
                id="access-code"
                type="text"
                bind:value={accessCode}
                required
                autocomplete="one-time-code"
                aria-describedby={errorMessage ? 'access-code-error' : undefined}
                disabled={loading}
              />
            </div>
          </div>
          <button class="button is-primary is-fullwidth" type="submit" disabled={loading}>
            {loading
              ? 'Checking...'
              : data.userSignedIn
                ? 'Continue to study'
                : 'Continue to sign in'}
          </button>
        </form>
        {#if errorMessage}
          <p class="help is-danger mt-4" id="access-code-error" role="alert">{errorMessage}</p>
        {/if}
        {#if !data.userSignedIn}
          <p class="mt-4">
            Already participating?
            <a href={signInHref}>Sign in with email</a>
          </p>
        {/if}
      </div>
    </div>
  </div>
</main>
