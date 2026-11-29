# Setup (Android-phone friendly)

## 1) Create the database
1. Create a Neon PostgreSQL project.
2. Run the complete `db/schema.sql` in its SQL Editor.
3. Copy the Neon connection string privately.

## 2) Configure Nila's server-side secrets
For this Netlify Functions deployment, open **Netlify → Site configuration → Environment variables**. Add:
- `NILA_ACCESS_TOKEN`: a long random private console password (16+ characters).
- `DATABASE_URL`: your Neon connection string.
- `NILA_PROVIDER=auto`: use the first configured provider and automatically try other configured providers if a request fails.
- `NILA_FALLBACK=true`: allow fallback; set `false` only when debugging a single provider.
- Provider key(s) and model ID(s) from the table below.

| Provider | API key environment variable | Model environment variable |
|---|---|---|
| Gemini | `GEMINI_API_KEY` | `GEMINI_MODEL` |
| Groq | `GROQ_API_KEY` | `GROQ_MODEL` |
| Cerebras | `CEREBRAS_API_KEY` | `CEREBRAS_MODEL` |
| OpenRouter | `OPENROUTER_API_KEY` | `OPENROUTER_MODEL` |
| Hugging Face | `HF_TOKEN` | `HF_MODEL` |
| GitHub Models | `GITHUB_MODELS_TOKEN` | `GITHUB_MODELS_MODEL` |
| Anthropic | `ANTHROPIC_API_KEY` | `ANTHROPIC_MODEL` |
| Ollama | optional `OLLAMA_API_KEY` | `OLLAMA_MODEL` |
| Other OpenAI-compatible | optional `NILA_OPENAI_API_KEY` | `NILA_OPENAI_MODEL` + `NILA_OPENAI_BASE_URL` |

If a provider-specific model variable is blank, the adapter can use `NILA_MODEL` as a shared model fallback. Prefer provider-specific model IDs because model names differ between services.

### How auto/fallback works
- With `NILA_PROVIDER=auto`, Nila picks the first configured provider in its built-in order.
- With `NILA_PROVIDER=groq` (for example), Groq is tried first, then other configured providers.
- If a provider returns an error such as quota/rate-limit or service failure, Nila tries the next configured provider when fallback is enabled.
- A successful response is returned; provider errors are redacted before being included in the final failure message.
- The status tool shows whether environment variables are present; it does not prove the key or model works.

### Free-tier notes
Free access and quota are controlled by each provider and can change. Some services offer free quota, free model IDs, trial credits, or limited account access; others may require payment. For OpenRouter, select a model explicitly marked free in its current model catalog when you want free-only use. Hugging Face Inference Providers may require credits or have limits. GitHub Models access depends on your account and model availability. Nila cannot make a paid model free or guarantee unlimited usage.

Ollama is a local/self-hosted option. On a Netlify-hosted backend, `localhost` means the Netlify function container—not your Android phone. To use phone/local Ollama, Nila's backend needs a reachable private server endpoint; do not expose an unauthenticated model server to the public internet.

**Important:** GitHub Actions Secrets are only injected into GitHub Actions jobs. They are not automatically available to Netlify Functions. For runtime AI calls, put keys in Netlify Environment Variables. Never put API keys in browser HTML/JavaScript, Git commits, or chat messages.

## 3) Deploy and test
1. Save environment variables and redeploy Netlify.
2. Open your Nila site and enter `NILA_ACCESS_TOKEN`.
3. Tap **Status** to check configuration.
4. Send a small test message. Check Netlify function logs without copying secrets.

## GitHub Actions
CI runs unit tests on pushes and pull requests. It does not need provider API keys and does not deploy secrets to the public site.

## Run tests
Use Node.js 20 or newer:
```sh
npm test
```

## Troubleshooting
- `NILA_ACCESS_TOKEN is not configured`: add it to Netlify runtime variables and redeploy.
- `DATABASE_URL is not configured`: add the Neon connection string.
- HTTP 401/403: check API key, model ID, account access, and restrictions.
- HTTP 429: quota/rate limit reached; fallback may switch provider, otherwise wait/check quota.
- All providers failed: check that each provider has its own correct key and model ID; remove invalid keys from fallback chain.
- `approval required or expired`: request a new delete-approval token; approvals expire after 10 minutes.

## Current scope
Implemented: private-token auth, Gemini and multi-provider adapters (Anthropic, OpenAI-compatible services, echo/offline), automatic provider fallback, agent loop, signed sensitive-action approval, memory, queue primitives, evaluation, GitHub allow-list read, and CI tests.

Not yet implemented: AndroidIDE Gradle app, voice, embeddings/semantic retrieval, URL/file learning, Kaggle notebook manager, GitHub write agent, deploy manager, always-on worker, and controlled self-improvement. Queue tasks currently require a worker invocation; they do not execute while a phone is closed. Kaggle notebook execution remains a manual free-notebook workflow rather than a guaranteed API-started GPU service.
