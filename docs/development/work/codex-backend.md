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

## What the records already say about the thread

From 2,740 source-delta turns on Codex (2026-11-17 to 12-11); such a turn is one call, so its
input is the thread's size at that moment.

- Size: median 252,000 tokens, a tenth of the turns under 115,000 and a tenth over 400,000.
- A new thread starts at 30,000–47,000 (2026-12-10 18:35, its first turns).
- Codex's own compaction leaves about 100,000 (median of 84 drops) and lets the thread reach
  about 600,000 before the next one, a median of 51 turns and 1.8 hours later.
- From a drop, a turn reads 100,000 again after a median of 7 turns, 150,000 after 18 and
  200,000 after 28.

So a new thread is cheaper than a compacted one, and it needs no compaction call, the call the
usage limit refused on 12-11.

## Design

### A. A cap on the thread

A Codex thread ends, and the next turn opens a new one with `[session_start]`, when either holds:

- the session was idle for the session pool's timeout (30 minutes, as Claude's process is);
- the last call of the previous turn read more than the cap.

| Cap     | New thread about every | Typical size | Against today's 252,000 |
| ------- | ---------------------- | ------------ | ----------------------- |
| 100,000 | 7 turns                | 70,000       | about a quarter         |
| 150,000 | 18 turns               | 95,000       | about two fifths        |
| 200,000 | 28 turns               | 120,000      | about half              |

Proposed: 150,000, a config key with that default. Claude's sessions, cut by idleness alone,
carried the owner's follow-ups in the 15 cases read; 18 turns between cuts is longer than those
sessions often lived. The cut happens between turns, never inside one.

### B. A refused turn is not an uncertain one

- A provider's refusal (usage limit, sign-in) is stored as not attempted, so the input stays
  ready and a record order does not count it (#599 does that part for record orders).
- After a refusal the host opens no turn until the limit's reported reset or a probe answers.
- The owner is told once when deliveries pause and once when they resume, and earlier when the
  reported limit passes a set share. Both backends.

## Built (branch `improve/codex-backend`)

- A: `threadInputTokenCap` and `threadIdleMs` in the Codex driver; `agent.codex_thread_token_cap`
  (default 150,000) and the session pool's 30 minutes in standalone.
- B: `NativeTurnRefusedError` from the Codex driver when `codexErrorInfo` is a usage, spend or
  rate limit or `unauthorized` and nothing ran (the 12-11 rollout recorded all 282 refusals as
  `usage_limit_exceeded`); the runtime's pause and probe; owner notices on pause, resume and at
  80% of a limit window. Claude's driver does not raise the refusal yet: no refused Claude turn
  has been recorded to classify from, so a Claude refusal still parks the input uncertain.
- After a pause, only the latest report runs (owner, 2026-12-20). The scheduler already queues
  no new report while one waits, so one old report waits; at delivery a reminder or full report
  whose hour has passed is skipped and the next tick queues the current hour's. Daily pages are
  kept.

## Check

After A and B are built: the daemon runs on Codex. Done when a weekday's median source-delta turn
reads under 100,000 tokens, the reports and record orders come out as they did on Claude
(table below), and a refused turn made on purpose pauses deliveries and sends one notice.

| Compared              | Claude, 12-14 to 12-20                       | Read on Codex                                                   |
| --------------------- | -------------------------------------------- | --------------------------------------------------------------- |
| Source delta          | 2.9 s, about 60,000 tokens                   | time, tokens, `[notify]` or `[ack]` on the same kind of message |
| Record order          | recorded on the first attempt                | first-attempt share, the item revised                           |
| Full report           | 20 s; board pipeline equals the ledger       | the same check at 08:00, 13:00 and 18:00                        |
| Owner message         | 31 s; reads the sheet under the owner's rule | the same question asked again, its evidence and facts           |
| After 30 idle minutes | new session, `[session_start]`               | the thread goes on; what it costs                               |
