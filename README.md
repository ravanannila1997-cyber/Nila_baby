# Nila
One shared AI backend with a Web client and Android client.

## Apps
- `apps/api`: Fastify API and model routing.
- `apps/web`: React + Vite browser client.
- `apps/android`: Expo React Native Android client.

## AI model support
OpenAI-compatible chat completions are supported through local Ollama, Ollama Cloud, a generic compatible endpoint, or Hugging Face router. Local Ollama is the recommended free-to-run option because inference uses your own hardware. Qwen3 and Gemma open-weight models are suitable candidates; check model licences and hardware requirements. Hosted inference may cost money or have quotas: free weights do not mean unlimited free cloud compute. GPT-2 is an older completion model, not a modern chat model; it is listed as a legacy option and needs a separate text-generation adapter before it can be used.

## Run
Requires Node.js 20+ and pnpm 10+. Copy `.env.example` to `.env`, install with `pnpm install`, then run `pnpm dev`. API: `http://localhost:8787`; Web: `http://localhost:5173`. Android: `pnpm dev:android`. For a physical phone set `EXPO_PUBLIC_API_URL` to your computer's LAN IP; Android emulator uses `http://10.0.2.2:8787`.

API routes:
- `GET /health`
- `GET /v1/models` — configured models and current default.
- `PUT /v1/models/default` — set `{ "modelId": "ollama-local:qwen3:4b" }`.
- `GET /v1/conversations` — saved conversation index.
- `POST /v1/conversations` — create a conversation, optionally with a title.
- `GET /v1/conversations/:id` and `DELETE /v1/conversations/:id`.
- `POST /v1/chat` — send `{ "message": "Hello", "conversationId": "...", "model": "ollama-local:qwen3:4b" }`. Both conversationId and model are optional; legacy messages-array requests are still accepted. The response returns conversationId for continuing the same chat.

Conversation history and selected default model are stored in `NILA_DATA_DIR` (default `./data/memory.json`). Back up this file because it contains chat content. The JSON store is suitable for a single backend instance/prototype, not multi-instance production. Add authentication and a database before public deployment. Provider priority is local Ollama, Ollama Cloud, generic endpoint, Hugging Face. Keep secrets in backend environment variables, never client bundles. Before public deployment add authentication, rate limits, persistent storage, monitoring and abuse controls. Image/video generation and phone automation will be separate permissioned modules; sensitive device actions require user confirmation. Hosting is not hard-coded because free-tier limits change.
