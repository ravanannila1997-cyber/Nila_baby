# Setup (phone only)

1. **Neon**: create a free project at neon.tech. Open its SQL editor and run the contents of `db/schema.sql`. Copy the connection string.
2. **Netlify**: import this GitHub repo. In *Site settings > Environment variables* add:
   - `NILA_ACCESS_TOKEN` : make up a long secret (16+ characters). This is your console password.
   - `DATABASE_URL` : the Neon connection string.
   - Optional AI: `ANTHROPIC_API_KEY`, or `NILA_OPENAI_BASE_URL` + `NILA_MODEL` (+ `NILA_OPENAI_API_KEY`) for any OpenAI-compatible service. With none of these, NILA runs in offline "echo" mode.
   - Optional GitHub: `GITHUB_TOKEN` (fine-grained, read-only) and `NILA_GITHUB_ALLOWED_REPOS` (e.g. `ravanannila1997-cyber/Nila_baby`).
3. Deploy, open your site, paste the token in the box, tap **Status**.
4. Never put these values in GitHub or in chat.

Run tests (any machine with Node 20+): `npm test`

## Troubleshooting
- `NILA_ACCESS_TOKEN is not configured` : add the variable and redeploy.
- `DATABASE_URL is not configured` : memory/tasks need Neon.
- `provider HTTP 401` : the AI key is wrong or expired.
- `unauthorized` : token in the box does not match Netlify.

## Implemented (tested by unit tests unless noted)
Auth, secret redaction, provider adapters, agent loop with approval gate, memory (keyword search + duplicate detection), task queue (retry/backoff/cancel), tools (status, memory, GitHub read), evaluation runner, web console.
Not live-tested: real Neon queries, real AI providers, Netlify deploy (no network in the build environment).

## NOT built yet
Android app (AndroidIDE project), voice, semantic/embedding search, learning module (URL/file ingest), Kaggle/GPU manager, ML training module, GitHub write actions, deployment manager, background worker (tasks run when `tasks.run_next` is called), controlled self-improvement flow.
Kaggle has no official API for starting free GPU notebooks reliably from here; the planned approach is notebook export/import with a manual run step.
