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
