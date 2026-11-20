# Study telemetry: Phase 2 client implementation

Phase 2 is reachable only at `/study` after the Phase 1 study callback and
participant enrollment. Normal `/` and `/auth` flows do not create telemetry,
send study headers, or render the study task runner.

## Study entry

When `/auth` receives `study=1` directly or inside its encoded `redirect`
parameter, it sends the magic link to `/auth/study-callback` and carries the
access code as `study_code`. Normal sign-in continues to use `/auth/callback`.
The study confirmation adds: “Open the link in the email in this same
browser.”

## Task runner

`/study` loads the enrolled participant server-side and renders the existing
root app component, which reads the study participant from `page.data`. It uses the stored
`task_order`, filtered against the shared four-task `TASKS` list. Each task is explicitly started with the task runner's Start task button, then:

1. Clears the editor/canvas saved state and starts from a reset UI state.
2. Calls `POST /api/study/progress` with `task:<task-id>` and `start`.
3. Writes a `start` snapshot and a `task_start` event containing the assigned
   group and `allowedModalities(taskId, group)`.
4. Shows the code editor always. Sketch and NL tools are shown only when
   returned by `allowedModalities`; this is UI-only and does not enforce the
   server.
5. On finish, sends the final event, flushes telemetry, writes the `end`
   snapshot, and calls progress `complete`.
   Finishing a task immediately resets and starts the next task; there is no
   intermediate Start/Next screen.

On `/study` load, server progress is read from `public.progress` using the
migration's `participant_id`, `step`, `started_at`, and `completed_at` fields.
The earliest task in `task_order` with a `task:<task-id>` row and no
`completed_at` is resumed automatically. If every configured task has a
completed progress row, `/study` shows a completed-study screen with a link to
the regular app.

The study apply request preserves the existing JSON body and adds only
`X-Study-Task-Id`.

## Event telemetry

`src/lib/study/telemetry.ts` defines the event union and assigns gapless,
per-task sequence numbers. Events are batched after approximately two seconds,
flushed at 200 events, and flushed on visibility change/pagehide with
`keepalive`. Failed batches remain queued and retain their sequence numbers.
On task start, an empty event request obtains the server's highest sequence so
a reload can resume. All network errors are caught.

The event payloads include:

- debounced `code_edit` changes with `source: user | llm`;
- added/deleted strokes;
- NL submissions and client-generated `llm_call_id` values;
- applied LLM results;
- canvas undo/redo, tool switches, task start, and task end.

## Replay

`src/lib/study/replay.ts` rebuilds code, canvas objects, and submitted NL text
from the start snapshot and event stream. In development, the task finish path
compares the replayed state with the end snapshot and warns on a mismatch.

## Existing files touched

- `src/routes/auth/+page.svelte`: study marker detection, study callback
  redirect construction, and same-browser guidance. Normal redirect
  construction is unchanged when no marker is present.
- `src/lib/components/CodeEditor.svelte`: optional `onStudyCodeChange` callback
  with `// STUDY HOOK` on user/programmatic model changes.
- `src/lib/components/CanvasView.svelte`: optional stroke, history, and tool
  callbacks plus `getStudyState`, each marked `// STUDY HOOK`.
- `src/lib/components/ChatBox.svelte`: optional NL submit callback marked
  `// STUDY HOOK`.

The new client files are under `src/lib/study/` and `src/routes/study/`.
The task runner, study event callbacks, and task header are isolated in
`src/lib/study/taskRunner.ts`, `src/lib/study/hooks.ts`, and
`src/lib/study/StudyTaskHeader.svelte`. The existing root page remains the
single implementation of the app workspace.

## Not verified

No Supabase-backed participant session or private Storage upload was exercised
locally, so end-to-end enrollment, event persistence, and authenticated
Anthropic logging remain deployment-level checks. Browser automation for the
new `/study` flow was not added; the existing 113 tests still pass.
