# Nila Open-Source Integration Audit

Date: 2026-12-26
Target repository: ravanannila1997-cyber/Nila_baby
Working branch: research/open-source-integrations

## Current repository facts

The current repository is a JavaScript/Node.js serverless foundation, not the AndroidIDE Gradle application. Its package manifest currently contains only `@neondatabase/serverless`. The deployed architecture uses Netlify Functions, Neon PostgreSQL, a guarded agent loop, memory CRUD/search, a persistent task queue, provider adapters/fallback, evaluation history, and CI tests.

The setup guide explicitly marks these as not yet implemented: AndroidIDE Gradle app, voice, embeddings/semantic retrieval, URL/file learning, Kaggle notebook manager, GitHub write agent, deploy manager, always-on worker, and controlled self-improvement.

**Decision:** do not add Android/Kotlin artifacts to this JavaScript package. Do not add heavyweight inference runtimes or duplicate agent frameworks before measuring the current code and device constraints. No runtime dependency has been changed by this audit.

## Candidate repository assessment

| Repository | License / scope observed | Nila fit | Decision |
|---|---|---|---|
| https://github.com/qhvssonic/kiora | Apache-2.0; experimental Kotlin/JVM Android agent runtime; tools, authorization, sessions, optional speech/embedding adapters | Strong fit for a future native Android Agent Runtime and tool-permission layer | Evaluate when the Android Gradle app exists; not installable in this JS backend |
| https://github.com/llamatik/llamatik | Kotlin Multiplatform on-device AI SDK; LLM inference, agent workflows, memory/RAG, permissions | Strong feature coverage for a future Android client; model/runtime size and API stability need device testing | Candidate for a separate Android spike, not this repository |
| https://github.com/NickMonrad/kernel-ai-assistant | Apache-2.0; complete local-first Android assistant with Room, WorkManager, LiteRT-LM, sqlite-vec, voice and skills | Useful architecture/reference implementation; it is an app, not a drop-in library | Study selected designs; do not merge the whole app |
| https://github.com/soniqo/speech-android | Apache-2.0; Android speech SDK, ONNX-based ASR/TTS/VAD; published Android artifact | Voice pipeline candidate, but the README's listed ASR languages are European languages and do not establish Tamil support | Do not adopt for Tamil voice until Tamil model/language support is verified |
| https://github.com/alphacep/vosk-api | Apache-2.0; offline speech recognition SDK | Possible offline STT option, but the listed supported languages do not establish Tamil support | Do not adopt for Tamil without a verified Tamil model |
 
## Integration boundaries

### Keep in the current JavaScript backend
- Neon PostgreSQL persistence and existing memory/task/evaluation tables.
- Existing guarded agent loop, provider routing/fallback, authentication and approval checks.
- Small JavaScript libraries only when a concrete missing backend capability is identified and tests prove compatibility.

### Add to a future Android Gradle application
- Kotlin agent runtime: compare Kiora and Llamatik in a small isolated proof-of-concept.
- Local data: Room/SQLite FTS5 first; evaluate vector search only after measuring memory/storage.
- Background work: Android WorkManager, with explicit user-visible constraints and battery/network policies.
- Voice: choose STT/TTS only after verifying Tamil and Batticaloa/Tanglish samples, Android API compatibility, model download size, RAM peak and offline behavior.
- Tool execution: app-owned allow-listed tools, least-privilege permissions, user confirmation for sensitive actions, audit trail and bounded execution.

## Acceptance gates before adding any dependency

1. Confirm the package is compatible with the target platform and current build system.
2. Verify the exact license and all transitive/native/model licenses.
3. Check maintenance/activity, release version, security advisories and known limitations.
4. Check APK/AAB size, download size, peak RAM, CPU/battery impact on the target phone.
5. Avoid duplicate agent loops, duplicate memory stores and conflicting persistence layers.
6. Add behind a small adapter/module; do not replace working Nila modules wholesale.
7. Add unit/integration tests and verify CI/build before proposing merge to main.
8. Never commit API keys, database URLs, tokens, private model credentials or user data.

## Recommended order

1. Preserve the existing JavaScript backend; no unnecessary package additions.
2. Build the separate AndroidIDE Gradle shell and connect it to the existing authenticated API.
3. Add local Android memory/search and background task UX with explicit permission controls.
4. Run a small Kiora vs Llamatik agent-runtime spike; choose one only if it cleanly fits.
5. Evaluate Tamil STT/TTS using real Tamil and Tanglish samples before choosing a voice engine.
6. Add embeddings/semantic retrieval only after benchmark tests show lexical FTS5 is insufficient.
7. Add code sandbox, GitHub write operations, self-improvement proposals and deployment only with approval gates and automated tests.

## Status

- [x] Audited the current repository type and declared dependencies.
- [x] Recorded candidate repositories, licenses/scopes and compatibility decisions.
- [x] Created an isolated research branch; main remains unchanged.
- [ ] No external runtime dependency installed yet; the current repository is not the Android Gradle target.
- [ ] Android Gradle project and target-device build are needed before native dependencies can be connected safely.
