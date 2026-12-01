<script lang="ts">
  import {
    CodeEditor,
    ChatBox,
    VersionControlToolbar,
    CanvasView,
    UserMenu,
    StudyTaskControls
  } from '$lib/components';
  import { code as codeStore } from '$lib/stores/code';
  import { get } from 'svelte/store';
  import { observations as observationsStore } from '$lib/stores/observations';
  import { getColumnSchema, readCurrentDataset } from '$lib/utils/datasetStore';
  import DatasetToolbar from '$lib/components/DatasetToolbar.svelte';
  import { onMount, onDestroy, tick } from 'svelte';
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  // STUDY HOOK
  import { type Modality, type StudyTask, type StudyTaskSummary } from '$lib/study/config';
  import { createStudyTelemetry } from '$lib/study/telemetry';
  import { createStudyTaskRunner, type StudyTaskParticipant } from '$lib/study/taskRunner';
  import { loadStudyTaskDataset } from '$lib/study/taskDataset';
  import { createStudyHooks } from '$lib/study/hooks';

  // STUDY HOOK
  const studyParticipant = (
    page.data as {
      participant?: StudyTaskParticipant;
      tasks?: StudyTaskSummary[];
      resumeTaskId?: string | null;
      studyComplete?: boolean;
    }
  ).participant;
  const studyTasks = (page.data as { tasks?: StudyTaskSummary[] }).tasks ?? [];
  const resumeTaskId = (page.data as { resumeTaskId?: string | null }).resumeTaskId;
  let studyComplete = (page.data as { studyComplete?: boolean }).studyComplete ?? false;
  let openTaskInstructions = !resumeTaskId;

  const telemetry = studyParticipant ? createStudyTelemetry(studyParticipant.study_id) : null;
  let currentTask: StudyTask | null = null;
  let taskKey = 0;
  let taskStarted = false;
  let taskTransitioning = false;
  let taskTransitionError: string | null = null;
  let studyMode = !!studyParticipant;
  let modalities: Modality[] = ['code', 'sketch', 'nl'];
  let canSketch = studyMode ? modalities.includes('sketch') : true;
  let canNl = studyMode ? modalities.includes('nl') : true;

  /** Apply needs a dataset, since the model is given its column names. */
  let hasDataset = false;
  // localStorage is only in the browser, so read after mount
  onMount(async () => {
    hasDataset = readCurrentDataset() !== null;
    if (studyTask && !studyComplete) {
      try {
        await tick();
        if (resumeTaskId) await studyTask.resume();
        else await studyTask.begin();
      } catch (err) {
        console.error('Failed to load study task:', err);
        taskTransitionError = err instanceof Error ? err.message : String(err);
      }
    }
  });
  onDestroy(() => studyHooks?.dispose());

  let uploadedFile: File | null = null;
  let canvasViewRef: any = null;
  let codeEditorRef: any = null;
  let applying = false;
  let showRollbackConfirmationModal = false;

  let historyStacks: Array<Array<string>> = [];
  let historyIndex = -1;

  let message = '';

  function resetStudyState() {
    try {
      localStorage.removeItem('app:editor:spec');
      localStorage.removeItem('app:editor:canvas');
    } catch {
      // Study reset is best-effort.
    }
    codeStore.set('');
    observationsStore.set(null);
    historyStacks = [];
    historyIndex = -1;
  }

  function studyState() {
    return {
      code: get(codeStore),
      canvas: canvasViewRef?.getStudyState?.() ?? { objects: [] }
    };
  }

  const studyHooks =
    studyParticipant && telemetry
      ? createStudyHooks({
          telemetry,
          getTaskId: () => currentTask?.id ?? null
        })
      : null;

  const studyTask =
    studyParticipant && telemetry
      ? createStudyTaskRunner({
          participant: studyParticipant,
          tasks: studyTasks,
          telemetry,
          getState: studyState,
          loadTaskDataset: async (task) => {
            await loadStudyTaskDataset(task);
            hasDataset = readCurrentDataset() !== null;
          },
          waitForInitialContents: async () => {
            await tick();
            await codeEditorRef?.waitUntilInitialContents();
          },
          resetState: resetStudyState,
          resumeTaskId,
          completed: studyComplete,
          onStateChange: (state) => {
            currentTask = state.currentTask;
            taskKey = state.taskKey;
            taskStarted = state.taskStarted;
            modalities = state.modalities;
            canSketch = state.canSketch;
            canNl = state.canNl;
            studyComplete = state.completed;
          }
        })
      : null;

  const taskCount = studyTask?.taskCount ?? 0;
  /** Whether the "can't come back to this task" dialog is open; Finish only opens it. */
  let confirmingNextTask = false;

  /** Focuses Cancel when the confirmation opens, so pressing Enter doesn't move on by accident. */
  function focusOnMount(node: HTMLElement) {
    node.focus();
  }

  async function handleNextTask() {
    if (!studyTask || taskTransitioning) return;
    taskTransitioning = true;
    openTaskInstructions = true;
    taskTransitionError = null;
    try {
      await studyTask.finish();
    } catch (err) {
      console.error('Failed to transition to the next study task:', err);
      taskTransitionError = err instanceof Error ? err.message : String(err);
    } finally {
      taskTransitioning = false;
    }
  }

  function textInputIsActive() {
    return message.trim().length > 0;
  }

  function canvasIsActive() {
    return canvasViewRef?.hasCanvasObjects();
  }

  function handleUpload(e: CustomEvent) {
    uploadedFile = e.detail;
    console.log('Uploaded file:', uploadedFile);
  }

  // helper: convert data URL (data:<mime>;base64,...) to a Blob
  function dataUrlToBlob(dataUrl: string): Blob {
    const parts = dataUrl.split(',');
    if (parts.length !== 2) throw new Error('Invalid data URL');
    const meta = parts[0];
    const base64 = parts[1];
    const match = meta.match(/data:([^;]+);base64/);
    const mime = match ? match[1] : 'image/png';
    const binary = atob(base64);
    const len = binary.length;
    const u8 = new Uint8Array(len);
    for (let i = 0; i < len; i++) u8[i] = binary.charCodeAt(i);
    return new Blob([u8], { type: mime });
  }

  // helper: open a new blank tab and write a minimal HTML document embedding the image dataUrl
  // returns true if successful, false if it failed (e.g., blocked by popup or write error)
  function openImageInNewTab(dataUrl: string): boolean {
    const win = window.open('', '_blank');
    if (!win) return false;
    try {
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>Export Preview</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#111;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh}img{max-width:100%;max-height:100%;object-fit:contain}</style></head><body><img src="${dataUrl}" alt="exported image"/></body></html>`;
      win.document.open();
      win.document.write(html);
      win.document.close();
      return true;
    } catch (err) {
      try {
        win.close();
      } catch (_) {}
      return false;
    }
  }

  // Sends every active input (sketch or annotations, chat, current code) in one request.
  // Triggered by the Apply Changes button and by pressing Enter in the chat box.
  async function handleApplyChanges() {
    if (applying || !hasDataset) return;
    applying = true;

    // Read the chat text before any await: the chat box clears itself right after dispatching Enter
    const chatMessage = message.trim() || null;
    const llmCallId = studyMode && typeof crypto !== 'undefined' ? crypto.randomUUID() : null;

    try {
      // Export the canvas only if something has been drawn on it
      let dataUrl: string | null = null;
      try {
        if (
          canvasIsActive() &&
          canvasViewRef &&
          typeof canvasViewRef.exportCanvasDataUrl === 'function'
        ) {
          dataUrl = await canvasViewRef.exportCanvasDataUrl(
            'image/png',
            undefined,
            window.devicePixelRatio ?? 1
          );
          // FOR DEBUGGING: uncomment the below block to see a preview of the exported image
          // if (dataUrl) {
          //   const opened = openImageInNewTab(dataUrl);
          //   if (!opened) {
          //     try {
          //       const blob = dataUrlToBlob(dataUrl);
          //       const url = URL.createObjectURL(blob);
          //       try { window.open(url, '_blank'); } catch (err) { /* ignore */ }
          //       // revoke after a short delay
          //       setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_) {} }, 10000);
          //     } catch (err) {
          //       console.error('Blob fallback failed:', err);
          //     }
          //   }
          // }
        }
      } catch (err) {
        console.error('Failed to export canvas image:', err);
        alert(
          'Failed to export canvas image: ' +
            (err && (err as any).message ? (err as any).message : String(err))
        );
        applying = false;
        return;
      }

      const currentSpec = get(codeStore);
      const bodyPayload = {
        image: dataUrl,
        chatMessage,
        currentSpec,
        columns: getColumnSchema(),
        renderedVis: canvasViewRef.renderedVisPresent()
      };
      // STUDY HOOK
      const applyUrl = new URL('/api/apply-changes', window.location.origin);
      if (studyMode && studyParticipant) {
        applyUrl.searchParams.set('study', studyParticipant.study_id);
      }
      if (studyMode) {
        studyHooks?.applyChanges(currentSpec, chatMessage, dataUrl);
      }
      const resp = await fetch(applyUrl, {
        method: 'POST',
        headers:
          studyMode && currentTask
            ? { 'Content-Type': 'application/json', 'X-Study-Task-Id': currentTask.id }
            : { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload)
      });

      if (!resp.ok) {
        const text = await resp.text();
        console.error('Apply changes failed:', resp.status, text);
        return;
      }

      const jsonResp = await resp.json();
      if (!jsonResp.ok) {
        console.error('Apply changes error:', jsonResp.error);
        return;
      }

      const resultText: string = jsonResp.result ?? '';
      observationsStore.set(jsonResp.observations ?? null);

      // A spec that still has errors is shown anyway, so it can be fixed in the editor
      if (jsonResp.errors?.length) {
        console.warn('Returned spec has errors:', jsonResp.errors);
      }
      message = '';
      if (studyMode) {
        studyHooks?.llmApplied(resultText, llmCallId);
      }

      //       const resultText = `{
      //   "$schema": "https://vega.github.io/schema/vega-lite/v6.json",
      //   "data": {
      //     "url": "https://vega.github.io/vega-datasets/data/cars.json"
      //   },
      //   "mark": "point",
      //   "encoding": {
      //     "x": {
      //       "field": "Horsepower",
      //       "type": "quantitative",
      //       "title": "Horsepower"
      //     },
      //     "y": {
      //       "field": "Miles_per_Gallon",
      //       "type": "quantitative",
      //       "title": "Miles per Gallon"
      //     }
      //   }
      // }`
      await handleIncomingCodeUpdate(resultText);
    } catch (err) {
      console.error('Failed to apply changes:', err);
    } finally {
      applying = false;
    }
  }

  async function handleIncomingCodeUpdate(returnedCode: string) {
    const fenceMatch = returnedCode.match(/```(?:[\w-]*\n)?([\s\S]*?)```/);
    const extracted = fenceMatch ? fenceMatch[1].trim() : returnedCode.trim();

    if (extracted) {
      // prefer updating the editor first so UI shows new code before CanvasView re-renders
      if (codeEditorRef && typeof codeEditorRef.setCode === 'function') {
        await codeEditorRef.setCode(extracted);
      } else {
        // fallback: update store directly
        console.warn('CodeEditor reference missing; updating store directly');
        codeStore.set(extracted);
      }

      // After the editor is updated and the visualization has time to re-render, clear overlays on the canvas
      try {
        // wait a tick for Svelte/Vega to pick up the new spec and render
        await new Promise((resolve) => setTimeout(resolve, 100));
        canvasViewRef.applyChanges();
      } catch (err) {
        console.warn('Failed to clear canvas overlays after applying changes', err);
      }
    } else {
      console.warn('No code block found in response; leaving code unchanged');
    }
  }

  function handleDatasetAttached() {
    hasDataset = true;
    codeEditorRef.handleDatasetAttached();
  }

  function handleRollbackChanges() {
    showRollbackConfirmationModal = true;
  }

  function cancelRollback() {
    showRollbackConfirmationModal = false;
  }

  function handleConfirmRollback() {
    showRollbackConfirmationModal = false;
    codeEditorRef.rollbackChanges();
    canvasViewRef.rollbackChanges();
    if (studyMode) {
    }
  }
