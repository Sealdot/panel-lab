# Running Panel Lab

[Home](../README.md) · [Illustrated study](TOUR.md) · [Contribution guide](../CONTRIBUTING.md)

## Keep workspaces separate

Use Node.js 24 with npm. Run commands from the repository root. `npm start` serves [the app](http://127.0.0.1:4317/) on the IPv4 loopback interface. Stop the process with Ctrl+C. Some Node versions print an experimental SQLite warning.

The default database is `.panel-lab/panel.sqlite`. On macOS or Linux, start an isolated demo on a different port with the following command.

```sh
PANEL_DB=.panel-lab/demo.sqlite PORT=4320 npm start
```

Open [the demo workspace](http://127.0.0.1:4320/). Use `PANEL_DEMO=0` with a **new** database to start without the six Persona Studio examples. Stop all processes using a database before copying or deleting it. The clock advances manually unless you enable daily updates.

## Upgrading to v0.5.0

Stop the old server. Start the new version with Node.js 24 and `npm start`, then refresh any open tabs. If you unpacked the release in a different directory, set `PANEL_DB` to the absolute path of the workspace you want to keep using. A v0.4 workspace needs no manual database migration.

**The two withdrawal actions have different scopes.** Canceling a world event before delivery keeps all interviews. After delivery, each recipient loses interviews from their own first exposure day onward. A recipient who never received the event keeps all interviews. Withdrawing a memory source in Persona Studio clears that persona’s entire interview history, including study answers, even if the message is still pending. Earlier exports and backups remain separate.

### Custom clients

Both actions now require a preview. Send same-origin JSON requests to the local server.

| Action | Fields for `POST /api/studio/withdrawal-preview` | Additional fields for `POST /api/studio` |
| --- | --- | --- |
| World event | `op: "unpublish"`, `revision`, `id` (event ID) | `previewToken`, `confirm` (event source identifier) |
| Persona memory source | `op: "revoke"`, `revision`, `id` (persona ID), `memoryId` | `previewToken` |

1. Read the current `revision` from `GET /api/studio`. Request the preview and show its `people`, `projects` and `totals` to the user.
2. After confirmation, submit the same fields and the additional fields above. Use the exact `previewToken` from the reviewed response. The server checks the affected sessions and answer counts again inside the write transaction.
3. A missing or stale token or an outdated revision returns HTTP 409 without deleting records. New interviews or answers can change the impact even when the revision stays the same. Refresh the revision, request another preview and ask the user to confirm again before submitting.

The separate `withdraw` operation for founding material and the Diffusion Lab experiment engine remain unchanged.

## Choose a model

**Offline rules** are the default. You can import material, inspect memories, run studies and export reports without installing packages or configuring a model. Remove any model configuration from the process environment if you want a rules-only workspace.

### On-device inference

Use a supported prebuilt runtime and a GGUF model you are authorized to use. The lightweight example was tested with [Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF), Q4_K_M. Model weights and the optional runtime are excluded from the repository.

```sh
npm install --no-save --package-lock=false --ignore-scripts node-llama-cpp@3.15.1
npm run start:ai -- /absolute/path/to/model.gguf
```

If exactly one GGUF file is present in `.panel-lab/models/`, run `npm run start:ai` without a path. You can also set `PANEL_GGUF`. Weights load on first use. The runtime processes one request at a time. The local model can select excerpt lines, propose questions and rewrite grounded drafts. Some responses fall back to the original evidence when a rewrite misses a required reference.

### Compatible endpoint

When `PANEL_GGUF` is unset, configure the following environment variables before starting the server. Select model mode in the relevant form and confirm the data scope.

| Variable | Purpose |
| --- | --- |
| `PANEL_AI_URL` | Full Chat Completions endpoint. Use HTTPS, or HTTP on localhost. |
| `PANEL_AI_MODEL` | Model identifier for an endpoint supporting JSON object responses. |
| `PANEL_AI_KEY` | Optional bearer token. Keep it out of source control and screenshots. |

Extraction can transmit the filtered candidate lines **before** the final selection. Guide generation sends the topic. Interview requests can include profile fields, recalled evidence, simulated state, earlier turns and a displayed concept. Provider retention policies and charges apply. Changing the model configuration may require starting a new interview.

## Research boundaries

- Bring only material you have permission to use. Remove identifying details, credentials and outcomes reserved for independent validation. Automated filtering catches only some common patterns.
- Input files must use UTF-8. Allow up to 128,000 bytes per file, 30,000 characters, 80 statements and 400 characters per statement. Model context limits may require a smaller input.
- The interview captures one dated version. Facts persist. Imported experiences and opinions normally have a seven-day half-life starting at ingestion. New questions and displayed concepts stay in that conversation.
- A study allows four successful rounds and at most five attempts per persona. Failed calls consume an attempt. Each requested model-generated guide is a separate call. Closing the page stops future steps. An in-flight request can still finish.
- Deleting a study removes its dedicated sessions. Withdrawing a founding source removes the derived persona and its interviews. Rolling back the latest supplement is available until another profile revision supersedes it. That rollback clears the persona’s interviews. Withdrawing an event clears affected interviews from the first exposure day.
- Withdrawal cannot recall prior exports, backups or copies retained by a provider. Avoid pasting private source text into project titles and questions. The database is unencrypted and intended for one local user. Keep the server off the public internet.

## Diffusion Lab CLI

The [lab](http://127.0.0.1:4317/lab) has a separate synthetic population. Its CLI works with stored simulation runs. It cannot change the personas in Studio.

```sh
node src/cli.js run examples/study.json
node src/cli.js list
# Use the ID printed by the first command if it differs.
RUN=0c4b321af01688388071
node src/cli.js trace "$RUN" 36 network 4
node src/cli.js fork "$RUN" examples/profile-patch.json
node src/cli.js advance "$RUN" 21
node src/cli.js score "$RUN" examples/outcome-demo.json
node src/cli.js show "$RUN"
```

- `trace` accepts a person number from 1 to 500, one of `broadcast`, `direct`, `shuffle` or `network`, and an optional cutoff day.
- `fork` applies a shallow patch and reruns the scenario. Arrays replace their previous values. `advance` can extend the scenario through day 90.
- `score` accepts one outcome set per run. The bundled example is synthetic and marked as a demonstration. It does not establish predictive accuracy.
- `npm run benchmark` reports local rule-engine timing after a warmup.

## Read-only MCP

First save a Diffusion Lab run. Configure an MCP client with the absolute script and database paths below. The web server can stay off.

```json
{
  "mcpServers": {
    "panel-lab": {
      "command": "node",
      "args": ["/absolute/path/panel-lab/src/mcp.js"],
      "env": {
        "PANEL_DB": "/absolute/path/panel-lab/.panel-lab/panel.sqlite"
      }
    }
  }
}
```

| Tool | Input | Result |
| --- | --- | --- |
| `list_runs` | None | Latest 100 saved runs |
| `compare_modes` | `run` | Daily aggregates for all four modes |
| `trace_persona` | `run`, `person`, `day` | One person’s network-mode history through the cutoff |

Use a dedicated database and check how your client handles tool results. The adapter uses standard input and output and provides no write operations.
