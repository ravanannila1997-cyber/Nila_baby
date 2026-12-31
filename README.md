# Nila
One shared AI backend with Web and Android clients.

## Backend AI model manager and memory
- `GET /v1/models`: list configured models and current default.
- `PUT /v1/models/default`: set global default with `{ "modelId": "ollama-local:qwen3:4b" }`.
- `POST /v1/models/:id/test`: test a configured model (URL-encode the model ID).
- `PUT /v1/conversations/:id/model`: change a conversation's model with `{ "modelId": "provider:model" }`.
- `GET /v1/conversations`, `POST /v1/conversations`, `GET /v1/conversations/:id`, `DELETE /v1/conversations/:id`.
- `POST /v1/chat`: send `{ "message": "Hello", "conversationId": "...", "model": "ollama-local:qwen3:4b" }`. The model and conversation ID are optional. A conversation keeps its selected model unless the request overrides it.
- `GET /v1/memories`: list long-term saved memories.
- `POST /v1/memories`: save `{ "content": "I prefer concise answers", "tags": ["preference"] }`.
- `PUT /v1/memories/:id` and `DELETE /v1/memories/:id`: edit or delete saved memories.
- Chat automatically retrieves up to six keyword-matched saved memories; pass `"useMemory": false` to disable retrieval for a request.

## Run
Requires Node.js 20+ and pnpm 10+. Copy `.env.example` to `.env`, install with `pnpm install`, then run `pnpm dev`. API: `http://localhost:8787`; Web: `http://localhost:5173`. Android: `pnpm dev:android`. For a physical phone set `EXPO_PUBLIC_API_URL` to your computer's LAN IP; Android emulator uses `http://10.0.2.2:8787`.

## Storage and deployment
Conversation history, saved memories, and selected default model are stored in `NILA_DATA_DIR` (default `./data/memory.json`). Back up this file; it contains private chat content. The JSON store is intended for one backend instance/prototype, not multi-instance production. Before public deployment, add authentication, per-user data isolation, rate limits, database-backed storage, monitoring, and abuse controls. Keep provider API keys only in backend environment variables. Free model weights do not guarantee free hosted inference.


## Nila feedback learning
- POST /v1/learning/feedback with a signal: too_short, too_long, too_creative, too_dull, repetitive, needs_variety, or good.
- GET /v1/learning/status shows learning state, recent feedback, and current defaults.
- POST /v1/learning/reset restores starting defaults and clears the feedback log.
- Learning uses explicit feedback only, makes small bounded changes, and does not change model weights. Set learningEnabled:false through PUT /v1/settings/generation to pause it.


## Connected tools (backend-only credentials)
- `GET /v1/tools` reports configured status for GitHub, Supabase, Gemini, Telegram, Ollama, Gmail, Google Calendar and Cloudflare. It never returns secret values.
- `POST /v1/tools/:id/test` checks a configured integration (ids: `github`, `supabase`, `gemini`, `telegram`, `ollama`, `gmail`, `google-calendar`, `cloudflare`).
- Google OAuth: configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` and `NILA_SECRETS_KEY`; authorize using `GET /v1/tools/google/oauth/start` with `x-nila-admin-token`, then Google redirects to the callback. Gmail send and Calendar event creation are available through the confirmation-gated endpoints below.
- Telegram sending: `POST /v1/tools/telegram/send` requires `x-nila-admin-token` and JSON `{ "chatId": "...", "message": "...", "confirmed": true }`.
- Gmail sending: `POST /v1/tools/gmail/send` requires admin token and `{ "to": "person@example.com", "subject": "...", "message": "...", "confirmed": true }`.
- Calendar event creation: `POST /v1/tools/google-calendar/events` requires admin token and `{ "summary": "...", "start": "2027-01-01T10:00:00+05:30", "end": "2027-01-01T11:00:00+05:30", "timeZone": "Asia/Colombo", "confirmed": true }`.
- Gmail and Calendar send/create calls reject requests unless `confirmed:true` is explicitly supplied.
- Mutating/authorization endpoints require `NILA_ADMIN_TOKEN` and the matching `x-nila-admin-token` header. Keep this token in trusted server-side admin tooling only.
- OAuth refresh tokens are encrypted at rest with AES-256-GCM in `NILA_DATA_DIR/integrations.enc.json` (file mode 0600); `NILA_SECRETS_KEY` must be a base64-encoded 32-byte key. Back it up securely. OAuth state is short-lived and held in process memory.
- GitHub, Supabase, Gemini, Telegram, Ollama and Cloudflare credentials are read only from backend environment variables. Do not commit real secrets. Use least-privilege GitHub fine-grained tokens and never use Supabase service-role keys in clients.
- Ollama must be reachable from the backend host; a cloud backend cannot reach a developer laptop's localhost without a secure private network/tunnel.
- This initial layer provides configuration checks and connectivity tests, not full GitHub repo operations, Supabase database actions, Gmail message operations, Calendar event operations, or Cloudflare resource management. Those need scoped adapters and user-confirmation flows.


## Connected Tools dashboard (Web + Android)
Both clients now include a Connected Tools screen backed by the same API:
- Web: select **Connected Tools** in the top navigation.
- Android: select **Tools** in the app header.
- Both call the same `GET /v1/tools` status endpoint and `POST /v1/tools/:id/test` connectivity endpoint.
- The dashboard displays configured / setup-needed status, free-tier notes, and per-provider backend environment setup instructions.
- Use **Connect Google (Gmail + Calendar)** after entering the backend admin token. The token is held only in screen state and is not stored by either client.
- API credentials must be set in the backend deployment's environment variables and must never be entered into the dashboard or committed to Git.
- The Google OAuth callback currently returns a backend JSON confirmation page; after consent, return to the app and tap **Refresh status** to see the connected state.
