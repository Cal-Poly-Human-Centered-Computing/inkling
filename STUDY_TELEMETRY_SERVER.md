# Study telemetry: Phase 1 server implementation

This phase adds server-side study enrollment and telemetry only. It does not
modify or execute `supabase/migrations/study_init.sql`, add client
instrumentation, or change normal application routes.

## Entry flow

1. Phase 2 presents the regular sign-in form with a study marker. Because
   Supabase also uses `code` for the one-time auth exchange code, the access
   code should be carried in a separate redirect parameter:
   `/auth/study-callback?next=%2Fstudy%2Fstart&study_code=<STUDY_ACCESS_CODE>`.
2. The study callback exchanges the Supabase magic-link `code` with the same
   `locals.supabase.auth.exchangeCodeForSession` mechanism as the regular
   callback. It validates `next` against `/study/start`, sets an HttpOnly
   `study-flow` cookie, and redirects to `/study/start?code=...`.
3. `/study/start` loads the verified session user. Existing participants are
   returned without checking the current access code or enrollment switch.
4. A new participant must have `STUDY_ENROLLMENT_OPEN=true`, the callback
   cookie, and (when configured) a constant-time matching access code.
5. The server calls the migration's service-role-only
   `assign_participant(p_user_id)` RPC and redirects an enrolled user to
   `/study`. Assignment is idempotent and the user id always comes from the
   verified session.

An existing regular account that arrives through the study callback is treated
like any other new study participant after the normal study gates pass. A
participant is not redirected away from normal routes; only the study link
enters this flow.

## Endpoints

All telemetry endpoints derive `participant_id` from the authenticated session
and return `401` for no session or `403` for a signed-in non-participant.

### `GET /study/start`

The callback target. It returns `303 Location: /study` after enrollment. A
closed study or invalid access code returns an appropriate SvelteKit `403`
error response; unexpected study-service failures return `503`.

### `POST /api/study/enroll`

Request:

```json
{ "code": "optional-access-code" }
```

Response:

```json
{
  "study_group": "sketch",
  "task_order": ["convergent-1", "convergent-2", "divergent-1", "divergent-2"],
  "participant_id": "participant-uuid"
}
```

New users must have arrived through the study callback. Existing participants
may call this endpoint without the old code or cookie.

### `POST /api/study/events`

Request:

```json
{
  "task_id": "convergent-1",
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

The task id and event fields are validated, batches are capped at 200 items,
and each payload is capped at 64 KiB. Writes use the migration's unique key
with duplicate-ignore upsert semantics. Response:

```json
{ "highest_seq": 12 }
```

### `POST /api/study/snapshots`

Request:

```json
{
  "task_id": "convergent-1",
  "seq": 12,
  "reason": "start",
  "client_ts": "2026-11-19T18:30:45.000Z",
  "state": { "code": "...", "strokes": [] }
}
```

`reason` is restricted to `start` or `end` in this phase. State is capped at
256 KiB. Writes use duplicate-ignore upsert on the migration's
`participant_id,task_id,seq,reason` key. Response: `{ "ok": true }`.

### `POST /api/study/progress`

Request:

```json
{ "step": "task:convergent-1", "action": "start" }
```

`action` is `start` or `complete`. Start inserts the migration's progress row
idempotently; complete sets `completed_at`. Response: `{ "ok": true }`.

### LLM call logging

The existing centralized LLM construction receives one `// STUDY HOOK`
observer. It preserves the LLM signature and result behavior. On requests
carrying the HttpOnly study-flow cookie, it resolves the participant and logs
the model, system/messages (with image bytes omitted), response, latency,
token counts, and errors to `llm_calls`. `X-Study-Task-Id` is accepted only
when it is one of the configured task ids; missing or invalid values are
stored as `task_id: null`.

Images are decoded from the exact base64 bytes, SHA-256 hashed, and uploaded
to the private `canvas-images` bucket. The row is inserted first, then the
image fields are updated. Existing rows with the same participant and image
hash are reused, so repeated references do not upload another copy. Upload
failures leave the `llm_calls` row and are recorded in its `error` field.
Every observer and upload path is best-effort; failures are caught and logged
without changing the Anthropic request or response.

The migration has no `llm_calls.kind` column. Per the clarified requirement,
no `kind` field is added or simulated.

## Example curl

After completing the magic-link flow, use the session cookie from the browser
or a cookie jar:

```sh
curl -b cookies.txt -c cookies.txt -X POST https://app.example/api/study/enroll \
  -H 'content-type: application/json' \
  --data '{"code":"REPLACE_ME"}'

curl -b cookies.txt -X POST https://app.example/api/study/events \
  -H 'content-type: application/json' \
  --data '{"task_id":"convergent-1","events":[{"seq":1,"client_ts":"2026-11-19T18:30:45.000Z","event_type":"prompt_submitted","payload":{"text":"show trend"}}]}'

curl -b cookies.txt -X POST https://app.example/api/study/snapshots \
  -H 'content-type: application/json' \
  --data '{"task_id":"convergent-1","seq":1,"reason":"start","client_ts":"2026-11-19T18:30:45.000Z","state":{"code":"","strokes":[]}}'

curl -b cookies.txt -X POST https://app.example/api/study/progress \
  -H 'content-type: application/json' \
  --data '{"step":"task:convergent-1","action":"start"}'
```

## Configuration

```dotenv
STUDY_ENROLLMENT_OPEN=false
STUDY_ACCESS_CODE=optional-shared-code
SUPABASE_SECRET_KEY=sb_secret_...
```

`PUBLIC_SUPABASE_URL` is also required because the service client uses the
existing project URL. The secret key is imported only from
`$env/dynamic/private`.

## New files

- `src/lib/study/config.ts`
- `src/lib/server/study/index.ts`
- `src/lib/server/study/enrollment.ts`
- `src/lib/server/study/validation.ts`
- `src/lib/server/study/llm.ts`
- `src/routes/auth/study-callback/+server.ts`
- `src/routes/study/start/+server.ts`
- `src/routes/api/study/enroll/+server.ts`
- `src/routes/api/study/events/+server.ts`
- `src/routes/api/study/snapshots/+server.ts`
- `src/routes/api/study/progress/+server.ts`

## Existing files touched and seams

- `.env.example:14-17`: added the three study environment variable entries; no
  runtime behavior or existing setting changed.
- `src/lib/server/app.ts:5,20-22`: added the study observer import and one
  `// STUDY HOOK` `onCall` property in the existing `createLLM` configuration.
- `src/lib/server/prompting.ts:34-43,47,120-151`: added the generic optional
  call-observer contract and one `// STUDY HOOK` observer invocation around
  the existing Anthropic parse call. The default remains absent/no-op.

No client component, existing route behavior, migration, RLS policy, or
database was changed.
