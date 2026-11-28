<script lang="ts">
  import { createEventDispatcher } from 'svelte';

  export let taskIndex: number;
  export let taskCount: number;

  const dispatch = createEventDispatcher();

  function close() {
    dispatch('close');
  }
</script>

<div class="modal is-active" role="dialog" aria-modal="true" aria-label="Current task instructions">
  <div
    class="modal-background"
    role="button"
    tabindex="0"
    aria-label="Close task instructions"
    on:click={close}
    on:keydown={(event) => {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape') close();
    }}
  ></div>
  <div class="modal-card">
    <header class="modal-card-head">
      <p class="modal-card-title">Task {taskIndex + 1} of {taskCount}</p>
      <button class="delete" aria-label="Close" on:click={close}></button>
    </header>
    <section class="modal-card-body">
      <p>Task instructions will be added here.</p>
    </section>
    <footer class="modal-card-foot">
      <button class="button" on:click={close}>Close</button>
    </footer>
  </div>
</div>
