# A study you can replay

[Home](../README.md) · [Watch the animation](media/tour.gif) · [Download the 55-second tour (MP4)](https://raw.githubusercontent.com/Sealdot/panel-lab/main/docs/media/walkthrough.mp4) · [Setup and privacy](RUNNING.md)

**Research question** — What might make a product team hesitate to try automatic sync across tools?

This walkthrough uses the fictional sample workspace, offline rules and a fresh database. The interface and built-in prompts are in Chinese. The screenshots show the running application with the visible text translated into English for this guide. The first example illustrates how to import evidence. The rest of the tour follows the built-in software team.

## Start with reviewed excerpts

In [Persona Studio](http://127.0.0.1:4317/), use the document button between the date and the green create button. Try the built-in example, or provide authorized, de-identified text from one participant. Plain text, Markdown and UTF-8 CSV are supported. A CSV can use a `text` column and an optional `participant_id` column.

The example below describes a retail manager. On line 4 a spreadsheet overwrite costs half a day. On line 7 a colleague demonstrates recovery. Select the excerpts to retain, review their type and assign an impact. Link each supported field to its original line. Treat a paraphrase as a research assumption.

![Six fictional excerpts with line references and a draft manager profile. The data loss and recovery experiences have opposite weights.](media/review.png)

When another interview arrives, open the material-backed persona’s profile and append the follow-up under a new source ID. Confirm that the notes concern the same person. For conflicting fields, keep the old value or accept the new one. A retained but rejected statement stays available for review without entering the active interview context.

## Revisit one person on three dates

Return to the first sample persona, Lin Zhiyao. The default sample workspace opens on day 12. The day selector advances the **whole workspace**. Use a separate [demo database](RUNNING.md#keep-workspaces-separate) if you are already using Panel Lab for research.

| Checkpoint | What to inspect |
| --- | --- |
| Day 4 | Open the third tab under the profile and select the day 4 snapshot. Memory M2 describes lost permissions during a migration. |
| Day 12 | Return to the current view. M2 has faded. M5 records concern about external sharing. M6 records the team demo. The day 15 message is pending. |
| Day 15 | Advance three days. Start a fresh interview. M7 introduces a free alternative. The earlier conversation retains its original snapshot. |

![Day 12 in Persona Studio. The center shows Lin’s memories. The right column shows her simulated trial score and an upcoming message.](media/studio.png)

The score comes from a baseline plus weighted memory effects. For a given source, only the strongest effect in each direction counts. The example’s day 12 score is 86 out of 100. It does not mean 86 percent of users would try the product.

## Check an answer

From the selected date, use the green interview button. Ask about a recent experience before showing a proposal. Expand the answer to see which evidence was selected. Here the day 12 answer draws on both the concern and the reassuring demo.

![An interview at day 12 with a simulated reply, its three references, and the frozen profile state.](media/interview.png)

| Reference | Meaning |
| --- | --- |
| `S` | Simulated outlook at interview start |
| `M5`, `M6` | Memories still available to this persona on that date |
| `P_` prefix | A profile field with its basis |
| `X` prefix | A concept introduced by the researcher in this session |

Citations help audit retrieval. A model can still misinterpret a source. Compare a generated answer with the excerpt before relying on it, and quote real participants only from authorized original records.

## Run a panel

Open [a new study](http://127.0.0.1:4317/studies#new). In a fresh workspace, use the example link beside the study design header and select the first three personas. Leave the optional extra keywords empty and keep offline mode to reproduce the example.

1. Generate the guide and edit any leading questions.
2. Start the interviews. Each participant gets a separate snapshot.
3. Inspect the first answer and the follow-up it prompted. The third question asks about decision criteria.
4. The fourth round shows the proposed single-project sync with a recoverable backup. Earlier rounds do not receive that proposal.

![Study setup with the cross-tool sync topic, a final-round concept, three selected personas and an editable guide.](media/setup.png)

## Read the report

The offline example produces **12 answers from 3 personas across 4 themes**. A participant can contribute to more than one theme. Each counts once within a theme even if the same issue comes up in every round.

| Theme | Personas with matching cited evidence |
| --- | ---: |
| Trial and adoption | 3 |
| Access and permissions | 2 |
| Collaboration and migration | 2 |
| Recovery and reliability | 1 |

**Follow the disagreement.** Participant P02, Chen Yu, cites an API announcement in round 1 and a request for extra repository permissions in round 2. The first record is a reason to explore the product. The second is a reason to stop. Click the participant’s name under a theme to inspect the transcript and the original references.

![The report pairs Chen’s positive and negative evidence and shows the underlying records grouped by participant.](media/report.png)

**A useful next step** is to watch developers attempt the integration with their normal permissions. Record when the access request appears, whether they can identify an approver and whether they return after approval. Keep those observations separate from the source material so you can test the hypothesis independently.

## Try a different scenario

Use [World events](http://127.0.0.1:4317/studies#events) to schedule a manually reviewed message. Select two recipients with different channels. Advance the clock, check the actual arrival dates and ask the same question in a new study. A recipient who does not follow that channel may never see the event. The application does not fetch live news.

For a larger, separate experiment, [Diffusion Lab](http://127.0.0.1:4317/lab) compares four information paths across 500 fictional people. The [CLI](RUNNING.md#diffusion-lab-cli) can freeze, branch and replay those experiments.
