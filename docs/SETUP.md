# Setup (phone-only, beginner-friendly)

## 1) Create the database
1. Create a Neon PostgreSQL project.
2. Open its SQL Editor and run the complete `db/schema.sql`.
3. Copy the Neon connection string privately.

## 2) Configure the Netlify backend (runtime secrets)
Import this repository into Netlify. In **Site configuration → Environment variables**, add:
- `NILA_ACCESS_TOKEN`: a long random console password (at least 16 characters).
- `DATABASE_URL`: your Neon connection string.
- `NILA_PROVIDER`: `gemini` (or `anthropic` / `openai_compatible`).
- `NILA_MODEL`: the exact model ID supported by your provider account.
- `GEMINI_API_KEY`: if using Gemini; create the key in Google AI Studio and check current free-tier availability, quotas and terms for your account.
- For alternatives: `ANTHROPIC_API_KEY`, or `NILA_OPENAI_BASE_URL` + `NILA_MODEL` + optional `NILA_OPENAI_API_KEY`.
- Optional GitHub read-only integration: `GITHUB_TOKEN` and `NILA_GITHUB_ALLOWED_REPOS`.

**Important:** GitHub Actions secrets are only injected into GitHub Actions jobs. They are not automatically available to Netlify Functions. To use a key at runtime on Netlify, put it in Netlify Environment Variables. Never put an API key in `public/index.html`, browser JavaScript, or a committed file.

## 3) Deploy and test
1. Deploy from Netlify.
2. Open your Nila site and paste `NILA_ACCESS_TOKEN` into the access-token field.
3. Tap **Status**; it reports configuration only, not a live provider test.
4. Send a small test message. Monitor Netlify function logs without copying secrets into chat.

## GitHub Actions
The repository CI workflow runs unit tests on pushes and pull requests. It does not need your API key and does not deploy secrets to the public site.

## Run tests
Use Node.js 20 or newer:
```sh
npm test
```

## Troubleshooting
- `NILA_ACCESS_TOKEN is not configured`: add it to Netlify runtime environment variables and redeploy.
- `DATABASE_URL is not configured`: add the Neon connection string.
- `provider HTTP 401/403`: check key, model access, project and API restrictions.
- `provider HTTP 429`: quota/rate limit reached; wait or review the provider's current quota.
- `Gemini returned no text`: check model ID, quota, and whether the response was blocked.
- `approval required or expired`: request a new delete-approval token; approvals expire after 10 minutes.

## Current scope
Implemented: private-token auth, provider adapters (Gemini, Anthropic, OpenAI-compatible, offline echo), agent loop, signed sensitive-action approval, memory, queue primitives, evaluation, GitHub allow-list read, and CI tests.

Not yet implemented: AndroidIDE Gradle app, voice, embeddings/semantic retrieval, URL/file learning, Kaggle notebook manager, GitHub write agent, deploy manager, always-on worker, and controlled self-improvement. Queue tasks currently require a worker invocation; they do not execute while a phone is closed. Kaggle notebook execution remains a manual free-notebook workflow rather than a guaranteed API-started GPU service.
