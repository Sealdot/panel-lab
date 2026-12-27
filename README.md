# Panel Lab

[![Checks](https://github.com/Sealdot/panel-lab/actions/workflows/check.yml/badge.svg)](https://github.com/Sealdot/panel-lab/actions/workflows/check.yml)
[![Node.js 24](https://img.shields.io/badge/Node.js-24-12695b)](https://nodejs.org/)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

**Interview a simulated user at different points in time and trace each answer back to the evidence available that day.**

Panel Lab is a local-first, open-source user research workbench. Build personas from reviewed excerpts, follow their changing memories, and compare interviews before you decide what to test with real participants. The default workflow runs offline without an API key.

**v0.5.0 Research Preview** adds a preview of the interviews and study answers a withdrawal will remove. Existing users should restart the server and refresh open tabs. Custom clients need a `previewToken` for two withdrawal operations. [Read the upgrade guide](docs/RUNNING.md#upgrading-to-v050).

[**Download the 55-second tour (MP4)**](https://raw.githubusercontent.com/Sealdot/panel-lab/main/docs/media/walkthrough.mp4) · [Illustrated guide](docs/TOUR.md) · [Run locally](#run-locally) · [Model setup](docs/RUNNING.md)

[![A fictional product manager recalls a permissions failure on day 4, sees a scoped demo on day 12 and hears about a free alternative on day 15. Her simulated trial score changes from 47 to 86 to 55.](docs/media/replay.gif)](https://raw.githubusercontent.com/Sealdot/panel-lab/main/docs/media/walkthrough.mp4)

*The demo uses fictional data. The screens and condensed answers are translated into English. The current application interface and built-in interview prompts are in Chinese.*

<details>
<summary><strong>Watch the full walkthrough here</strong> · 55 seconds · no sound</summary>

![Panel Lab product tour. Replay three interview dates, inspect the cited memories, run a three-person study and trace a permission barrier back to a transcript.](docs/media/tour.gif)

[Open the animation separately](docs/media/tour.gif) · [Read the step-by-step guide](docs/TOUR.md)

</details>

## What changed Lin’s mind?

Lin manages a team that keeps project rules in sync across several tools. Ask whether she would try automatic sync. The answer depends on when you ask.

| Interview | Evidence in reach | Simulated openness to a trial |
| --- | --- | --- |
| Day 4 | A migration lost her permission settings. She is cautious. | 47 / 100 |
| Day 12 | A colleague shows how to limit sync to one project. She is willing to try it. | 86 / 100 |
| Day 15 | A teammate mentions a free alternative. She wants to compare switching costs. | 55 / 100 |

The day 12 interview cannot cite the free alternative. It also cannot recall the old migration, which has faded below the recall threshold. Open an earlier interview and its original evidence stays intact. These simulation scores cannot predict a purchase.

## Run locally

Use **Node.js 24** with npm. The default mode uses built-in SQLite and needs no dependency installation.

```sh
git clone https://github.com/Sealdot/panel-lab.git
cd panel-lab
node examples/replay.mjs
npm start
```

The [replay script](examples/replay.mjs) checks the three scores and the exact memories available at each checkpoint in a fresh in-memory database. It prints the results in English and leaves your workspace untouched.

Open [Persona Studio](http://127.0.0.1:4317/) for the six sample personas, [Studies](http://127.0.0.1:4317/studies#new) for a group interview, or [Diffusion Lab](http://127.0.0.1:4317/lab) for a separate 500-person simulation.

## From evidence to an interview

1. **Review the source.** Paste de-identified notes or import TXT, Markdown or CSV. Keep the excerpts you can support. When a follow-up contradicts an earlier record, decide which one should guide the current profile.
2. **Choose a day.** The interview captures the profile version, outlook and memories still in reach. A scheduled event has to arrive through a channel the persona follows before it can influence an answer.
3. **Ask about an experience first.** Follow up on a concrete detail, then show a concept. The conversation stays separate from long-term memory. Expand an answer to inspect the records behind it.

![English translation of a day 12 interview. Lin’s answer cites a concern about data leaving the workspace, a team demo and her simulated state.](docs/media/interview.png)

## Compare the evidence across a panel

A study interviews **1–12 personas** individually. Each gets four rounds covering a recent experience, an adaptive follow-up, decision criteria and a final reaction. You can pause, resume and export the findings and transcripts as Markdown.

In the [three-person example](docs/TOUR.md#read-the-report), Chen starts evaluating an API on day 3. On day 10, a repository permission request stalls his trial. A single interest score would hide that sequence. That sequence suggests a field study. **When do real users request access, and how many return after approval?**

Reports and Markdown exports group cited memories and source-backed profile fields by keyword. Each simulated persona counts once per theme. Positive and negative labels describe the configured influence of those records. Neither the counts nor the labels establish how common an attitude is among real users.

## Choose how to run it

| Mode | How it works |
| --- | --- |
| Offline rules | Extracts labeled excerpts, retrieves relevant memories and assembles answers without a model. |
| On-device AI | A local GGUF model can suggest a guide, locate source lines and rephrase evidence-backed drafts. The interface flags fallbacks. |
| Compatible API | After you opt in, a Chat Completions endpoint can process the selected task. Check the provider’s data terms and costs first. |

[Setup, privacy and limits](docs/RUNNING.md) · [CLI and read-only MCP](docs/RUNNING.md#diffusion-lab-cli) · [Contributing](CONTRIBUTING.md) · [Apache 2.0](LICENSE)

**Data boundary.** The server listens on `127.0.0.1`. The local database is unencrypted and the app has no authentication. Use authorized, de-identified material. Exports can contain source excerpts. Keep both the database and exports private.
