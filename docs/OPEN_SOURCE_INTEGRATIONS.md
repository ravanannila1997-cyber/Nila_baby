# Nila open-source integration register

This register is the reviewed starting point for integrating external projects into Nila. It deliberately separates **candidate**, **approved**, and **integrated**: a GitHub repository being listed here does not mean its code is already part of Nila.

## Current repository fit

The current `Nila_baby` codebase is a Node.js 20 / Netlify Functions backend with Neon PostgreSQL. It is not yet the AndroidIDE Gradle application. The existing provider router, memory store, guarded agent loop, permissions, task queue, evaluation engine and GitHub read allow-list should remain the core; external projects should fill specific gaps rather than replace those systems.

## Candidate repositories

| Capability | Upstream repository | Package / integration | Decision |
|---|---|---|---|
| Runtime input and plan validation | [colinhacks/zod](https://github.com/colinhacks/zod) | `zod` npm package; add schemas at API/tool boundaries | Good first candidate; integrate when request and tool schemas are being expanded. |
| Lightweight fuzzy retrieval | [krisk/Fuse](https://github.com/krisk/Fuse) | `fuse.js` npm package; use only for small local candidate lists | Optional. Neon PostgreSQL full-text search remains primary; do not duplicate it without measured benefit. |
| Local/browser ML and embeddings | [huggingface/transformers.js](https://github.com/huggingface/transformers.js) | `@huggingface/transformers`; optional model download/runtime | Defer. Model size, memory, cold-start and Netlify limits need device/server benchmarks first. |
| Offline speech recognition / speech pipeline | [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | Native/mobile SDK integration, not a normal Netlify JS dependency | Android app milestone only. Tamil model availability, licensing and phone performance must be verified before selection. |
| Android background work | [androidx/androidx](https://github.com/androidx/androidx) | AndroidX WorkManager Gradle artifact | Android app milestone only; the current repository has no Android Gradle module. |

## Integration rules

1. Prefer maintained upstream releases and official package registries over copying source files.
2. Check the exact release license, transitive dependencies, security advisories, platform support and maintenance activity before adding a dependency.
3. Pin compatible versions, update the lockfile, and run the complete CI test suite.
4. Do not add heavyweight ML/native dependencies to the serverless backend merely because they are useful on Android.
5. Do not replace the existing permission checks, approval signatures, secret redaction, owner authentication or task bounds with third-party agent frameworks.
6. Keep API keys, database URLs, access tokens and model credentials in server-side secret storage. Never commit them.
7. Integrate each capability behind a small adapter so it can be disabled or replaced without rewriting Nila.

## Status

- Existing Neon serverless driver: already present in `package.json`.
- Zod, Fuse.js, Transformers.js, sherpa-onnx and AndroidX WorkManager: candidates only; not yet added as dependencies or claimed as working features.
- No external repository has been vendored or copied into Nila by this change.
- Next implementation gate: finish the Android Gradle app boundary and define typed API/tool schemas; then add and test Zod. Evaluate Fuse only if real memory-search tests show a gap. Keep Transformers.js and sherpa-onnx out of the serverless bundle.
