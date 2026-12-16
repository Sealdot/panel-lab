# Contributing to Panel Lab

Start with the [illustrated walkthrough](docs/TOUR.md) and [local setup](docs/RUNNING.md). Reproducible failures, small fictional examples, counterexamples and documentation improvements are welcome.

## Before submitting a change

1. Describe the research question and show how to reproduce the issue. Use fictional data only. Never commit a workspace database, private report, API token, participant identifier or screenshot of a real conversation.
2. Add a failing test where possible. Explain how a rule change affects scores and replay. Update the engine version and documentation if the interpretation of an outcome changes.
3. Use Node.js 24 to run `npm test` and `node examples/replay.mjs`. Run `npm start` to inspect interface changes on wide and narrow screens. Check that exports retain the correct source references.
4. Keep assumptions, simulated events and observations distinguishable. New external integrations must be opt-in. For diffusion changes, retain comparisons with no source, no forwarding and shuffled relationships.

## Project map

| Files | Responsibilities |
| --- | --- |
| `src/persona.js`, `src/studio.js`, `src/events.js` | Profiles, recall, daily state and scheduled exposure |
| `src/materials.js`, `src/sources.js` | Source review, provenance, follow-ups and withdrawal |
| `src/draft.js`, `src/on-device.js` | Optional model providers |
| `src/interview.js`, `src/studies.js` | Interview snapshots, follow-ups and study reports |
| `src/engine.js`, `src/store.js` | Diffusion simulation, SQLite storage and replay |
| `src/cli.js`, `src/server.js`, `src/mcp.js` | CLI, loopback HTTP server and read-only tools |
| `web/` | User interface and exports |
| `examples/`, `test/`, `scripts/` | Fictional fixtures, tests and benchmarks |

By contributing, you confirm that you have the right to provide your changes under the project’s [Apache 2.0 license](LICENSE).
