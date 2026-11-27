<script lang="ts">
  import { supabase } from '$lib/supabase/client';
  import { page } from '$app/state';
  import { onMount } from 'svelte';

  let email = '';
  let submittedEmail = '';
  let loading = false;
  let errorMessage = page.url.searchParams.get('error') ?? '';
  let sent = false;
  const redirectTarget = page.url.searchParams.get('redirect')?.startsWith('/')
    ? page.url.searchParams.get('redirect')
    : '/';
  const redirectUrl = new URL(redirectTarget ?? '/', page.url.origin);
  // STUDY HOOK
  const studyMode =
    page.url.searchParams.has('study') ||
    page.url.searchParams.has('code') ||
    redirectUrl.searchParams.has('study') ||
    redirectUrl.searchParams.has('code');
  const studyId = page.url.searchParams.get('study') ?? redirectUrl.searchParams.get('study');
  const studyCode =
    page.url.searchParams.get('code') ?? redirectUrl.searchParams.get('code') ?? null;

  onMount(() => {
    if (page.data.user) {
      // STUDY HOOK
      if (studyMode) {
        const target = new URL('/study/start', window.location.origin);
        if (studyId !== null) target.searchParams.set('study', studyId);
        if (studyCode !== null) target.searchParams.set('code', studyCode);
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
          ? `${window.location.origin}/auth/study-callback?next=%2Fstudy%2Fstart${studyId !== null ? `&study=${encodeURIComponent(studyId)}` : ''}${studyCode !== null ? `&study_code=${encodeURIComponent(studyCode)}` : ''}`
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
  <title>Sign in - Sketch to Vis</title>
</svelte:head>

<main class="hero is-fullheight">
  <div class="hero-body">
    <div class="container" style="max-width: 28rem;">
      <div class="box">
        <h1 class="title">Sign in to Sketch to Vis</h1>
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
        {/if}
      </div>
    </div>
  </div>
</main>
