# NILA AI — Architecture (Agent Brain foundation)

```
Private phone browser
        | HTTPS + owner Bearer token
        v
Netlify Function: netlify/functions/nila.js
        |
        +-- plan action -> planner.js -> validated structured task plan (no execution)
        +-- chat action -> agent.js -> guarded tool loop
        +-- permissions.js -> fail-closed risk authorization
        +-- providers.js -> configured AI adapters + fallback
        +-- tools.js -> tool registry and tool implementations
        +-- memory.js -> memory save/search/update/delete
        +-- tasks.js -> persistent queue, retry/backoff, checkpoints, cancellation
        +-- evaluate.js -> evaluation cases and history
        +-- redact.js -> secret redaction
        v
Neon PostgreSQL (db/schema.sql)
```

## Agent Brain planning API

Send an authenticated POST request to the Netlify function with:
```json
{"action":"plan","message":"Break this request into safe, verifiable steps"}
```

The planner returns a structured goal and 1–12 steps. Each step can include a tool name, arguments, and dependencies. Tool names are checked against the current registry. Planning does not execute tools or create files.

## Tool permission policy

- Owner authentication is required before the function invokes the agent.
- Tools classified as `safe` may run within the authenticated agent.
- Tools classified as `sensitive` return `needs_approval`; the caller must obtain and verify a short-lived signed approval before execution.
- Missing tools and unclassified risk values fail closed.
- Tool outputs and external retrieved content are untrusted data.

## Existing foundations

The provider router, memory, task queue, evaluation history, and GitHub read allow-list are reused. The task queue currently needs an actual server-side invocation/worker to run; it is not an always-on service.

## Next milestones (not yet implemented)

- Planner-to-task-runner orchestration and plan progress persistence.
- Full tool input schemas and per-tool permission scopes.
- URL/file learning and semantic embeddings.
- Sandboxed code execution.
- Evaluation-driven code proposal/branch/test workflow.
- Human-approved PR merge and deployment workflow.
- AndroidIDE Gradle app and Tamil voice I/O.

Do not describe these future milestones as available features until implemented and tested.