</script>

{#if studyMode && studyComplete}
  <main class="study-complete">
    <div class="box">
      <h1 class="title">You completed the study</h1>
      <p class="mb-4">Thank you for participating.</p>
      <!--      <a class="button is-primary" href={resolve('/')}>Go to regular app</a>-->
    </div>
  </main>
{/if}

{#if studyMode && !studyComplete && studyTasks.length > 0 && (taskTransitioning || !taskStarted)}
  <main class="study-loading">
    <div class="box">
      {#if taskTransitionError}
        <h1 class="title">Unable to load task</h1>
        <p role="alert">{taskTransitionError}</p>
        <button class="button accent-button mt-4" on:click={() => window.location.reload()}>
          Reload page
        </button>
      {:else}
        <div class="loading-spinner" aria-hidden="true"></div>
        <p role="status" aria-live="polite">
          {taskTransitioning ? 'Loading next task…' : 'Loading task…'}
        </p>
      {/if}
    </div>
  </main>
{/if}

{#if taskTransitionError && taskStarted}
  <div class="notification is-danger task-error" role="alert">{taskTransitionError}</div>
{/if}

<!-- STUDY HOOK -->
{#if confirmingNextTask}
  <div
    class="modal is-active"
    role="dialog"
    aria-modal="true"
    aria-labelledby="confirm-next-title"
    tabindex="-1"
    on:keydown={(event) => {
      if (event.key === 'Escape') confirmingNextTask = false;
    }}
  >
    <div
      class="modal-background"
      role="presentation"
      on:click={() => (confirmingNextTask = false)}
    ></div>
    <div class="modal-card">
      <header class="modal-card-head">
        <p class="modal-card-title" id="confirm-next-title">
          {currentTask?.position === taskCount ? 'Finish the study?' : 'Go to the next task?'}
        </p>
      </header>
      <section class="modal-card-body">
        {#if currentTask?.position === taskCount}
          This will finish the study, and you cannot return to this task once you continue.
          Continue?
        {:else}
          This will take you to the next task, and you cannot return to this task once you proceed.
          Continue?
        {/if}
      </section>
      <footer class="modal-card-foot" style="justify-content: end; gap: 0.5rem;">
        <button class="button" use:focusOnMount on:click={() => (confirmingNextTask = false)}>
          Cancel
        </button>
        <button
          class="button accent-button"
          on:click={() => {
            confirmingNextTask = false;
            handleNextTask();
          }}
        >
          Continue
        </button>
      </footer>
    </div>
  </div>
{/if}

<!-- STUDY HOOK -->
{#if studyMode && studyTasks.length === 0}
  <main class="study-complete">
    <div class="box">
      <h1 class="title">No tasks are available</h1>
      <p>Please contact the study team for assistance.</p>
    </div>
  </main>
{/if}

<!-- STUDY HOOK -->
{#if !studyComplete && (!studyMode || (studyTasks.length > 0 && taskStarted && !taskTransitioning))}
  {#key taskKey}
    <div
      class="container is-fluid"
      style="height:100vh; padding:1rem; background-color: var(--color-bg); display:flex; flex-direction:column;"
    >
      <!-- One toolbar row for the whole page: dataset on the left, Rollback/Apply centred over
           the editor/canvas split (they act on both), task controls and account on the right -->
      <div class="page-toolbar">
        <div class="page-toolbar-left">
          <!-- STUDY HOOK -->
          <DatasetToolbar
            {applying}
            {studyMode}
            {currentTask}
            on:datasetAttached={handleDatasetAttached}
          ></DatasetToolbar>
        </div>
        <VersionControlToolbar
          on:applyChanges={handleApplyChanges}
          on:rollbackChanges={handleRollbackChanges}
          canApply={hasDataset && (textInputIsActive() || canvasIsActive())}
          canRollback={historyStacks.length >= 1}
          {applying}
          {hasDataset}
        />
        <div class="page-toolbar-right">
          <!-- STUDY HOOK -->
          {#if studyMode && currentTask}
            <StudyTaskControls
              {currentTask}
              {taskCount}
              {openTaskInstructions}
              disabled={applying || taskTransitioning}
              onFinish={() => (confirmingNextTask = true)}
            />
          {/if}
          {#if page.data.user?.email}
            <UserMenu email={page.data.user.email} canSignOut={!studyMode} />
          {/if}
        </div>
      </div>

      <div class="columns" style="flex:1 1 auto; min-height:0;">
        <div
          class="column is-half"
          style="display:flex; flex-direction:column; padding-right:0.5rem;"
        >
          <!-- Code editor area -->
          <div style="flex:1 1 auto; min-height:0;">
            <CodeEditor
              bind:this={codeEditorRef}
              on:upload={handleUpload}
              onStudyCodeChange={studyMode ? studyHooks?.codeEdit : undefined}
            />
          </div>

          <!-- Chatbox pinned to bottom -->
          {#if canNl}
            <div style="flex:0 0 auto; margin-top:0.5rem;">
              <ChatBox
                bind:message
                sending={applying}
                canSend={hasDataset}
                on:send={handleApplyChanges}
              />
            </div>
          {/if}
        </div>

        <div
          class="column is-half"
          style="display:flex; flex-direction:column; padding-left:0.5rem;"
        >
          <!-- Canvas / visualization area -->
          <div style="flex:1 1 auto; min-height:0;">
            <CanvasView
              bind:this={canvasViewRef}
              bind:historyIndex
              bind:historyStacks
              {applying}
              bind:canSketch
              onStudyStroke={studyMode
                ? (type, stroke) => {
                    studyHooks?.stroke(type, stroke);
                  }
                : undefined}
              onStudyTextbox={studyMode
                ? (textbox) => {
                    studyHooks?.textbox(textbox);
                  }
                : undefined}
              onStudyHistory={studyMode
                ? (type, targetSeq) => {
                    studyHooks?.history(type, targetSeq);
                  }
                : undefined}
              onStudyTool={studyMode ? (tool) => studyHooks?.tool(tool) : undefined}
            />
          </div>
        </div>
      </div>
    </div>
  {/key}
{/if}

<!--Rollback confirmation modal-->
{#if showRollbackConfirmationModal}
  <div class="modal is-active" role="dialog" aria-modal="true" aria-label="Confirm rollback dialog">
    <div
      class="modal-background"
      role="button"
      tabindex="0"
      aria-label="Close rollback dialog"
      on:click={cancelRollback}
      on:keydown={(e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') cancelRollback();
      }}
    ></div>
    <div class="modal-card">
      <header class="modal-card-head">
        <p class="modal-card-title">Undo changes applied to canvas and code?</p>
      </header>
      <footer class="modal-card-foot" style="justify-content: end;">
        <button class="button" on:click={cancelRollback}>Cancel</button>&nbsp;
        <button class="button accent-button" on:click={handleConfirmRollback}>Yes</button>&nbsp;
      </footer>
    </div>
  </div>
{/if}

<style>
  :global(html, body) {
    height: 100%;
  }

  /* Equal side tracks keep the middle (Rollback/Apply) centred on the page, however full the sides are */
  .page-toolbar {
    flex: 0 0 auto;
    height: 3rem;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 0.75rem;
  }

  .page-toolbar-left {
    min-width: 0;
  }

  .page-toolbar-right {
    display: flex;
    align-items: center;
    justify-content: end;
    gap: 0.75rem;
  }

  .study-complete {
    min-height: 100vh;
    display: grid;
    place-items: center;
    background: var(--color-bg);
  }

  .study-loading {
    min-height: 100vh;
    display: grid;
    place-items: center;
    background: var(--color-bg);
  }

  .study-loading .box {
    text-align: center;
  }

  .loading-spinner {
    width: 2rem;
    height: 2rem;
    margin: 0 auto 1rem;
    border: 0.25rem solid currentColor;
    border-right-color: transparent;
    border-radius: 50%;
    animation: loading-spin 0.8s linear infinite;
  }

  .task-error {
    position: fixed;
    z-index: 100;
    top: 1rem;
    left: 50%;
    transform: translateX(-50%);
    max-width: min(36rem, calc(100vw - 2rem));
  }

  @keyframes loading-spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .loading-spinner {
      animation: none;
    }
  }

  :global(.column) {
    /* ensure columns take full height */
    min-height: 0;
  }
</style>
