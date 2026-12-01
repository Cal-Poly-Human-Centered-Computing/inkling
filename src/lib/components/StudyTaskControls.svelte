<script lang="ts">
  import Fa from 'svelte-fa';
  import { faArrowRight } from '@fortawesome/free-solid-svg-icons/faArrowRight';
  import { faCircleInfo } from '@fortawesome/free-solid-svg-icons/faCircleInfo';
  import TaskInstructionsModal from './TaskInstructionsModal.svelte';
  import type { StudyTask } from '$lib/study/config';

  /** The task the participant is working on. */
  export let currentTask: StudyTask;
  export let taskCount: number;
  /** Opens the instructions as soon as the controls appear, i.e. when a new task starts. */
  export let openTaskInstructions: boolean = false;
  /** Disables Finish, e.g. while changes are being applied or the next task is loading. */
  export let disabled: boolean = false;
  /** Called by Finish; the page asks for confirmation before moving on. */
  export let onFinish: () => void = () => {};

  let showTaskInstructions = openTaskInstructions;
</script>

<div class="study-actions">
  <button
    class="button"
    aria-label="Current task instructions"
    title="Current task instructions"
    on:click={() => (showTaskInstructions = true)}
  >
    <Fa icon={faCircleInfo} />&nbsp;Task {currentTask.position}
  </button>
  <button class="button finish-button" on:click={onFinish} {disabled}>
    {currentTask.position === taskCount ? 'Finish study' : 'Finish task'}&nbsp;<Fa
      icon={faArrowRight}
    />
  </button>
</div>

{#if showTaskInstructions}
  <TaskInstructionsModal
    {taskCount}
    {currentTask}
    on:close={() => (showTaskInstructions = false)}
  />
{/if}

<style>
  .study-actions {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  /* Outlined, so it doesn't look like the filled Apply Changes button */
  .finish-button {
    background-color: transparent;
    border: 1px solid var(--color-dusty-olive);
    color: var(--color-dusty-olive);
  }
</style>
