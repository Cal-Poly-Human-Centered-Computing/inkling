<script lang="ts">
  import { supabase } from '$lib/supabase/client';
  import { page } from '$app/state';
  import { onMount } from 'svelte';

  let email = '';
  let submittedEmail = '';
  let loading = false;
  let errorMessage = page.url.searchParams.get('error') ?? '';
  /** Supabase's reason for a failed link (e.g. `otp_expired`), read from the URL hash. */
  let errorDetail = '';
  let sent = false;
  const redirectTarget = page.url.searchParams.get('redirect')?.startsWith('/')
    ? page.url.searchParams.get('redirect')
    : '/';
  const redirectUrl = new URL(redirectTarget ?? '/', page.url.origin);
  // STUDY HOOK
  const studyMode = page.url.searchParams.has('study') || redirectUrl.searchParams.has('study');
  const studyId = page.url.searchParams.get('study') ?? redirectUrl.searchParams.get('study');

  onMount(() => {
    // Supabase puts its error in the hash.
    const hashParams = new URLSearchParams(window.location.hash.slice(1));
    const errorCode = hashParams.get('error_code');
    if (errorMessage && errorCode) {
      const description = hashParams.get('error_description');
      errorDetail = description ? `${errorCode}: ${description}` : errorCode;
      console.error('Sign-in link failed:', errorDetail);
    }

    if (page.data.user) {
      // STUDY HOOK
      if (studyMode) {
        const target = new URL('/study/start', window.location.origin);
        if (studyId !== null) target.searchParams.set('study', studyId);
        window.location.replace(`${target.pathname}${target.search}`);
      } else {
        window.location.replace('/');
      }
    }
  });

  async function requestMagicLink() {
    errorMessage = '';
    loading = true;

    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        // STUDY HOOK
        emailRedirectTo: studyMode
          ? `${window.location.origin}/auth/study-callback?next=%2Fstudy%2Fstart${studyId !== null ? `&study=${encodeURIComponent(studyId)}` : ''}`
          : `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirectTarget ?? '/')}`
      }
    });

    loading = false;
    if (error) {
      errorMessage = error.message;
      return;
    }

    submittedEmail = email.trim();
    sent = true;
  }
</script>

<svelte:head>
  <title>Sign in - Inkling</title>
</svelte:head>

<main class="hero is-fullheight">
  <div class="hero-body">
    <div class="container" style="max-width: 28rem;">
      <div class="box">
        <h1 class="title">Sign in to Inkling</h1>
        {#if sent}
          <p class="mb-4">
            We sent a link to <strong>{submittedEmail}</strong>. Check your inbox to continue.
          </p>
          {#if studyMode}
            <p class="mb-4">Open the link in the email in this same browser.</p>
          {/if}
          <button
            class="button is-light is-fullwidth"
            type="button"
            onclick={requestMagicLink}
            disabled={loading}
          >
            {loading ? 'Sending...' : 'Resend link'}
          </button>
        {:else}
          <p class="mb-4">Enter your email and we&apos;ll send you a password-free sign-in link.</p>
          <form
            onsubmit={(event) => {
              event.preventDefault();
              requestMagicLink();
            }}
          >
            <div class="field">
              <label class="label" for="email">Email</label>
              <div class="control">
                <input
                  class="input"
                  id="email"
                  type="email"
                  bind:value={email}
                  required
                  autocomplete="email"
                />
              </div>
            </div>
            <button class="button is-primary is-fullwidth" type="submit" disabled={loading}>
              {loading ? 'Sending...' : 'Email me a magic link'}
            </button>
          </form>
        {/if}
        {#if errorMessage}
          <p class="help is-danger mt-4">{errorMessage}</p>
          {#if errorDetail}
            <p class="help has-text-grey">({errorDetail})</p>
          {/if}
        {/if}
      </div>
    </div>
  </div>
</main>
