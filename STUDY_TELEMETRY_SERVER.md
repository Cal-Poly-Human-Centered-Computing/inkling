# Study telemetry server

The study server uses the database schema defined by
`supabase/migrations/studies_tasks_refactor.sql`. The migration is a deployment
prerequisite; application code does not execute it. Apply
`supabase/migrations/consent_description.sql` as well to add the optional
per-study consent description column used by the admin page. Study-only reads
and writes use the Supabase service-role client. The database access code is
never returned to the browser, and the service key is server-only.

## Participant entry and enrollment

The participant link contains the study ID, but not the access code:

```text
https://<app>/?study=<STUDY_UUID>
```

The study ID is retained through the sign-in redirect. New signed-out
participants are sent to `/study/access` to enter the code before sign-in.
`POST /api/study/access` compares the submitted code to the database value and
stores it in a short-lived HttpOnly cookie for the same-browser magic-link
callback. The code is not included in any URL. `/auth/study-callback` exchanges
the Supabase auth code and redirects to `/study/start?study=<STUDY_UUID>`, where
the server enrolls the authenticated user. Returning participants with an
active session proceed without the code; signed-out returning participants can
choose the sign-in link on the access page.

`/study/start` and `POST /api/study/enroll` require a signed-in user. After
enrollment, the user continues to `/study?study=<STUDY_UUID>`. Before the task
list is shown, `/study` requires a `devices` response; participants without one
are sent to `/study/devices?study=<STUDY_UUID>`. The device page accepts any
combination of the listed device options, including no selection. If the study
has a consent description and the participant has no `consent` response, that
page first shows the read-only form in a scrollable container. The “I agree”
checkbox is optional; pressing Next saves either outcome to
`public.responses` with `instrument_id = "consent"` and answers shaped as
`{"accepted":true}` or `{"accepted":false}`, then advances to device selection.
Studies without a consent description skip this step.
`POST /api/study/consent?study=<STUDY_UUID>` saves the consent answer.
`POST /api/study/devices?study=<STUDY_UUID>` stores answers in
`public.responses` with `instrument_id = "devices"` and JSONB shaped as
`{"selected":["keyboard"]}`. A saved response lets participants
skip the page on later visits.

The study page and its telemetry requests retain that query parameter to select
the participant row when one user participates in multiple studies. The study
UUID must be a valid UUID from the link/request; the server does not guess a
study. An existing participant for that same study continues without an
access-code check. Users may participate in multiple studies, with a separate
participant row for each study. For a new participant, the server checks the
study's `access_code`; a non-null value must match the supplied code
using a constant-time comparison. The server then calls
`assign_participant(p_user_id, p_study_id)`. Enrollment-open state is checked
by the database function, not an environment variable.

Invalid/missing study links return a 400 outcome. A missing study, closed
enrollment, invalid access code, or account enrolled in another study each has
a distinct response message/status. New participants must have arrived via
the study sign-in callback; same-study participants can continue without the
callback cookie or code.

## Tasks and participant data

Tasks are rows in `public.tasks`, identified by UUID and ordered by `position`
within their `study_id`. Each participant receives task summaries only for
their own study (`id`, `position`, `title`, `restricted`), in position order.
The server's `getTask(taskId, studyId)` helper selects the full task row only
when both IDs match. Descriptions, starting code, and dataset values are not
currently rendered or loaded into the participant UI.

`participants.study_id` determines the participant's study. There is no
participant-specific task order. Progress steps use `task:<task uuid>`.
`progress.step` remains free text; steps beginning with `task:` are checked
for a valid UUID and verified against the participant's study.

## Endpoints

Telemetry endpoints derive `participant_id` from the authenticated session
and return `401` without a session or `403` for a signed-in non-participant.
Task UUIDs must exist in the participant's study. Invalid or cross-study task
IDs for events, snapshots, or task progress return `400`.

### `POST /api/study/enroll`

Request:

```json
{
  "study": "<study-uuid>",
  "code": "<optional-access-code>"
}
```

Response:

```json
{
  "participant_id": "<participant-uuid>",
  "study_id": "<study-uuid>",
  "study_group": "sketch"
}
```

### `POST /api/study/events`

Request:

```json
{
  "task_id": "<task-uuid>",
  "events": [
    {
      "seq": 12,
      "client_ts": "2026-11-19T18:30:45.000Z",
      "event_type": "code_edit",
      "payload": { "from": 10, "to": 12, "text": "..." }
    }
  ]
}
```

Batches contain at most 200 events; each payload is capped at 64 KiB. Writes
use duplicate-ignore upsert semantics. Response: `{ "highest_seq": 12 }`.

### `POST /api/study/snapshots`

Request:

```json
{
  "task_id": "<task-uuid>",
  "seq": 12,
  "reason": "start",
  "client_ts": "2026-11-19T18:30:45.000Z",
  "state": { "code": "...", "strokes": [] }
}
```

`reason` is `start` or `end`; state is capped at 256 KiB. Writes use
duplicate-ignore upsert semantics on
`participant_id,task_id,seq,reason`. Response: `{ "ok": true }`.

### `POST /api/study/progress`

Request:

```json
{ "step": "task:<task-uuid>", "action": "start" }
```

`action` is `start` or `complete`. Task steps are UUID-validated and
study-scoped; other progress steps remain free text. Response: `{ "ok": true }`.

### LLM call logging

The centralized LLM observer is inert unless the request has the study-flow
cookie and belongs to an enrolled participant. A valid `X-Study-Task-Id`
header must be a UUID for a task in that participant's study. Missing, invalid,
or cross-study values are recorded as `task_id: null`; the LLM call is still
logged. Logging runs best-effort without delaying or changing the Anthropic
request or response.

The observer records the model, system/messages (with image bytes omitted),
response, latency, token counts, and errors to `llm_calls`. Canvas images are
uploaded by `POST /api/study/events` when it ingests an `apply_changes` event;
each image is stored at
`<participant-id>/<task-id>/<event-timestamp>.<image-extension>`, and its
path/hash/media type are recorded on that event. Image bytes are not stored in
JSONB.
Upload failures are logged and recorded as
`image_upload_failed: true` without dropping the event. Existing `llm_calls`
image columns remain for historical records and are no longer populated by new
LLM calls. The schema has no `llm_calls.kind` column, so no `kind` field is
added or simulated.

## Configuration and assumptions

Set `PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY` in the server environment.
The `.env.example` keeps the service key placeholder commented; do not expose
the key to browser code. Do not configure `STUDY_ID`, `STUDY_ACCESS_CODE`, or
`STUDY_ENROLLMENT_OPEN`: study identity and access codes come from the link and
database, and `assign_participant` enforces enrollment-open state.

`getTaskSummaries` in `src/lib/server/study/index.ts` uses explicit selected
columns rather than loading large JSON/text task fields into the task list.
Modality restrictions are a UI affordance based on each task's `restricted`
flag and the participant's study group; they do not block Anthropic requests
on the server.
