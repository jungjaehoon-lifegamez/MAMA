# Codex backend: bounded threads and a live comparison with Claude

Owner, 2026-12-20: improve the Codex backend first, on its own branch; run it live again and
check it against Claude, design first. Supports Answer and Report: the backend can change without
the owner's work stopping.

## What was measured

- **Codex, 2026-11-17 to 12-11.** One thread per session, resumed for as long as it exists. The
  smallest turn (a source delta answered `[ack]`) read 270,000–350,000 input tokens; a record
  order 1.1 million over its calls; 75–120 million a weekday, 99% of it cached input.
- **2026-12-11 17:00–20:43.** The login reached its usage limit while compacting the thread. 282
  turns failed in a row. Each was stored as an uncertain delivery, record orders used up their
  attempts (#599), nothing paused and no notice reached the owner.
- **Claude, 2026-12-12 to 12-20.** A session lives while its process does: 30 idle minutes or a
  restart ends it, and the next turn starts new with the `[session_start]` block. 9–23 million
  tokens a day, 5–9 s a turn, no failed turn. Of 15 owner messages that arrived in a different
  session than the one before, 2 leaned on the earlier exchange and both were continued
  correctly; none was misread.

## The live run

No code changes. The daemon runs on Codex with a new thread, and the same measures are read as
for Claude.

1. Keep the 12-10 thread record aside so the run starts a new thread, not that one.
2. With no turn running: back up the config, set the backend and model, load the config on a
   copy first, restart, read the boot log.
3. Read after the first turn, then at each full report: the login's limit, input tokens of
   single-call turns (the thread's size), failures, and the outcomes below.

Stop and return to Claude when any of these holds: a limit error; the limit passes 60% of the
week; a single call reads more than 300,000 tokens; two turns in a row fail.

| Compared | Claude, 12-14 to 12-20 | Read on Codex |
| --- | --- | --- |
| Source delta | 2.9 s, about 60,000 tokens | time, tokens, `[notify]` or `[ack]` on the same kind of message |
| Record order | recorded on the first attempt | first-attempt share, the item revised |
| Full report | 20 s; board pipeline equals the ledger | the same check at 08:00, 13:00 and 18:00 |
| Owner message | 31 s; reads the sheet under the owner's rule | the same question asked again, its evidence and facts |
| After 30 idle minutes | new session, `[session_start]` | the thread goes on; what it costs |

The run gives the thread's growth from empty: how many turns until 100,000 and 200,000 tokens.
That number sets the cap below.

## After the run

- **A. A cap on the thread.** A new thread after 30 idle minutes, as Claude has, or when a call
  read more than a set size, whichever comes first. The new thread starts with `[session_start]`.
- **B. A refused turn is not an uncertain one.** A provider's refusal (usage limit, sign-in) is
  stored as not attempted; deliveries pause until the limit's reset or a probe answers; the owner
  is told once when they pause and once when they resume, and earlier when the limit is nearly
  used. This applies to both backends.

Each is designed after the run, from its numbers, and approved before it is built.
