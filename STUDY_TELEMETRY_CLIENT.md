# Study telemetry: Phase 2 client implementation

Phase 2 is reachable only at `/study` after the Phase 1 study callback and
participant enrollment. Normal `/` and `/auth` flows do not create telemetry,
send study headers, or render the study task runner.

## Study entry

Participant links contain only a study UUID: `/?study=<study-uuid>`. Signed-out
visitors are sent to `/study/access` to enter the code before sign-in. The code
is validated by `POST /api/study/access`; a short-lived HttpOnly cookie carries
the verified entry through the magic-link callback without putting the code in
the URL. The auth page preserves only the study ID through its redirect and
sends it to `/auth/study-callback`. After the callback exchanges the auth token,
`/study/start` enrolls the participant. Returning participants who already
have a session continue without entering the code; signed-out returning
participants can choose the sign-in link on the access page. Normal sign-in
continues to use `/auth/callback`. The study confirmation adds: “Open the link
in the email in this same browser.”

## Task runner

`/study` loads the enrolled participant server-side and renders the existing
root app component, which reads the participant and that participant's study
task summaries from `page.data`. The server loads only each task's UUID,
position, title, and `restricted` flag, ordered by position within that study.
There is no participant-specific `task_order` or hardcoded task ID list. Tasks
are started automatically or resumed from progress:

1. Clears the editor/canvas saved state and starts from a reset UI state.
2. Calls `POST /api/study/progress` with `task:<task-uuid>` and `start`.
3. Writes a `start` snapshot and a `task_start` event containing the assigned
   group and `allowedModalities(task, group)`.
4. Shows the code editor always. Sketch and NL tools are shown only when
   allowed by the task's `restricted` flag and participant group; this is
   UI-only and does not enforce the server.
5. On finish, sends the final event, flushes telemetry, writes the `end`
   snapshot, and calls progress `complete`.
   Finishing a task immediately resets and starts the next task; there is no
   intermediate Start/Next screen.

On `/study` load, server progress is read from `public.progress` using the
migration's `participant_id`, `step`, `started_at`, and `completed_at` fields.
The earliest task by `tasks.position` with a `task:<task-uuid>` row and no
`completed_at` is resumed automatically. If every task in the participant's
study has a completed progress row, `/study` shows a completed-study screen
with a link to the regular app.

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
- `apply_changes` attempts with the current code and nullable trimmed chat
  message plus the exported canvas image when present, recorded before the
  request; applied LLM results after a successful response. The event API
  uploads the image to the private `canvas-images` bucket and stores its path,
  SHA-256, media type, and upload status in the event payload, never image bytes;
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
Anthropic logging remain deployment-level checks.
