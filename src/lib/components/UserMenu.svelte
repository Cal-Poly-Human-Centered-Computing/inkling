<script lang="ts">
  import Fa from 'svelte-fa';
  import { faUser } from '@fortawesome/free-solid-svg-icons/faUser';
  import { faCaretDown } from '@fortawesome/free-solid-svg-icons/faCaretDown';
  import { faRightFromBracket } from '@fortawesome/free-solid-svg-icons/faRightFromBracket';
  import { invalidateAll } from '$app/navigation';

  /** Email of the signed-in user, shown in the menu. */
  export let email: string;
  /** Hides the sign-out button, e.g. during a study session. */
  export let canSignOut: boolean = true;

  let open = false;
  let signingOut = false;
  let root: HTMLElement;

  /**
   * Signs out in place, without navigating. Side effect: reloads page data,
   * so the signed-in user (and this menu) disappears.
   */
  async function signOut() {
    signingOut = true;
    // Loaded here rather than at the top: the client reads SvelteKit's env when imported, which breaks
    // anything that imports this component outside the running app (e.g. the page and canvas tests)
    const { supabase } = await import('$lib/supabase/client');
    const { error } = await supabase.auth.signOut();
    signingOut = false;
    if (error) {
      console.error('Sign-out failed:', error);
      return;
    }
    open = false;
    await invalidateAll();
  }

  /** Closes the menu when clicking anywhere outside it. */
  function closeOnOutsideClick(event: MouseEvent) {
    if (open && !root.contains(event.target as Node)) open = false;
  }
</script>

<svelte:window
  onclick={closeOnOutsideClick}
  onkeydown={(event) => {
    if (event.key === 'Escape') open = false;
  }}
/>

<div class="dropdown is-right" class:is-active={open} bind:this={root}>
  <div class="dropdown-trigger">
    <button
      class="button toolbar-button"
      aria-label="Account"
      aria-haspopup="true"
      aria-expanded={open}
      onclick={() => (open = !open)}
    >
      <span class="icon toolbar-icon"><Fa icon={faUser} /></span>
      <span class="icon is-small"><Fa icon={faCaretDown} /></span>
    </button>
  </div>
  <div class="dropdown-menu" role="menu">
    <div class="dropdown-content">
      <div class="dropdown-item">
        <p class="is-size-7 has-text-grey">Signed in as</p>
        <p>{email}</p>
      </div>
      {#if canSignOut}
        <hr class="dropdown-divider" />
        <button class="dropdown-item sign-out" onclick={signOut} disabled={signingOut}>
          <span class="icon is-small"><Fa icon={faRightFromBracket} /></span>
          <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
        </button>
      {/if}
    </div>
  </div>
</div>

<style>
  /* Bulma's default (20) puts the menu behind the canvas and its toolbars (up to 10000). */
  .dropdown-menu {
    z-index: 10001;
  }

  .sign-out {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
    border: none;
    background: none;
    cursor: pointer;
  }
</style>
