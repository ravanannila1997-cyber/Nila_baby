# NILA AI — Architecture (Agent Brain foundation)

```
Private phone browser / future Android app
        | HTTPS + owner Bearer token
        v
Netlify Function: netlify/functions/nila.js
        |
        +-- plan action -> planner.js -> validated structured task plan (no execution)
        +-- chat action -> agent.js -> guarded tool loop
        +-- agent.enqueue -> tasks.js -> persistent agent task
        +-- tasks.run_batch -> bounded worker (maximum 5 tasks per request)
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

The planner returns a structured goal and 1–12 steps. Each step can include a tool name, arguments, and dependencies. Tool names are checked against the current registry. Dependency references, duplicate IDs, malformed arguments, and dependency cycles are rejected. Planning does not execute tools or create files.

## Persistent agent tasks

Queue a long-running request:
```json
{"action":"agent.enqueue","message":"Research this topic and summarize the findings"}
```

The response returns a task ID. A worker invocation can process a bounded batch:
```json
{"action":"tasks.run_batch","limit":3}
```

The batch limit is clamped to 1–5 tasks. Tasks use the persistent Neon queue and retry with backoff after failures. This is a manually or externally invoked worker endpoint; it is not an always-on worker and does not run after the phone is closed unless a separate scheduler/service invokes it. Sensitive tool actions remain approval-gated.

## Tool permission policy

- Owner authentication is required before the function invokes the agent.
- Tools classified as `safe` may run within the authenticated agent.
- Tools classified as `sensitive` return `needs_approval`; the caller must obtain and verify a short-lived signed approval before execution.
- Missing tools and unclassified risk values fail closed.
- Tool outputs and external retrieved content are untrusted data.

## Existing foundations

The provider router, memory, task queue, evaluation history, and GitHub read allow-list are reused. The queue now supports enqueueing agent work and processing bounded batches, but still needs an external invocation/scheduler for background operation.

## Next milestones (not yet implemented)

- Persist plan progress and connect planner steps to task execution.
- Full tool input schemas and per-tool permission scopes.
- URL/file learning and semantic embeddings.
- Sandboxed code execution.
- Evaluation-driven code proposal/branch/test workflow.
- Human-approved PR merge and deployment workflow.
- AndroidIDE Gradle app and Tamil voice I/O.

Do not describe these future milestones as available features until implemented and tested.
