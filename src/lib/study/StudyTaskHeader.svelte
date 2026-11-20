<script lang="ts">
  import type { Modality, TaskId, StudyGroup } from './config';

  export let taskIndex: number;
  export let taskCount: number;
  export let taskId: TaskId;
  export let group: StudyGroup;
  export let modalities: Modality[];
  export let taskStarted: boolean;
  export let applying: boolean;
  export let onStart: () => void;
  export let onFinish: () => void;
</script>

<header class="study-header">
  <div>
    <strong>Study task {taskIndex + 1} of {taskCount}: {taskId}</strong>
    <span class="ml-3">Group: {group}</span>
  </div>
  <div class="tags">
    {#each modalities as modality (modality)}
      <span class="tag is-info">{modality}</span>
    {/each}
    {#if taskStarted}
      <button class="button is-small is-primary" on:click={onFinish} disabled={applying}>
        {taskIndex === taskCount - 1 ? 'Finish study' : 'Finish task'}
      </button>
    {:else}
      <button class="button is-small is-primary" on:click={onStart}>Start task</button>
    {/if}
  </div>
</header>

<style>
  .study-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.75rem;
  }
</style>
