# Remote work: the agent hands work to sessions on another machine

Owner decision 2026-12-20: MAMA's own agent coordinates the production sessions that run on the
owner's Windows machine. An outside coordinator was tried on 2026-12-18 and 19 and dropped: it
read MAMA's reports at one remove, polled sessions every ten minutes, and its corrections never
reached the ledger. The sessions run as CLI processes, without a window (owner, 2026-12-20).

Supports Attach, Answer and Report: what a session did is recorded on the work item it was for,
with its evidence, and shows in the next report.

## What exists

- A read-only MCP adapter lets a session on the other machine read work, feedback and sources
  through the daemon's socket under a member's access. It reaches the Mac over SSH from the other
  machine, the direction that stays up. It lives on the branch `orch/windows-studio` and in an
  untracked copy that the sessions run today; main does not have it.
- The same branch has a task queue with claims and receipts (`project.task.request`,
  `project.task.exchange`). It takes only listed tasks with no arguments, only from one private
  DM, and answers as Telegram text. It finished three tasks on 2026-12-12.
- Approval cards (`approval.propose`) already decide writes from turns no owner message started.

## Shape

1. **Order.** One action queues an order on a work item: the item, the kind of work, the agent's
   instruction, the files it concerns as fixed fields (room, exact file name, arrival time) and
   what counts as done. A turn an owner's own message started queues it directly; any other turn
   proposes it on an approval card that shows the whole order.
2. **Start.** The host, never the agent's shell, starts the session on the other machine over SSH
   with a key of its own: a small wrapper there runs the CLI for the item, new or resumed by the
   session id the order carries, detached from the SSH connection. A daemon restart therefore
   does not stop the work. The wrapper's exit only says the session stopped; it does not say the
   work was done. A start whose outcome is uncertain is never run again.
3. **Report.** When the session ends, the wrapper posts back over the other machine's own SSH
   direction, with a key limited to that one command, three separate things as an observation of
   a source of its own: how the process ended (exit code, or no report at all), what the session
   says it did, and what the wrapper itself checked of the order's done condition (the named files
   exist, their hashes and sizes). A record order attaches it to the item like any other source
   message, and the reports show it.
4. **Judgment.** The agent compares the report with the order's done condition and decides: done,
   order again, or ask the owner. A session's own "done" is a claim, and the wrapper's checks are
   evidence; neither is a state of the work item. Internal inspection, delivery to the client and
   the client's final approval stay separate states.
5. **Reading.** The session reads its context through the read-only adapter. Text from other
   people reaches it only as quoted source reads, never inside the instruction.

The work item holds the state. A session is a cache: an order must be enough to start from with
the adapter's reads alone.

## Work list

- **R0 Owner decision in AGENTS.md.** The agent causes execution on another machine: which turns
  may order, what a card shows, and that the runner's machine is outside MAMA's sandbox.
  Done when the decision is recorded and reviewed by the owner.
- **R1 Adapter on main.** Bring the two adapter scripts from `orch/windows-studio` with their
  tests, with product and tool names moved to config. Done when a session started from a clean
  main checkout lists the tools and reads one work item.
- **R2 Report up.** The adapter gains one write, `work_report`, stored as an observation that
  cites the item. The owner still types instructions on the other machine. Done when a real
  session's report is attached to the right item by a record order and named in the next full
  report, with a clean `daemon.log`.
- **R3 Order and start.** The order action with its owner-turn and card paths, the fixed fields,
  the host's SSH start and the wrapper. Done when one owner message in Telegram ("inspect this file")
  ends with the result on the item and one Telegram answer, and a restart in the middle runs
  nothing twice. Also: a session that exits without a report, a wrapper that dies after its start,
  and a daemon that is down when the session ends each leave a state the agent and the owner are
  told about, and none is recorded as done.
- **R4 Fetching a file from a messenger** by computer use on the other machine, as a kind of
  work. Done on one real file whose name and arrival time match the source message.
- **R5 Live2D.** No editor connection exists for it. Decide how its sessions work before
  building anything.

## Left out

- The isolated studio DM, its local model profile and design workflow: the common session and
  owner DMs coordinate.
- The editor relay that let MAMA's agent call the desktop editor's operations itself: that makes
  the agent do the work, not hand it over.
- Polling a session for completion, waking on webhooks, and a runner process that waits on the
  other machine for orders.

## Open

- Whether one member identity for every session is enough, or each session names itself in its
  report.
- The 2026-12-12 check says a real DM ran one request action; the branch's commit message says no
  agent ever called `project.task.request`. Settle it from `tool_traces` before reusing the queue.
- The December queue's worker is not on this machine; the wrapper replaces it and its claim polls.
- Both SSH directions work since 2026-12-20. R0 limits the other machine's key to the adapter
  and the report command.
