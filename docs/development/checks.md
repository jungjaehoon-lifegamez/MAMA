# Check log

One entry per work item: result, evidence, what still fails. 3-5 lines each.

## W0 — 2026-09-25

- Result: met for W0's own check. No owner check (C1–C6) is claimed.
- Evidence (supervisor, outside the sandbox, uncached): root build and typecheck pass; core 112 files/825
  tests, MCP server 13/121 (14 skipped), plugin 11/165, standalone stub 0 tests. The first uncached run
  failed 24 core tests on a half-downloaded embedding model after the reinstall; they pass once the
  model finished downloading.
- Migrations 081–095 applied to a `VACUUM INTO` copy of the dev memory DB: schema 080 → 095, 1,279 decisions
  kept, integrity ok. The original was only read.
- Still open: release/publish jobs would publish the stub standalone if a release tag is pushed. The daemon
  is stopped until the W1 cutover.
  Later state: see [W1 cutover](#w1-cutover) and [current product facts](https://github.com/jungjaehoon-lifegamez/MAMA/blob/e3e17f85b/docs/rebuild/product-facts.md); this is the W0 snapshot, not the current standalone or daemon status.

## W1 slice 3 — 2026-09-25

- Result: one-owner native session, mailbox delivery/intake, eight-action surface, and owner assembly are implemented; no C1 owner-check claim.
- Evidence: standalone build/typecheck/full suite pass (30 files, 59 tests); root lint passes; the focused core mailbox/native/runtime/action/commitment suites pass (9 files, 144 tests).
- Regressions cover changed-payload refusal, restart payload identity, Codex/Claude action parity, Claude MCP repair, scheduled no-op delivery, serialized `owner:runtime` intake, and embedded `work.create`.
- Still open: Telegram gateway and daemon bootstrap remain slices 4–5; real provider/model turns, receipts, daemon logs, Telegram delivery, and C1 are not verified in this sandbox.

## W1 slice 4 — 2026-09-25

- Result: owner-only Telegram text intake, formatted/split delivery, durable response deduplication, and restart recovery are implemented; no C1 owner-check claim.
- Evidence: standalone build, typecheck, full suite (38 files, 74 tests), and root lint pass; gateway-focused suite is 7 files / 14 tests.
- The gateway submits `telegram:<chat-id>:<message-id>` as the mailbox stimulus identity and never invokes a model; the prompt now carries the carried Telegram formatter contract.
- Still open: the supervisor's daemon cutover and live Telegram/model turns, receipts, clean daemon log, and C1 remain unverified in this sandbox.

## W1 slice 5 — 2026-09-25

- Result: foreground daemon bootstrap, reverse shutdown, native-to-Telegram final delivery, isolation setup, no-op tick, and W1 integration check are implemented; no C1 owner-check claim.
- Evidence: standalone build and typecheck pass; the W1 loader fixture and related tests pass (3 files, 8 tests); root lint passes.
- The exact owner-file shape projects to four enabled connectors, warns once for ignored names without values, and derives the Telegram owner from the single positive numeric allowed chat.
- The full standalone run reaches 41 files / 78 tests; 38 files / 74 tests pass, while four existing IPC tests fail before assertions because this sandbox denies Unix-socket listen with EPERM.
- The cutover commands are below; boot code does not wipe `~/.mama`, and logs emit stage/stimulus ids without message content.
- Still open: supervisor-executed cutover, live provider/model/Telegram behavior, restart equivalence, clean installed daemon log, and C1.

## W1 cutover

```sh
launchctl bootout gui/$(id -u)/com.mama.server
pnpm --dir packages/standalone build
pnpm --dir packages/standalone typecheck
sed -i '' -E '/^[[:space:]]*export[[:space:]]+MAMA_TRIGGER_LOOP[^=]*=.*/d;/^[[:space:]]*export[[:space:]]+MAMA_BOARD_RECONCILE=.*/d;/^[[:space:]]*export[[:space:]]+MAMA_RECONCILE_TASK_CONTEXT=.*/d;/^[[:space:]]*export[[:space:]]+MAMA_STAGE2_WORKORDERS=.*/d;/^[[:space:]]*export[[:space:]]+MAMA_TEMPORAL_RECONCILE=.*/d' ~/.mama/start.sh
rm -f ~/.mama/mama-memory.db ~/.mama/mama-memory.db-shm ~/.mama/mama-memory.db-wal ~/.mama/mama-metrics.db ~/.mama/mama-sessions.db ~/.mama/runtime.sock
rm -rf ~/.mama/connectors ~/.mama/runtime ~/.mama/codex-runtime ~/.mama/workspace
rm -f ~/.mama/logs/daemon.log && mkdir -p ~/.mama/logs
# managed Codex home: keep login and settings (auth.json, config.toml, installation_id,
# models_cache.json) and skills/; wipe thread, session and memory state only
(cd ~/.mama/.codex && rm -rf sessions shell_snapshots tmp thread-writer-locks memories \
  state_5.sqlite* thread_history_1.sqlite* memories_1.sqlite* goals_1.sqlite* logs_2.sqlite* queue_1.sqlite*)
test -f ~/.mama/.codex/auth.json
test -f ~/.mama/config.yaml
test -f ~/.mama/connectors.json
test -f ~/.mama/auth.env
test -f ~/.mama/start.sh
test -d ~/.mama/briefs
test -d ~/.mama/.codex/skills
test -d ~/.mama/.empty-plugins
test -f ~/Library/LaunchAgents/com.mama.server.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.mama.server.plist
test "$(launchctl list | awk '$3 == \"com.mama.server\" { print $3 }')" = com.mama.server
for db in ~/.mama/connectors/*/raw.db; do sqlite3 "$db" "SELECT '$(basename "$(dirname "$db")')' AS connector, COUNT(*) AS raw_count FROM raw_items;"; done
sqlite3 ~/.mama/mama-memory.db "SELECT source_connector, COUNT(*) AS indexed_count FROM connector_event_index GROUP BY source_connector ORDER BY source_connector;"
jq -c 'to_entries[] | {connector: .key, poll_cursor: .value}' ~/.mama/connectors/poll-state.json
sqlite3 ~/.mama/mama-memory.db "SELECT stimulus_id, kind, status, attempts FROM mailbox_inputs ORDER BY id;"
sqlite3 ~/.mama/mama-memory.db "SELECT model_run_id, status, model_id, created_at, completed_at FROM model_runs ORDER BY created_at;"
sqlite3 ~/.mama/mama-memory.db "SELECT tool_name, execution_status, failure_code, model_run_id, operation_id FROM tool_traces ORDER BY created_at;"
sqlite3 ~/.mama/mama-memory.db "SELECT commitment_id, current_revision, head_record_id, updated_at FROM commitments ORDER BY task_id;"
jq -c '.entries[] | {key, state, updatedAt, nextChunkIndex, deliveryUncertain}' ~/.mama/runtime/telegram-message-ledger.json
```

## W1 live-run defect corrections — 2026-09-25

- Result: fixed input-sensitive native loop detection, owner `max_turns`/timeout propagation, Kagemusha channel-id mapping, mailbox ACK timing, and hashed source-delta identities.
- Evidence: core loop, mailbox-boundary, standalone config, Kagemusha epoch-ms, source-id, and native-session regressions pass; core/standalone builds and typechecks pass.
- Live cause: Kagemusha timestamps were epoch-ms and the 102-row window was present; bare configured channel ids did not match the namespaced connector key, so all rows were filtered.
- Live cause: native receipt acceptance updated `mailbox_inputs` to `acked` before final delivery; failed native turns now remain claimed/uncertain until reconciliation, while pre-dispatch failures use mailbox retry.
- Still open: full suites are socket-blocked in this sandbox only (`listen EPERM`); no socket workaround or daemon/live rerun was performed.

## W1 source-delta handle correction — 2026-09-25

- Result: source deltas now carry the projected `observationRef` from connector index projection through mailbox payload and rendered stimulus; no C1 owner-check claim.
- Evidence: real connector-runtime fixture with two observations reaches the mailbox and dispatches real `source.read` for both handles; connector and polling tests pass, while socket-backed W1 delivery remains sandbox-blocked by `listen EPERM`.
- Still open: supervisor rerun of the native W1 path and live model/receipt evidence.

## W1 action-contract descriptions — 2026-09-25

- Result: source, work, memory, and graph query input fields now expose concise descriptions with example shapes, including nested fields; no new inputs were added.
- Evidence: core catalog contract test passes all 10 tests and standalone source/work contract tests pass; no C1 owner-check claim.
- Still open: full standalone verification and live model confirmation that the described source handle is selected.

## W1 scheduled producer removal — 2026-09-25

- Result: daemon no longer creates the W1 periodic scheduled no-op or returns a scheduled resource; direct scheduled intake and generic scheduled delivery remain in place.
- Evidence: daemon bootstrap tests pass; the scheduled delivery test remains unchanged but is socket-blocked in this sandbox before its assertions.
- Still open: full standalone/root verification and supervisor confirmation that no scheduled mailbox rows are produced during the live run.

## W1 real-path integration verification — 2026-09-25

- Result: corrected the integration test’s action ledger; no product change was needed.
- Evidence: the real delta payload supplied both observation handles to two real `source.read` dispatches, `work.create` returned a commitment, and all full suites pass: core 113/829, standalone 41/84, MCP 13 files with 121 passed and 14 skipped.
- Cause: the fixture double called `work.create` but never recorded `actionNames.push('work.create')`, so the assertion reported a false stop before creation.
- Still open: live provider/model/Telegram owner evidence and the C1 owner check remain outside this test.

## W1 third live-run recording correction — 2026-09-25

- Result: source-delta policy now records moved work, treats other-system tasks as evidence, admits the owner global/user/connector scopes, and stores bounded final responses in model-run summaries.
- Evidence: focused regressions pass; core 113 files / 831 tests, standalone 41 / 86, MCP 13 files with 121 passed / 14 skipped; build, typecheck, lint, and formatting pass.
- Read-only live state remains unchanged: 12 model runs, one historical scope denial, and one historical graph-visibility denial; the daemon stayed stopped.
- Still open: supervisor rerun of the native W1 path and live provider/model/Telegram receipt and delivery evidence.

## Known flaky (carried from the archive)

- `mama-core tests/knowledge/graph-roundtrip.test.ts` "browses visible edges in bounded pages" failed
  once in a full parallel run (cursor expected null) and passed 3/3 alone; no knowledge code changed.

## Replay Task 1 — 2026-09-25

- Result: external owner policy loading, stable citation standing text, and the owner work contract fields are implemented; no C1 owner-check claim.
- Evidence: absent/present boot logging, exact-byte fingerprint reload, policy-layer ordering, changed-policy thread rotation, and contract traversal pass; root full suite passes 41 standalone files / 96 tests.
- Still open: replay collection, source-time read ceilings, ordered delivery, live connector fence, and real provider/model owner evidence remain in later tasks.

## Replay Task 2 — 2026-09-25

- Result: source event time now reaches decision and assignment projections, history exposes it, readWork filters by it, and replay writes reject missing/future event times with named errors.
- Evidence: commitment read/write focused suites pass 27/27; root full suite passes 113 core files / 833 tests and the standalone replay gate passes before any knowledge write.
- Still open: the active replay ceiling is only exposed as a session fact here; Task 4 must populate it through the replay runtime, and C1/C2 live verification remains open.

## Replay Task 3 — 2026-09-25

- Result: collect-only Kagemusha/Trello import modules, bounded manifest/fence, read-only source DB, pending projection drain, and R2 direct-channel continuity are implemented; no mailbox, model, commitment, or source-delta path is called.
- Evidence: standalone full suite is 44 files / 105 tests; replay tests cover equal-time keyset pages over 5,000 rows, numeric Chatwork mappings, unmapped-row counts, Trello 1,000-plus paging, stable action IDs, read-only opening, and idempotent reruns.
- Read-only real-data dry-run at the recorded fence mapped kakao 3,737/3,737, line 183/183, telegram 59/59, airbnb 0/0, slack 188/188, chatwork 149/149; every origin had zero unmapped rows.
- Still open: the approved import has not been run against MAMA state, and Trello API actions were not fetched; this turn wrote no `~/.mama`, `~/.claude`, or `~/.kagemusha` data.

## Replay Task 4 — 2026-09-25

- Result: the inclusive replay source ceiling now flows from active delivery through native and dynamic IPC/MCP session facts into dispatcher allowances, source readers, raw queries/cursors, graph visibility, provenance, and Task 2 work-write validation.
- Evidence: core full suite is 116 files / 837 tests; standalone full suite is 44 files / 105 tests; regressions cover source/list/read/history, cursor-ceiling mismatch, graph/observation and provenance visibility, native action calls, and dynamic socket facts.
- The standalone Vitest harness uses a single fork because concurrent native SQLite teardown otherwise exits 139 after passing replay tests; the serialized full run exits 0.
- Still open: ordered model replay, real owner/provider turns, receipts/delivery, and C1/C2 remain intentionally outside Tasks 3–4.

## Replay Task 5 — 2026-09-25

- Result: metadata-only source catalog, KST half-day ordering, one delta per connector/channel/window, replay ceiling, 500-ref preflight, append-only ledger, and atomic crash cursor are implemented.
- Evidence: replay catalog/feeder tests cover global and group ordering, source-time occurrence, cursor restart, cap failure before acceptance, and uncertain delivery stop; mailbox cap and source-delta tests pass.
- Files: `packages/standalone/src/replay/{replay-source-catalog,replay-feeder,replay-cursor,replay-ledger}.ts`, `stimulus-delivery.ts`, `packages/mama-core/src/runtime/mailbox.ts`, and their focused tests.
- Still open: the supervisor must run the real provider replay and inspect native receipts/model writes; no `~/.mama` state was written here.

## Replay Task 6 — 2026-09-25

- Result: `mama replay` boots the owner runtime and feeder only, logs `replay collectors: disabled`, leaves the configured live connector set unchanged, and writes every enabled live poll cursor to fence T after settlement; Kagemusha live messages use `(created_at,id)` keyset pages with no 5,000-row limit.
- Evidence: daemon replay isolation, poll-fence, and 5,001-row Kagemusha tests pass; R1/R2/R4/R5 are encoded, and no overlap report or collector-set rewrite is present.
- Files: `packages/standalone/src/cli/commands/{daemon,replay}.ts`, `runtime/connectors.ts`, `connectors/kagemusha/index.ts`, `cli/index.ts`, plus replay/runtime tests.
- Still open: only a supervisor run can prove T→now live polling, Telegram startup, clean daemon log, native receipt, and C1/C2.

## Replay Task 7 — 2026-09-25

- Result: counts-only `verify-september.mjs` checks Kagemusha/raw and Trello coverage, ledger/cursor order, event-time revisions, task-shape fields, and resolvable citations; the collect-only import runner and Trello board/day manifest support the operator path.
- Evidence: the verification fixture passes with zero coverage/order/null-time/unresolvable-citation differences; standalone full suite is 47 files / 117 tests and core full suite is 116 files / 838 tests.
- Read-only dry run at the current Kagemusha fence found T=`1790313098001`, 4,322 mapped source rows, 50 KST half-day windows, 326 message deltas, and zero unmapped rows. Trello API history was not fetched, so final replay deltas are `326 +` the Trello board/window groups shown by replay preflight.
- Still open: import/replay, final counts-only verification, and real owner C1/C2 confirmation remain supervisor work.

## September replay — supervisor runbook (R1–R5)

The implementation writes raw/index data during import only. Replay is the owner runtime plus feeder; it does not start live connectors or Telegram. The current read-only dry run predicts 25 KST daily turns through T=`1790327903001`, 5,670 source observations (4,341 mapped messages, 74 parsed feedback calls, 1,255 Trello rows), and a maximum daily stimulus of 451 refs; the 500-ref ceiling remains sufficient.

1. Stop the launchd daemon before touching the disposable testbed:

   ```sh
   launchctl bootout gui/$(id -u)/com.mama.server
   ```

2. Wipe the same W1 cutover state, keeping credentials/configuration, briefs, skills, and launchd files. The exact keep-list commands are the W1 cutover block above; the destructive portion is:

   ```sh
   rm -f ~/.mama/mama-memory.db ~/.mama/mama-memory.db-shm ~/.mama/mama-memory.db-wal ~/.mama/mama-metrics.db ~/.mama/mama-sessions.db ~/.mama/runtime.sock ~/.mama/report-slots.json
   rm -rf ~/.mama/connectors ~/.mama/runtime ~/.mama/codex-runtime ~/.mama/workspace
   rm -f ~/.mama/logs/daemon.log && mkdir -p ~/.mama/logs
   (cd ~/.mama/.codex && rm -rf sessions shell_snapshots tmp thread-writer-locks memories \
     state_5.sqlite* thread_history_1.sqlite* memories_1.sqlite* goals_1.sqlite* logs_2.sqlite* queue_1.sqlite*)
   ```

   Re-check that `~/.mama/.codex/auth.json`, `config.yaml`, `connectors.json`, `auth.env`, `start.sh`, `briefs/`, `.codex/skills/`, and the launchd plist still exist. Do not print `config.yaml` or credentials.

3. Build and run collect-only import. Supply Trello credentials through the environment; the runner never prints them:

   ```sh
   pnpm --dir packages/standalone build
   TRELLO_API_KEY="$TRELLO_API_KEY" TRELLO_TOKEN="$TRELLO_TOKEN" \
     node scripts/replay/import-september.mjs \
       --mama-db ~/.mama/mama-memory.db \
       --raw-root ~/.mama/connectors \
       --connectors-config ~/.mama/connectors.json \
       --manifest ~/.mama/runtime/september-import-manifest.json
   ```

   The output is counts only, including feedbackRows and unmappedFeedbackRows. Import must leave mailbox, model-run, commitment, tool-trace, and source-delta counts unchanged; it drains raw projection queues and records the exclusive fence T in the manifest.

4. Run replay. This is the only command that opens the owner runtime and feeder; it does not start live connectors or Telegram:

   ```sh
   node packages/standalone/dist/cli/index.js replay
   ```

   Watch progress without exposing contents:

   ```sh
   tail -f ~/.mama/logs/daemon.log | rg 'replay|stimulus'
   jq '{nextWindowStartMs, currentWindow: (.currentWindow.deltas | length)}' ~/.mama/runtime/september-replay-cursor.json
   jq -s 'group_by(.status) | map({status: .[0].status, count: length})' ~/.mama/runtime/september-replay-ledger.jsonl
   ```

5. After a crash, do not delete the cursor or ledger and do not manually re-send a delta. Stop/restart the same replay command; it reuses the deterministic stimulus IDs and waits for already-admitted rows. A `dead` or `uncertain` mailbox/native state stops replay loudly and requires receipt reconciliation before resuming.

6. Finish only after the cursor reaches T and replay exits successfully. The replay command writes T to every currently enabled connector cursor without changing the connector configuration. Then start the normal daemon so live polling covers T→now and Telegram starts normally:

   ```sh
   jq '.nextWindowStartMs' ~/.mama/runtime/september-replay-cursor.json
   jq -c 'to_entries[] | {connector: .key, poll_cursor: .value}' ~/.mama/connectors/poll-state.json
   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.mama.server.plist
   ```

7. Verify counts and order after replay:

   ```sh
   node scripts/replay/verify-september.mjs \
     --kagemusha-db ~/.kagemusha/kagemusha.db \
     --mama-db ~/.mama/mama-memory.db \
     --raw-root ~/.mama/connectors \
     --manifest ~/.mama/runtime/september-import-manifest.json \
     --ledger ~/.mama/runtime/september-replay-ledger.jsonl \
     --cursor ~/.mama/runtime/september-replay-cursor.json \
     --report-slots ~/.mama/report-slots.json \
     --wiki-root "$WIKI_ROOT"
   ```

   Set `WIKI_ROOT` to the configured `vaultPath/wikiDir` root without printing the owner config. The counts-only result now includes board slot count and latest-update days, wiki page count, lesson count, and lesson provenance count.

   A nonzero exit means at least one count or invariant differs. Finally send the real owner Telegram C1/C2 questions, retain the native receipt/daemon log/DB read-back, restart the daemon, and ask both questions again; those live owner checks are not claimed by the automated script.

## Replay Task 8 — 2026-09-25

- Result: carried agent-written board/wiki stores are wired into the owner catalog and viewer; replay now admits one cross-channel KST daily stimulus with bounded message text, current-work digest, feedback observations, and an end-of-window four-record instruction.
- Evidence: the carried report/wiki assertions pass (a one-slot update is `report.publish` with one slot; the new `report.update` duplicate and the unused Obsidian CLI action were removed at review); replay, importer, verification, viewer-record, and native stimulus tests pass; read-only dry run is 25 windows/turns, 5,670 observations, max 451 refs, and 50 accepted/settled ledger entries.
- Verification: `verify-september.mjs` checks message/feedback/Trello coverage, cursor/order/dead/uncertain state, board snapshot/update days, wiki page count, lesson count/provenance, event-time task shape, and citations.
- Still open: the collect-only import/replay and real owner/provider/Telegram receipt run remain supervisor work; no `~/.mama`, `~/.claude`, or `~/.kagemusha` state was written here.

## September replay run log

- 2026-09-25 run 1 stopped at the first accept (feeder compared a mailbox row number with the stimulus
  id; fixed in bef473b37). Run 2 stopped in window 2 because the feeder's 60-second settle deadline
  killed a healthy turn (fixed in 74c1e49f2). The interrupted delivery (mailbox row 17) was marked
  uncertain; its model run made only reads (source.read 18, work.list 2, memory.search 2, graph.query 2,
  no writes), so the row was returned to pending and its native delivery record removed for
  re-delivery (testbed, supervisor, recorded here).

## Replay delta batch reads and native bridge call cap — 2026-09-25

- Result: `source.read` now accepts one `observationRef` or up to 500 `observationRefs`; each batch item keeps bounded content, replay ceiling, grant checks, and a per-ref error.
- Result: the host bridge no longer counts calls or applies the emergency cap; the identical-call signature guard and configured turn timeout remain.
- Evidence: full root suite passed — core 116 files/838 tests, standalone 47/119, MCP 13 files with 121 passed/14 skipped, plugin 11 files/165 tests; typecheck, lint, and format check passed.
- Still open: the stopped replay and live owner/provider turn were not rerun here; no `~/.mama`, `~/.claude`, or `~/.kagemusha` state was written.
- Run 3 stopped at delta 32: 50 refs read one call each, aborted by the core 50-call emergency cap before
  any write (model run: source.read 50, no writes). Fixed with batched source.read and the cap removed;
  row 32 returned to pending for re-delivery (testbed, supervisor).

## W10 — 2026-09-25

- Result: the carried Tasks drawer now loads the archive-compatible task detail path and renders one event-time-ordered History entry per revision, including summary, reasoning, and cited observations.
- Evidence: standalone FULL suite is 52 files / 137 tests, core is 116 / 838, MCP is 13 passed files / 121 passed and 14 skipped tests, plugin is 11 / 165; forced build, typecheck, lint, focused API tests, and the component render test pass.
- Data path: operator tasks request `work.list(history: all)` and add `commitment_id`; drawer detail reads `work.show`, `graph.query(derived_from)`, and bounded `source.read` slices, projecting event-time Created/Updated and source channels/observation ids.
- Still open: supervisor replay/live owner C1/C2 evidence remains outside this viewer change; the model cache remained exactly 561768762 bytes after the full suite.

## Action MCP door moved into standalone — 2026-09-25

- Result: the owner agent's action MCP adapter is standalone's own `src/runtime/action-mcp-server.ts` (built to `dist/runtime/action-mcp-server.js`); standalone no longer depends on `@jungjaehoon/mama-server`. The owner pointed out that the public MCP server (Claude Code development memory) is a separate product unrelated to MAMA OS; the engine carry (03da2c6fd) had pulled it in with the archive.
- Evidence: core 838, standalone 232 (archive handleRequest unit tests carried), mcp-server 121, plugin 165 passed; the built adapter answers `initialize` over stdio; `resolveActionServerPath()` points at standalone's dist for both backends (Claude MCP config and Codex `mcp_servers` read the same file).
- Still open: `packages/mcp-server` and the plugin keep the archive's carried state, in which the public server calls the daemon socket (`~/.mama`) instead of its own `~/.claude` database. That mixes the two data homes and must be fixed before any mcp-server release; it is outside the owner-flow work.
- 2026-09-25 day-window run: stopped after window 4 settled to ship the standalone action MCP door and the
  wiki wording fix (the agent read "publish wiki pages for cases that changed" as "no page changed" on an
  empty wiki). Window 5's turn was interrupted after writes (work.revise 2, work.create 2, memory.save 1);
  mailbox row 5 (claimed/accepted) was returned to pending and its native delivery record removed so the
  whole day is re-delivered; the agent resolves against existing work before writing (testbed, supervisor).
- 2026-09-25 19:31 KST: stopped after window 9 settled because the daemon's Codex home (`~/.mama/.codex`,
  a separate free-plan account) had used 13% → 79% of its 30-day limit in nine windows (~7% per window).
  Window 10's turn had made no action calls; row 10 was returned to pending. Resume after the owner logs
  the daemon's Codex home into an account with headroom.
- 2026-09-25 ~19:55 KST quality check after window 10: task titles follow the owner title format with
  stage and source time; board slots are grounded; 10 lessons come from the owner's own Telegram
  corrections. Two defects: the board file `~/.mama/report-slots.json` was outside the wipe list, so two
  archive-era slots (taskBasis, next_actions) survived; and wiki pages were thin day deltas that replaced
  the page (plus one catch-all page). Fixed: wipe list, and the window/standing instruction asks for one
  page per case rewritten as its whole running history.
- 2026-09-25 ~20:00 KST: owner asked to switch the owner agent to effort max and continue with the
  corrections. Stopped after window 11 settled (row 12 had dispatched but made no action calls; returned to
  pending), set `agent.effort: max`, removed the two archive-era board slots, and resumed with the viewer
  served during replay (3ee5ebfb8) and the cumulative wiki instruction (704b67c03). Windows 1–11 ran at low.
- 2026-09-25 20:30 KST: stopped cleanly after window 12 (max). Resumed with 1b7c603e9 (compact lines),
  ba3f5e7ae (status vocabulary, owner connector-wide read), 17eac0595 (channel names, Trello lines, whole
  messages, in-window duplicate check). The owner asked that the agent fix out-of-contract statuses itself,
  so one owner message was enqueued (mailbox row 13, occurredAt 9/13 00:00 KST) before window 13. Baseline:
  revisions with off-contract (free-text Korean) status touch 29 / 46 / 14 / 2 commitments
  (waiting / in progress / done / merged duplicate).
- 2026-09-25 20:52 KST: window 13 (9/13, max) aborted "without progress" after 5 min of reasoning-only
  activity (Codex completed a reasoning item every ~10 s); replay stopped on the uncertain row as designed.
  The turn had made reads only (report.read 5, graph.query 1, memory.search 1). Fixed in 79f32a954
  (reasoning items refresh the idle timer); row 14 returned to pending; resumed. The owner status
  correction (row 13) had completed: all latest statuses are in the contract (0 off-contract).

## Window pipeline evidence and review — 2026-09-25

- Artifacts (testbed only, business content): `~/.mama/runtime/measurements/2026-09-25/` —
  `window-0902-lines.txt` (mailbox row 2 rendered as compact lines), `hand-simulation-0902.md`
  (supervisor gold proposal, 10 movements, owner confirmation pending), `codex-step-timings.json`
  (per-request time/input/reasoning/output from every replay Codex session),
  `jev-archive-pipeline-0902-{queue.md,plan.json}` (archive `backfill.mjs` run with FROM/TO on 9/2,
  a measurement copy with a metadata shim and an external model cache; not in the repo).
- Numbers: agent record for 9/2 = 9 revisions / 8 items, 3 items for 2 deliverables, 1 wrong project
  tag, 1 stale state, 5 missed movements. Archive Jev run: 144 conversations → 130 after its text
  dedup → 95 chunks; 84 pair verdicts in 1.2 s; 30 chunks attributed in 1.6 s; bands A 10 / B 3 / C 2
  / D 15; the non-deliverable owner work fell to D. Subagent use: every replay session's tool calls
  are `exec` only (0 `spawn_agent`).
- Codex adversarial review of window-pipeline.md (read-only, gpt-5.6-luna max) applied: no verbatim
  port of archive logic that judges in code (first-80 dedup, card propagation, length filters); Jev
  batch failure stops as incomplete; the low band is "unresolved", shown in full and measured for
  promotion; subagent writes checked by trace, not blocked; candidates are the as-of universe; P5
  fixed to three arms on one snapshot with owner-confirmed labels. Added P0 (progressive work.list):
  68 items = 62k characters current / 165k with history per call.

- P0 implemented: `work.list` now exposes overview/items/detail over `knowledge.readWork`, with
  bounded 25/50 pages, filter-bound read-version cursors, four-id detail, basis/history and text
  continuation. Evidence: standalone full suite 67 files / 376 tests; viewer routes now dispatch items/detail.
- P1 implemented: typed Jev client carries configured key/vocabulary paths, retries 429/529 and
  raises ref-bearing incomplete batches; `jev.keyFile` and `jev.vocabFile` default under the owner
  home without logging key contents. Evidence: injected-fetch success/retry/incomplete tests pass.
- P2 implemented: queue generation keeps source identity only, asks Jev for adjacent chunking/relevance/
  candidates/duplicate pairs, uses as-of open+closed work and Trello time/embedding candidates, and
  surfaces missing verdicts with observation refs. Evidence: injected Jev/embedder queue tests pass.
- P3 implemented: replay deltas carry the queue and stimulus renders A/B/C, suspected duplicates and
  unresolved sections with complete KST lines; replay feeder and source-catalog tests pin the payload
  and renderer. Evidence: replay/runtime targeted tests and the full standalone suite pass.
- P4 implemented: standing/window instructions require queue planning, direct `spawn_agent` proposals,
  owner verification/writes, and trace-based child-write checks in `verify-september.mjs`. Live Jev,
  daemon, replay and live subagent trace runs were intentionally not performed under the brief.

## Window pipeline implementation review — 2026-09-25

- Codex implemented P0–P4 in worktree rebuild/window-pipeline (standalone 376 tests). Supervisor review
  fixed: question wording moved back into code as in the archive (the owner vocabulary notes travel as
  state.note; Codex had required note keys the owner file does not have); candidate questions now name
  their candidate (all were identical); adjacent pairs batched per channel and pooled; embeddings cached
  once per window; work candidates narrowed to embedding top-8 plus exact hints; Trello card facts built
  as of the window end (they read later activity) and from the imported action shape (data.card,
  listAfter; none were built); no default 'pending' in the digest; the Jev request body carried the whole
  owner vocabulary as `vocab`, which the API rejected with HTTP 400 — removed (the archive sent model,
  state, questions only).
- Live 9/2 queue (read-only DB, real Jev; `queue-0902-p2.json`): 163 lines in 12 s; all 10 hand-simulation
  movements land in A, B or C. With the archive pair question ("same single work item?") C held 52
  mostly single lines; asking whether B continues A's topic gave A 7 / B 4 / C 17 / unresolved 10.
- P4 additions (relations, provenance, viewer source text, daily journal, Home.md-first wiki, no host
  index) implemented with tests; standalone 378 tests.

## Replay restart on the window pipeline — 2026-09-25 22:40 KST

- Owner decision: stop the running replay (old input, effort max, 27–49 min per window) and restart
  from 9/1 on the merged window pipeline (c57e32bbc) at effort high. Testbed wiped per the runbook
  (measurement artifacts kept), the rebuild wiki folder emptied, import re-run: kagemusha 4,424,
  feedback 75 (2 unmapped), trello 1,290, fence T 1790329110001 (same as before). The 9/1–9/2 windows are
  compared with the hand-simulation gold before continuing.
- 2026-09-25 23:48 KST: window 9/8 stopped on an uncertain row — the stimulus (1.24M characters) exceeded
  the Codex input limit because suspected-duplicate pairs each carried all window refs (fixed in the
  commit after this entry's predecessor, "suspected duplicates carry no window refs"). Windows 9/1–9/7 had
  run at 4–13 min each. Mailbox row 8 (never delivered: the turn failed before any action) was removed
  with its refs, delivery record and seen refs, and the cursor's accepted entry cleared, so the window is
  re-admitted with the new payload (testbed, supervisor). The owner policy gained the [청구] tag rule.
- 2026-09-25 23:55 KST: resume refused by the cursor identity guard — the owner changed the policy file
  ([청구] tag rule), so the policy fingerprint differed. As an owner-made policy change, the cursor's
  policyFingerprint was set to the new file's sha256 (edba0da6… → f7686069…); windows 9/1–9/7 remain
  recorded under the old fingerprint in the ledger history.
- 2026-09-26 00:10 KST: the re-admitted 9/8 row failed with "no rollout found": the rejected turn's thread
  had been saved at thread/start without a rollout. Fixed in 3b39c3f55 (an explicitly rejected first turn
  forgets its thread); the stale registry file was removed and the replay resumed on row 9 (pending,
  one attempt, no action calls).
- 2026-09-26 00:56 KST: one Jev HTTP 500 while building the 9/11 queue stopped the replay as designed
  (incomplete, before admission; nothing to reconcile). The client now retries 500/502/503 like 429/529.
  Windows 9/1–9/10 done; 9/8 15.6 min, 9/9 12.5 min, 9/10 20.9 min.
- 2026-09-26 01:36 KST: stopped cleanly after 9/12 (9/10 20.9 min, 9/11 26.8 min, 9/12 10.5 min) to apply
  7408b73fc (current revision in the digest and candidates, so a window need not re-read every item with
  work.show before writing). Output now goes to ~/.mama/logs/daemon.log, which the viewer's log tab reads
  (config logging.file pointed there; it only fed the viewer and pointed at an unwritten mama.log).
- 2026-09-26 02:05 KST: stopped cleanly after 9/14 (26.2 min; 9/13 1.2 min) to apply 2535bdfae
  (orchestrated windows with child-written lanes, receipts and changedSince read-back; manage.wiki.update;
  human-readable board/wiki without ids). The owner policy's id rule was scoped (board/wiki prose, ids on
  request), so the cursor policy fingerprint moved f7686069 → 48729f27.
- 2026-09-26 02:17 KST: journal audit, 9/1–9/14 against the ledger (revisions grouped by source-event
  day). Every item that moved on a day is named in that day's journal, but the content is gone: 214
  revisions, 0 of the 36 source times in the ledger appear in any journal, 9/10 covers 27 changes in 984
  characters (the archive's 9/10 was 6.4 KB), several items per clause. The ledger has it: each revision's
  latestEvent states who, when and what (average 89 characters), and the items read-back returns it as
  latest_event. Cause: the journal instruction asked only for "what moved per project". The standing text
  and the window instructions now ask for one entry per moved item from latest_event (who, source time,
  what it contained, what is awaited next), never several items in one clause. 9/15 (orchestrated, old
  journal line) is sentence-style but still folds six submissions into one clause. Replay stopped cleanly
  after 9/15 (watcher on the cursor's settled state). 9/1–9/14 are being rewritten by the owner agent from
  work.list asOf=<day end> changedSince=<day start>, source reads capped at the 9/14 end (owner request
  through the mailbox in replay mode, no outbound reply). Still failing: an owner-admin notice seen in raw
  never became work (judgment, not journal).
- 2026-09-26 02:30 KST: the owner agent rewrote 9/1–9/14 in 11 min (three children by date range, main
  reconciled against changedSince). Re-audit: every moved item named on its day (0 missing), ledger
  source times present (35/39), no ids in any body, later dates only as that day's stated deadlines or
  schedules (no future facts); 9/10 now 23 dated entries with actor, files, feedback points and next wait,
  plus a judgment section. Remaining: style differs between children (bold headers vs plain lines, the
  English "unconfirmed" in prose), entries are not time-ordered within a section. Correction of an earlier
  claim: the <place-1> 9/16–9/19 reservation is not in the ledger (13 <place-1> items, none a reservation); like
  the health-insurance notice it is a recording miss in raw, not a journal omission. Replay resumed at 9/16
  on the new journal instruction.
- 2026-09-26 02:53 KST: window 9/16 took 22.3 min on the one-entry journal rule. Split (main rollout
  timestamps): queue 0.5, main listed the whole ledger again 1.0 (two pages, 100k characters, although
  current_work carries every revision), plan and three dispatch messages 3.0, children 3.5–5.5 in
  parallel, main read-back and wiki fixes 3.5, main alone writing the journal ~2.5 (10.9 KB), then board.
  Main context 151k of 258k tokens per call. Changed: the main creates the day's journal with one heading
  per lane before dispatch, each child adds its items' entries under its heading (manage.wiki.update,
  re-read on a version conflict), the main writes only the judgment section and fills entries missing
  from the read-back; and it does not list the whole ledger when current_work already carries it.
- 2026-09-26 03:44 KST: window 9/17 took 24 min (9/16: 22). Children writing their journal entries works
  (9/17: 23/23 items, 16/16 ledger times, no loss from concurrent edits) but lengthened the children
  (6.5–9 min vs 3.5–5.5); dropping the full ledger listing saved 1 min before dispatch. The main's
  post-children phase stayed at 13 min: it re-read pages it had just written (19k–41k characters, three
  times), listed changedSince four times and published the board twice. Code gap: manage.wiki.update
  returned no content version, so any second edit of a page was refused as stale and forced a whole-page
  read (seen on the journal and a project page). It now returns contentVersion, and a stale refusal
  carries the current version and the current text of the sections being edited. 9/18: 24 min, stopped
  at its boundary to apply this.
- 2026-09-26 04:40 KST: windows 9/19 7 min (1 item), 9/20 14 (7), 9/21 19 (12), 9/22 12. Per item 9/21 is
  no faster than 9/17 (23 items, 24 min). The main's rollout shows refused calls, each a 20–60 s round:
  seven in 9/21 alone. Across windows: wiki section not a heading line or not on the page (7; the refusal
  did not name the page's headings, so the agent re-read the page), an unavailable reference (6; the
  agent had dropped the last character of an observation id and the refusal did not say which reference),
  items limit over 50 (2), a channel name passed as the connector (2, left as designed: grants are not
  echoed). The section refusal now lists the page's headings (the heading pattern moved from the schema
  to that check) and the reference refusals name the caller's own kind and id.
- 2026-09-26 05:10 KST: replay complete (25 windows; 9/23 6 min, 9/24 9, 9/25 9). Refused calls in
  9/23–9/25: 3 in total (9/21 alone had 7), and the reference refusal now names the truncated id.
  Journals 9/16–9/25: every moved item present, ledger source times 116/119; 9/15 still has the old
  style (4/17). verify-september: import 4,349/4,349 and Trello 1,290/1,290 with 0 differences, order
  and cursor clean (the one duplicate and one uncertain delivery are the 9/8 incident above), 419
  revisions all with event time, 23 lessons all with derived_from, 233 child writes all tied to a model
  run, 45 wiki pages. Failing: 9 unresolvable citations, all in commitment sourceRefs, all observation
  ids with the last character dropped by the agent; links are checked by core but sourceRefs were stored
  unchecked. work.create/work.revise now refuse a sourceRef that names no observation (the product owns
  the observationRef meaning; core keeps sourceRefs opaque). The 9 stored refs remain in history.
- 2026-09-26 10:16 KST: owner C1/C2 on Telegram against the live daemon (launchd, same Codex thread as
  the replay's end; boot and log clean). C1 "who is working on what" answered in 2 min 50 s from
  work.list (70 open: 27 in progress, 11 review, 32 pending), listing about 15 recently confirmed items;
  33/33 cited commitment and observation ids resolve. Against Kagemusha's open tasks of 9/24–9/25 it
  covers <asset-10> EX/BC/TF, <asset-13>, <asset-11> ST, <asset-8>, <asset-9>, <asset-5> AR/SSR1,
  <asset-7> SSR1/2, <asset-16>; it omits <asset-12> BC and <asset-11> EX submissions (both in the ledger)
  and the lodging items. The 9/21 order-volume notice is not work in the ledger: the 9/21 agent put it in
  the wiki (PROJECT2019 page, journal), Kagemusha made it a task. C2 "how did <asset-1> SSR1 go"
  answered in 56 s: done, client FIX, month-end delivery on 9/17 — matches the 7-revision history; but
  it merged two rounds (the 9/11 side-hair fix is described as the 9/15 second draft), cites the 9/11
  messages for it, and skips the 9/14 feedback round. Answers carry ids in <code>; owner to decide.
- 2026-09-26 10:40 KST: what an owner correction can and cannot change (code and data read). A
  correction lives in one of three places. (1) The session: applies at once, lost at a thread reset —
  9 resets in the last day (every standing-text or policy change and each daemon start). (2) A lesson
  (memory.save kind lesson): durable, but the host never puts lessons into a turn; the agent must search
  for them, and of 41 memory.search calls in the replay only 2 looked for corrections. The standing text
  asks for a lesson only at a replay window's end, not in a chat turn. (3) ~/.mama/owner-policy.md:
  injected into every session as a system layer and part of the session identity, but no action writes
  it — only a person. Kagemusha, by contrast, searches its lessons with each incoming message and injects
  the top 3 (<brain_lessons>, "lessons, not facts") plus a startup summary, and records whether they
  were applied. Of the 23 replay lessons, 6 repeat one correction (feedback PDF → Excel in the existing
  template → the file itself to Telegram): no owner action reads attachments, writes files or sends a
  document, so no correction can make it happen (Kagemusha's agent built scripts for it in its home and
  sends documents). Correctable by the owner once a correction persists: answer scope and stale items
  (C1), listing each feedback round (C2), what counts as work (lodging reservations, admin notices, the
  order-volume notice), journal and board style. Ids in Telegram answers need the standing text changed
  too: it demands ids, and the owner policy is the lower-priority layer.
- 2026-09-26 11:00 KST: why lookups are slow and inaccurate (C1/C2 rollouts; tool results return in
  under 0.3 s, so the gaps are the model). Slow: (1) the live chat continued the replay's Codex thread,
  so every step carried 136k–208k tokens and the first step had no cache hit (14 s); an automatic
  compaction hit mid-turn on a third question (226k → 92k). (2) C1 read the whole ledger in three
  pages (84k characters), then re-read the open items one status at a time (four calls, 25k), because
  status takes one value. (3) Wasted calls: work.list text "<asset-1> SSR1" returned 0 (the title
  is "<asset-1>⑥*SSR*イラスト1"; the filter is a plain substring), graph.query refused kind "work",
  and work.list view=items accepted an ids argument it ignores and returned an unrelated 13k page.
  Inaccurate: (1) the lookup — substring text misses the owner's phrasing (spaces, ⑥, Korean vs
  Japanese names) and memory.search ranked a similarly named other item (<asset-7> SSR1) first.
  (2) C2 called work.show without history, then rebuilt the chronology from provenance fragments and
  merged the 9/11 side-hair fix into the 9/15 second draft although it had read the 9/15 messages; r6
  carried the right evidence. (3) 40 of 70 open items (57%) had no event after 9/18; the ledger has no
  closure for work that went quiet, so a current-work answer must pick and drops real ones.
- 2026-09-26 11:40 KST: owner-reports R1+R2 (Codex implemented, verified outside the sandbox: runtime
  46/46, typecheck clean). The owner-answer line no longer demands commitment/observation handles;
  answers, reports and notifications carry no ids and the reads stay in the traces. The replay-only
  lesson clause became one rule for every turn (save an owner correction as a lesson in that turn;
  replay lessons link the owner observation, live ones carry the host-recorded source message). Live
  proof pending: a Telegram answer without ids and a lesson row from a live correction after the daemon
  picks up the new standing text (new session on the prompt change).
- 2026-09-26 11:20 KST: R1/R2 live (daemon restarted on the new standing text; new Codex thread). Four
  owner turns on Telegram, all without ids: "<asset-2> SSR1" 23 s (was 56 s), its feedback 41 s — now
  in order: 9/11 side-hair feedback, 9/14 PDF (details not in the ledger), second draft, 9/17 FIX; the
  agent read work.show history:"all" this time. "전체보고" 42 s but in chat style; the owner corrected
  it and the agent saved a lesson in that turn (kind lesson, provenance source_message_ref = the
  correction's Telegram message) and resent a report-style version. Still failing: the Korean name
  missed in work.list text again (the agent fell back to "SSR1", 50 rows); the full-report format is
  not known (R5); the board slots are from 9/25 (no live board pass, R4); lesson recall after a reset is
  unbuilt (R3).
- R9 code check: readWork keeps its current default, exposes an internal chain mode, and work.show
  defaults to the compact revision chain while history: all keeps full assignment values.
- Evidence: seven-revision set/clear/withdraw fold, inaccessible judgment summary nulling, and the
  work.show catalog roundtrip pass; knowledge/api suites pass 24 files / 225 tests and core tsc passes.
- Still open: a fresh live owner C2 turn using the new default has not been run in this code-only change.

- 2026-09-26 12:00 KST: owner-reports R9 (Codex implemented; supervisor removed a copied visibility
  query and a wrapper). work.show now returns the revision chain by default — per revision: number,
  operation, event time (null for legacy rows), the status and stage in effect after it (withdraw →
  cancelled), and the revision's summary when its record is visible to the caller; history "all" keeps
  the full values; readWork's own default is unchanged for other callers. Core knowledge+api 225/225,
  typecheck clean. Live proof pending with R8 (one daemon restart for both).

- 2026-09-26 12:30 KST: owner-reports R8. Codex built lexical tokens + embedding cosine with a score
  threshold; measured on the live ledger (109 titles, real e5 embedder) the embedding part did not
  earn its place: every query passed the threshold (total 109; e5 gives unrelated titles ~0.8 cosine),
  a transliterated Korean name ranked a different, similarly named item first (0.654 vs 0.653), a short
  Korean name separated by 0.002, and the first query embedded all items for 80 s (again after every
  restart). The Codex test hid this with a fake embedder that mapped both scripts to one vector.
  Supervisor removed the embedding path: work.list text now ranks by NFKC token overlap plus a
  separator-free containment bonus; an item sharing no token is not a match; rows carry their score.
  status accepts a list (OR); ids outside view=detail is refused. Real-title check: "<asset-1>
  SSR1" and "<task-title-1>" rank their items first; a Korean transliteration shares no token and returns
  nothing, so the agent searches in the title's script (it already translated to katakana in C2 and
  failed only on the space). Standalone api+runtime 134/134, typecheck clean. Tests use synthetic names.
- 2026-09-26 12:15 KST: R8/R9 live (daemon restarted). "<asset-2> SSR1 어떻게 됐지?" 18 s (C2 was 56 s):
  the Korean query shared only "SSR1" (tied rows), the agent picked the item from them and read
  view=detail — FIX, month-end on 9/17 13:56, assignee, due 9/30. "어떤 피드백?" 18 s: internal review
  points, the client's side-hair note with its proposed mesh fix, the resubmission and FIX, and the 9/14
  PDF whose items are not in the ledger — in order, no merged rounds. No ids. Two refusals the agent fixed
  in one step (text_limit over 2000; a memory.save scope outside its access). The answer used Markdown
  bold although TELEGRAM_FORMAT_GUIDE is in the standing text; the owner corrected it and a lesson was
  saved in that turn (R2 working). R3 is what makes such a lesson reach the next session.
- 2026-09-26 12:35 KST: owner asked the agent to download and read the 9/14 feedback PDF; it could not.
  The file was a Chatwork attachment in the feedback message itself (9/14 15:28,
  [download:<file id>] <customer-A>\_<file-1>.zip); Kagemusha's forward_feedback got the raw body
  with that tag and forwarded the ZIP. MAMA lost the tag: the replay imported Kagemusha's
  channel_messages text (tags stripped) — 0 of 156 Chatwork raw items carry a download tag — so the
  agent concluded "the Chatwork message has no file" (false), looked on Trello instead, tried the Trello
  attachment URL with Codex's built-in web tool without auth (Internal Error), and asked the owner to
  upload it. Even with the id it has no download action and no shell. Kagemusha itself failed the same
  way on 9/14 until the owner corrected it and it gained chatwork_file_download. Fix belongs to R6:
  the attachment descriptor must survive import and live collection (Chatwork download tags from the raw
  body, Slack file ids), then the download action, the shell to open the ZIP/PDF, and the file send.
- 2026-09-26 12:50 KST: owner-reports R3 (Codex implemented; supervisor removed a dead empty-scope
  guard). Core recall and memory.search take `kind`, applied in the vector and FTS candidate queries
  before the limit; vector hits keep their stored kind (they were all stamped "decision"). Each owner
  turn now recalls up to three lessons under the owner scopes with the stimulus text and appends a
  <lessons> block ("Use these as lessons, not facts; verify current state with tools.", Kagemusha's
  sentence); the first turn of a new native thread also gets the top three for startup lessons, from
  an explicit runner signal. Core 525/525 (memory, knowledge, api, runtime), standalone 138/138,
  typechecks clean. Live proof pending: restart, then ask for a full report — the report-format and
  Telegram-formatting lessons must show in the stimulus and be followed.
- 2026-09-26 12:47 KST: R3 live (restart → new thread). "전체보고해줘": the stimulus carried two <lessons>
  blocks — startup (three feedback-translation lessons) and the turn's own, whose first line was the
  owner's 11:18 correction "전체 보고는 대화체가 아니라 간결한 보고서 형식". The answer came in report
  form (title, 우선 확인, 결정·확인 요청), Telegram <b> tags, no Markdown, no ids, and the agent
  republished the four board slots first (the board was stale since 9/25). 74 s, most of it reading the
  ledger in pages. The Markdown lesson was not among the three recalled but the answer complied. Still
  missing: Kagemusha's five-part full-report format and schedule (R5).

- 2026-09-26 13:40 KST: owner-reports R6 part 1 (Codex implemented; supervisor kept non-ASCII file
  names readable — the sanitizer turned a Japanese name into underscores — and set the owner chat in the
  testbed config). New owner actions: source.attachment.list (Chatwork: the room's file list matched by
  the stored file ids, the message id, or upload time within 5 min of the message; Slack: file ids from
  metadata or `(slack_file:<id>)` markers), source.attachment.download (the file must belong to that
  room; saved under the workspace files/<connector>/<room>/), deliver.telegram.file (owner chat from the
  new required config telegram.owner_chat_id, which must be in allowed_chats; path under workspace
  files, no symlink, regular file, ≤ 50 MB, idempotent per operation). Live Chatwork and Slack collection
  now keep file ids in metadata. Standalone 213/213, typecheck clean. Live proof pending with part 2
  (shell), on the 9/14 feedback ZIP.
- 2026-09-26: owner-reports R6 part 2 implements the owner decision: optional core `shellTool` defaults off; the owner native-session passes true through runtime-process and the app-server driver, including its native subagents and replay turns.
  AGENTS.md records the exception; one standing-prompt line keeps requested file work inside the workspace and source reads, records and delivery on MAMA actions. `unified_exec=false`, workspace-write, per-thread approvals never, declined escalation and network policy are unchanged.
  Regression evidence: 5 core config/driver tests and 19 standalone native-session/prompt tests pass; both requested package typechecks pass. Core was compiled first because standalone consumes its dist exports.
  Requested runtime suites: core 171 passed, 44 failed plus 3 setup-blocked suites (21 tests not run); standalone 48 passed, 5 failed. Socket `listen EPERM` caused the failures; core IPC teardown also tried `close` on its uninitialized server. Logs: `/private/tmp/mama-r6-{core,standalone}-runtime.log`.
  Still unverified: the live feedback ZIP/PDF to Excel delivery owner turn; no daemon restart or commit. MCP decision save was blocked because the tool requires approval while this session's approval policy is never.
- 2026-09-26 13:40 KST: R6 live, first try. "9/14 <asset-2> SSR1 피드백 첨부 받아서 … 엑셀로 보내줘": lessons
  injected; the agent found the 9/14 message and called source.attachment.list — success, but files []
  — then checked the workspace with the new shell and told the owner to upload the file. Cause
  (measured with the MAMA Chatwork token): GET /rooms/{room}/files returns the room's 100 oldest files
  (2020–2021 in this room), so a recent attachment never matches; ?account_id=<uploader> returns that
  uploader's files including the 9/14 ZIP (upload 15:28:54, message 15:28:56 — the time window is right),
  and GET /rooms/{room}/files/{id} returns it directly. Fix in progress: known ids by direct GET,
  otherwise the uploader-filtered list (account id from metadata, or the room members by exact name).
- 2026-09-26: R6 attachment lookup fix (Attach): known Chatwork file ids and download membership checks now use room-scoped direct GETs; 404s surface as errors.
  Without file ids, list only with the uploader account id from observation metadata or exact room-member name; report an unmatched author explicitly. Match by message id or the existing five-minute upload window when the file omits message id.
  Synthetic fake-fetch evidence: all 28 attachment action/Chatwork tests pass, covering direct reads, filtered lists, member resolution, errors, downloads, and no unfiltered file listing; standalone typecheck and ESLint on all five changed TypeScript files pass.
  Requested connectors/API run: 141 passed, 14 failed across viewer-archive-routes, viewer-records, and viewer-server because sandbox socket binding raises `listen EPERM 127.0.0.1`. Live owner-turn verification remains pending; no daemon restart or commit.
- 2026-09-26 14:00 KST: R6 live, end to end (after the Chatwork lookup fix). Same owner request: the
  agent listed the 9/14 message's attachments (the uploader-filtered list found
  <customer-A>\_<file-1>.zip), downloaded it into the workspace (0.7 s), unzipped it with the shell (two
  1-page PDFs), rendered the target PDF to PNG with sips and read it with its image viewer, wrote an
  .xlsx, and sent it with deliver.telegram.file (Telegram message 4171, 3.2 KB). About 3 min, no ids,
  daemon.log clean. Gaps: the sandbox's python3 has no openpyxl/PyMuPDF (the host's Homebrew python
  has both), so the agent hand-wrote the xlsx XML; the "existing Excel format" is only a lesson — MAMA
  holds no template file — so layout fidelity is the owner's call.
- 2026-09-26: R6 owner Telegram intake (Attach/Answer): all eight media kinds now download into the owner's shared workspace files/telegram; Unicode-safe names, file-only text, per-file errors and readable stimulus descriptors preserve the original request.
  Enforce the Bot API 20 MB limit on message/getFile metadata and streamed bytes; reuse safeFileName and retain caption formatting. Fake-bot coverage includes documents, largest photos, other media names, failures, dedupe and sanitization (22 passing tests).
  Exact reader cause: app-server inherits daemon PATH but isolates HOME; macOS login zsh runs /etc/zprofile path_helper, selecting system Python before Homebrew, while isolated HOME hides the host user site. Owner-only shell_environment_policy.set.PATH plus allow_login_shell=false fixes resolution; core defaults, isolated HOME, workspace-write, approvals never and network policy remain unchanged.
  Evidence: standalone gateways/runtime 87 passed, 5 socket-listen EPERM failures; standalone tsc --noEmit and changed-file ESLint pass; core config/driver 6 passed and core tsc passed; adjacent attachment/daemon suites 17 passed. Isolated-HOME non-login shell imported openpyxl/fitz/pdfplumber/PIL and round-tripped XLSX/PDF. Logs: /private/tmp/mama-telegram-{suites,typecheck,eslint,adjacent}.log and /private/tmp/mama-shell-green.log.
  Still unverified: a live Telegram attachment owner turn after deployment; no daemon restart or commit. MAMA MCP decision save was blocked because the tool requires approval and this session's approval policy is never.
- 2026-09-26 14:30 KST: owner files end to end (0d83e7990 live). The owner sent an existing translation
  workbook (782 KB) with a caption; it was downloaded into files/telegram and listed in the stimulus with
  path, name and size. The shell's python3 now loads openpyxl and PyMuPDF (Codex config: host PATH set,
  allow_login_shell false). The first answer re-translated the sent workbook's own asset — the restart
  had opened a new thread and the previous Kings Cross request was gone. After the owner's correction
  (saved as a lesson in that turn), the agent read the template's widths and merges, rendered the Kings
  Cross PDF with PyMuPDF, built the workbook in that style and sent it (6.6 KB), and revised the work
  item — about 2.7 min, no ids. Gap: a new thread carries no recent owner turns (Kagemusha passes the last
  turns as <이전 대화>); add it with R7.
- 2026-09-26: R10(a), Answer/Attach: daemon boot and stdio MCP now share runtime/session-credential.ts; the reader uses runtime/session-credential under the configured home, freshly on each request, without a second environment/config field.
  Evidence: filesystem tests pass for replacement, deletion, empty credentials and rejection of the legacy root path; added in-process JSON-lines → real socket-client tests for Claude daemon boot tools/list + work.create/read-back and credential rotation/revocation.
  Standalone CLI/runtime/replay: 86 passed, 7 failed exclusively at sandbox listen EPERM (2 new integration cases, 5 existing cases); tsc --noEmit and changed-file ESLint pass. Results: /private/tmp/mama-r10-tests.json, /private/tmp/mama-r10-{typecheck,eslint}.log.
  Still unverified: socket authentication assertions cannot run past listen in this sandbox; no live owner turn or daemon restart. Required MAMA MCP decision save was blocked by approval policy never. Production code across (a)/(c): +43/-37 lines, excluding tests.
- 2026-09-26: R10(c), Answer/Report: replay window and source-read instructions now defer action names and native dispatch to the standing prompt; Claude uses Read for images/PDFs and Bash/python for spreadsheets/archives, while Codex keeps its shell/python and direct subagent guidance.
  Evidence: both backend prompt tests pass through real replay stimulus assembly and compare every mentioned host action with tools/list exposure, including Claude CLI name normalization; Claude text has no spawn_agent/wait_agent requirement.
  Preserved the interactive-owner-only administration boundary while removing nonexistent action names from its text; delegation, journal ownership, receipts and read-back requirements remain explicit.
  Still unverified: live Claude answer/file delivery and R10(b), (d), (e), (f); this run implements only (a)/(c), without committing or deploying.
- 2026-09-26 15:35 KST: MCP vs CLI for the Claude backend, measured (claude -p, sonnet, project settings
  only, empty plugins, read-only owner questions against the live daemon, 2 runs each). Baseline context
  per request: MCP with every schema upfront ~28.5k tokens (built-in tools off also removed tool search),
  CLI (Bash + a prototype `mama-act` over the daemon socket) ~14.0k, MCP with deferred tool search ~10.7k.
  Real questions (one asset's progress and feedback history; one client's open work with assignees), mean context tokens / turns /
  seconds / list cost: CLI 62k·86k / 3·5 / 19·28 / $0.08; MCP upfront 108k·63k / 3·2 / 19·22 / $0.10;
  MCP deferred 69k·40k / 4·3 / 24·21 / $0.075. All answers correct and near-identical. Time and accuracy do
  not separate the three; the only real difference is schema tokens, which deferred loading removes. The
  literature's "CLI 100% vs MCP 72%" compared a remote 43-tool GitHub MCP whose failures were network
  timeouts — not our local bridge. Codex's managed config has tool_search = false; its 19 dynamic tool
  schemas are ~42k characters per session. Small sample (n=2), read-only questions.
- 2026-09-26 15:55 KST: architecture decision recorded (owner-reports.md, MAMA decision
  owner_runtime_harness_and_entry): backend CLIs keep their harness; one thin common host owns intake, push,
  delivery, queue/recovery, per-turn context and records; MCP is the single tool entry for all backends
  (Codex dynamicTools to move), turn attribution once in the daemon; push stays per-CLI session protocol.
  Next: measure Codex over MCP vs dynamicTools before switching.
- 2026-09-26 16:10 KST: Claude subagent identity for MCP calls, verified (claude 2.1.282, project-settings
  PreToolUse hook on mcp**mama**.\*, one parent call plus one Agent-spawned child call to work.list). The
  parent's hook input had no agent fields; the child's carried agent_id and agent_type; both carried a
  distinct tool_use_id and the session id. So the host can attribute Claude calls per child: the hook can
  pass the caller (session, agent id, tool_use_id) into the call (PreToolUse may return an updated input)
  for the MCP bridge to strip and forward as session facts. Fallback not needed.
- 2026-09-26 16:45 KST: Codex over MCP vs app-server dynamicTools, measured (same MAMA driver, gpt-6-luna
  high, shell off, fresh codex home per run, same instructions and read-only questions, 2 runs each). Mean
  seconds / model tool calls / actions / input tokens: dynamicTools q1 19.9 / 2 / 2 / 55k, q2 21.8 / 1 / 1 /
  33k; MCP q1 36.3 / 4.5 / 2.5 / 104k, q2 31.9 / 4 / 2 / 81k. All answers correct. Cause: in code mode the MCP
  tools are not in the visible function list, so the model spent 1–3 exec calls listing ALL_TOOLS to find
  mcp**mama**\* names before calling; dynamicTools are exposed as tools.work_list from the start. No run
  batched several actions in one exec. Findings on the way: the driver deliberately drops an MCP server named
  "mama", and Codex MCP tools need default_tools_approval_mode "approve" under approval never. Verdict:
  Codex keeps dynamicTools (faster, half the tokens, more model-friendly), which also carries the child
  thread id; Claude uses MCP with hook-supplied subagent identity. Parity is the host contract plus one
  conformance test, as recorded at 16:10.
- 2026-09-26: R10(b), Answer/Attach: Claude owner boot installs a project PreToolUse caller hook; standalone MCP strips the reserved input and carries identity over IPC to the active native turn. Shared child-run creation issues access and records separate receipts; Claude drains calls and settles children with the parent, while Codex retains native child events and dynamicTools.
  Evidence: official hook reference and installed Claude Code 2.1.282 confirm hookSpecificOutput.updatedInput; hook/client tests and real-DB conformance cover parent source/channel/tool identity, concurrent child writes, distinct model runs/parent links and failed parent settlement. Review found cross-turn background attribution; its regression failed first, then passed with native launch/resume ownership binding and in-flight drain checks.
  Requested suites: core runtime/api 274 passed, 44 failed at sandbox listen EPERM; standalone runtime/cli/api 150 passed, 22 failed at listen EPERM. Both requested tsc commands, changed-file ESLint and git diff --check pass; JSON results are /private/tmp/r10-b-{core,standalone}-tests-final.json. Temporary HOME uses the existing model cache; without it, the initial core run had 16 additional embedding-cache failures, resolved by the cache fixture alone. Current Claude resumes through SendMessage.to (official subagent reference); tests cover native ID and observed launch-name addressing.
  Still unverified: this implementation's live hook-to-MCP/socket round trip, live launch/resume ordering and owner answer/delivery; socket assertions cannot get past sandbox listen. No daemon restart or commit. MAMA MCP decision recording was attempted but refused by approval policy never; the architecture decision is recorded in owner-reports.md. Production source: +362/-44 lines.
- 2026-09-26 17:00 KST: Claude caller delivery, verified end to end at the MCP boundary (logging proxy in
  front of the action MCP server). A PreToolUse hook returning hookSpecificOutput {hookEventName
  "PreToolUse", permissionDecision "allow", updatedInput <input + \_mama_caller>} changes what the server
  receives: tools/call arguments carried \_mama_caller with session_id and tool_use_id for the parent call
  and additionally agent_id and agent_type for the subagent's call. Claude Code also sends
  \_meta {"claudecode/toolUseId": <tool_use_id>} on every tools/call. The current bridge rejects the extra
  field ("input.\_mama_caller is not an allowed property"), which is what R10 (b) changes: strip it and
  forward it as session facts.
- 2026-09-26 17:25 KST: R10 (b) supervisor check outside the sandbox: core runtime+api 318/318, standalone
  runtime+cli+api 172/172, typechecks clean. Live path with the built hook and bridge against the restarted
  daemon (Codex backend): a bench Claude's parent and subagent calls arrived with \_\_mama_caller (the hook's
  updatedInput applies without a permission decision), the bridge stripped it and forwarded the caller, and
  the daemon refused both with "Native caller attribution requires the Claude owner session" — a process
  that is not the owner session cannot write unattributed. Successful attribution needs the Claude backend
  live (R10 f).

- 2026-09-26: R10(d), Answer/Learn: replaced the SessionPool guess with shared prepareSessionContent/preparePrompt callbacks, invoked after each native driver settles its real session and before input dispatch; normal Codex resumption carries no startup block.
  Evidence: core session-context 5/5 covers first start, continuation, Claude death, policy replacement, explicit reset, failed assembly and death during assembly; Codex protocol suite 127/127 covers durable resume, missing rollout replacement and startup failure before dispatch.
  Requested core runtime suite: 182 passed, 44 failed at socket listen EPERM; 21 tests were blocked in 3 suite setups by the same EPERM, with an ipc-actions teardown close error after failed setup. Both package tsc --noEmit checks pass.
  Isolation settings and native tool boundaries are unchanged. Live installed-CLI owner turns and daemon.log/DB/Telegram read-back remain unverified; this run neither deploys nor commits.
- 2026-09-26: R7, Answer/Learn: new sessions prepend at most 5 owner exchanges, oldest first, with the full rendered block below 6000 characters; mailbox input and native result are joined only through retained Telegram delivered receipts (latest 20 candidates, existing 7-day receipt retention), excluding the current input and other principals.
  Replay finalization resets the native session for either backend after reaching the import fence, before live cursor finalization and daemon.stop; the SessionPool route is dropped while durable mailbox, transport, wiki, report and lesson records are retained.
  Evidence: recent-exchange tests 3/3 and replay-finalization tests 2/2 pass; requested standalone runtime/cli/replay/gateways suite: 136 passed, 8 socket listen EPERM failures. Changed-file ESLint passes; production diff including the new renderer: +289/-64 lines. Logs: /private/tmp/mama-r7-{core-tests,standalone-tests,codex-full,core-tsc,standalone-tsc,eslint}.log.
  Still unverified: a real replay-to-live owner exchange on each installed backend. Required MAMA MCP decision save was attempted but refused because it requires approval and this session uses approval policy never; no replacement memory store was written.
- 2026-09-26 17:55 KST: R7/R10 (d) supervisor check outside the sandbox: core runtime 247/247,
  standalone runtime+cli+replay+gateways+agent+integration 272/272, typechecks clean. Live proof pending
  with the next daemon restart (new thread: startup lessons + recent owner exchanges in the first stimulus).
- 2026-09-26: R10(e), Answer/Attach/shared engine: owner Codex enables live web search through an opt-in (core default output unchanged); owner Claude replaces bypass with dontAsk, required sandboxed Bash and workspace Edit/Write permissions, preserving caller hooks and isolation flags.
  Evidence: 21 focused tests pass, including emitted CLI args, configured outside-path denial and stale local grants; installed Claude 2.1.282 help lists dontAsk, and sandbox status reports enabled=true, strictMode=true, filesystemPolicy=strict, autoAllowBashIfSandboxed=true from the generated project settings.
  Requested suites: core runtime 184 passed, 44 listen EPERM failures and 21 tests blocked by 3 failed setups (plus ipc-actions teardown close error); standalone runtime/cli/agent 199 passed, 8 listen EPERM failures. Both requested tsc checks and changed-file ESLint pass. Logs: /private/tmp/r10-{core-runtime,standalone-suite,core-tsc,standalone-tsc,eslint}.log.
  Still unverified: real CLI outside/symlink writes, temp-path enforcement, subagent inheritance and web calls; no live owner turn or service restart. MAMA decision search/save was refused by approval policy never. Production diff: +88/-7 lines. No commit; R10(f) remains open.
- 2026-09-26 18:20 KST: R10 (e) live check of the Claude boundary (claude 2.1.282, --permission-mode dontAsk,
  --setting-sources project). First probe of the generated config: Write inside the workspace was denied —
  project-settings permissions were not applied at all to these non-interactive runs (bare "WebFetch"
  allowed via --allowedTools worked; the same rule in settings did not), and Edit(/**) anchors at the
  settings file's folder anyway. Bash sandbox from the same settings did apply (write to a home path:
  "operation not permitted"; /tmp writes are allowed by the sandbox by default, so the first "outside"
  probe under /tmp was not a real outside). A bare Write rule allowed writes anywhere. Supervisor fix: the
  rules go on the CLI as --allowedTools [Read, Glob, Grep, Edit(//<workspace>/**), Bash, WebFetch,
  WebSearch, mcp**mama**\*, Agent]; the host-owned settings keep only hooks, sandbox and env. Final probe:
  Write inside allowed / outside denied, Bash inside allowed / outside denied, WebFetch allowed, python
  openpyxl+PyMuPDF load. Codex: web search on for the owner runtime (core default off).
- 2026-09-26 18:40 KST: R10 (f) live owner turns on the Claude backend (claude-sonnet-5). Result: the file
  flow and the correction flow work. Five owner turns: a repeat of the earlier translation request was
  recognised from the carried exchanges; "find the first feedback" ran work.show → memory provenance →
  source.read → attachment list/download → Read of the image → Bash/openpyxl → deliver.telegram.file and
  answered with the right dates, sender and resubmission (about 85 s, 17 tools). The owner correction
  "the Excel style differs" was redone (v2 read back by the supervisor: column widths, fills, header row
  and row heights match the reference; row 2–3 font colours, header borders and centre alignment were not
  copied although the answer claimed an exact match), and "why, did you forget
  the workflow" produced memory.save kind=lesson with the host-set source_message_ref, model_run_id and
  the tool_use id. Every agent tool trace carries a model_run_id; the unattributed work.list rows every 30 s
  are the viewer's operation-scoped reads. Still failing: "make it again and send" resent the old file
  instead of remaking it; the first new Excel ignored the reference layout until corrected. Found and
  fixed: collector deltas without per-ref contentPreview queried lessons with an empty text ("Text
  cannot be empty" warning each delta); the lesson query now uses the row preview (test red→green).
  Not yet seen: lesson applied after a restart, subagent child runs on Claude.
- 2026-09-26 19:40 KST: R10 (f) second round on Claude, after a restart. Recall: the new session got the
  startup block and recent exchanges; the Excel-format lesson was not among the 3 lessons of either turn
  ("<asset-4> … 보내줘" ranks it 8th; an Excel-format phrasing ranks it 1st), which is the top-3 design,
  same as Kagemusha. Read-back of the files made after the correction: fills, widths and font colours now
  match the owner template; the subagent-made files also match alignment (one also borders).
  Failure found: "use two subagents" produced two files and zero deliveries. Claude 2.1.282 runs Agent in
  the background by default, so the parent turn ended first; the children's later host calls and the
  CLI's own follow-up turn hit "Native tool caller has no matching active turn" (the host never listened
  to autonomousTurn, and attachSubagentWake was removed in the rebuild). Fix: the host-written workspace
  settings set CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1 (undocumented; measured on 2.1.282 via project
  settings env with --setting-sources project: two Agents in parallel, one turn, one answer, 22 s vs 28 s
  split into three answers). Re-check this on every CLI bump: the symptom is files made, nothing delivered.
  Not done: the now-unreachable background/autonomous-turn code in persistent-cli-process (39 refs) is
  left for a separate deletion with tests because the driver is exported under ./runtime/\*.
- 2026-09-26: Learn — recall kind accepts a scalar or non-empty tuple; vector, FTS5, lexical and graph re-checks include each requested kind. Owner recall requests lesson/preference/constraint; no new fallback or guard.
  Evidence: core recall/ranking/graph tests 11 passed; owner resolver unit 1 passed (each new regression failed before its fix); both package typechecks, changed-file lint and diff check passed.
  FTS5 source assertions prevent lexical fallback from masking a failed filter; scalar-kind regressions pass. SQL in suggestInAdapter/listDecisionsInAdapter is outside recall's call path and unchanged.
  Still unverified: live owner behavior after restart. Existing owner-runtime and stimulus-delivery socket tests fail with listen EPERM in this sandbox; no service restart or commit.
  MAMA MCP API-contract save was attempted but blocked: tool requires approval and approval policy is never.
- 2026-09-26 20:05 KST: supervisor check of the kind-array recall outside the sandbox: core recall tests
  11/11, standalone runtime 72/72, both typechecks clean. Live-DB probe with the owner resolver's kinds:
  the work-assignment rule, the hourly delta rule and the deadline-reminder rule (all saved as preference,
  never injected before) now rank in the top 3 for questions on their subject.
- 2026-09-26 20:10 KST: live owner turns after the recall change (Claude). Two subagents ran in parallel
  inside one turn (128 s, one answer, 14 traces under each child run linked to the parent, no refusal).
  "Who should take the TF of <asset>?" got the work-assignment rule (saved as preference) first in the
  <lessons> block and answered by it: the BC artist is unassigned, so the TF waits (17 s, 3 tools). The
  owner corrected "feedback arriving means someone is working on it"; the agent re-read the source chat,
  named the likely artist with the evidence level stated and asked before revising (73 s, 13 tools).
  Still failing: that correction was not saved (no memory.save in the turn) despite the any-turn lesson
  rule; the earlier correction in this session was saved. Agent compliance, not host; watch it on Codex.
- 2026-09-26: Answer/Recognise — stored source search now ANDs escaped literal substring terms across title/content/author/channel; capture-time DESC and event-index-id ASC replace rank in ordering and cursors, preserving visibility filters and source-ceiling assertions.
  Evidence: standalone connector/source/replay tests 78 passed; core migration/DB tests 50 passed; both package typechecks, changed-file lint and diff check passed. Regressions cover Japanese/Korean substrings, literal LIKE characters, term order, paging, filters and retained rows/writes after migration.
  Reader audit: owner-runtime -> action-surface -> sourceActionRegistrations -> stored-source-reader -> searchRaw is the source path; MCP memory tools use the core memory action path. No other connector FTS reader remains; core migration 096 drops its table/three triggers, and standalone 001 no longer recreates them on a fresh DB.
  Still unverified: live owner answers after deployment; no daemon restart or commit. The pre-existing owner-system-prompt.ts content is unchanged. MAMA MCP decision save was blocked because the tool requires approval while approval policy is never.
- 2026-09-26 21:00 KST: supervisor check of the substring search outside the sandbox: standalone connectors,
  source actions and replay 102/102, core migration chain and database instances 15/15, typecheck clean.
  Also fixed: search from/to filtered capture time while browse used source time, so a 9/22 chat backfilled
  on 9/25 vanished from a date-bounded search; both now filter source time (test red without the fix).
  Live-DB replay of the 60 distinct zero-hit agent searches of the last 3 days: 24 now return hits; the
  rest are queries in another script than the source (Korean names for Japanese chats) or absent content.
  The asset number finds the uploader's files at once (7 hits, 2 ms).
- 2026-09-26: Answer/Recognise — owner session startup now supplies one readable-source line from the stored index filtered by the actual owner connector grant; SQL aggregates channel families/counts without room names. Core connector refusals return only the caller's own connector grant; no aliases or fallback reads.
  Evidence: new regressions failed before the fix; core dispatch 11/11 and standalone source/prompt/native-session/raw-query tests 44/44 pass. Both backends exercise real DB -> owner grant -> prompt assembly with synthetic families, bare rows, hidden connectors and empty grants. Core build, both typechecks, changed-file lint/format and diff check pass.
  Full core suite under temporary HOME: 805 passed, 44 failed in experience-read-over-socket, intake-is-the-runtimes, ipc-actions, native-input-delivery, principal-grants, replay-session-facts and runtime-lifecycle; socket listen EPERM blocks all seven files, and ipc-actions also fails cleanup after server creation fails.
  Full standalone suite under temporary HOME: 473 passed, 23 failed in viewer-archive-routes, viewer-records, viewer-server, daemon-boot, w1-owner-q1, action-mcp-server, owner-runtime and stimulus-delivery; all eight files are blocked by socket/HTTP listen EPERM.
  Still unverified: live owner answers after deployment; no daemon restart or commit. MAMA MCP decision save was blocked because the tool requires approval while approval policy is never.
- 2026-09-26 21:10 KST: supervisor check outside the sandbox: core dispatch 11/11, standalone runtime,
  source actions and connectors 148/148, typecheck clean. The live-DB source line reads: chatwork (156),
  kagemusha (4089; feedback 75, kakao 3771, line 183, telegram 60), slack (190), trello (1290). Cause it
  answers: the assignee re-check subagent asked for source "kakao", got "may not read kakao" and gave up on
  the 66% of stored rows that are kakao chats under kagemusha.
- 2026-09-26 21:35 KST: assignee re-check after the rule, search and source-list fixes (Codex, new session).
  Result: the asset whose uploader the owner asked about is now assigned to that uploader on both BC and
  TF with the delivery observations as evidence; one billing item was assigned to its author. The agent
  searched source kagemusha (7 calls) after one "kakao" refusal that now names the readable connectors.
  54 calls in one run, no subagents; the answer said it had not re-checked every item. Read-back of the 26
  still unassigned: none has a file upload under its number in any kakao channel; they are lodging chores,
  quotes, meetings, pending orders and material received but not started, where no worker exists yet.
  Still open: the agent stopped short of the full list without saying why beyond "not all re-checked".
- 2026-09-26: Report/R4 — live delta instructions and last-tag routing now reuse the configured owner chat, Telegram send path and outbound ledger; each delta queues one idempotent native-event board pass using the four-slot helper. Replay never enters that route; urgency and hourly gathering remain agent judgment/R5.
  Evidence: standalone focused routing/prompt/gateway/config tests 40/40 pass, including mid-text/last tags, distinct and duplicate deltas, non-recursive board turns, configured destination, replay isolation, uncertain failed sends, bounded failure logs and no resend after gateway restart.
  Lifecycle review: boot-time deltas wait on the existing runtime ready gate; shutdown keeps Telegram open until owner result writers drain. Both regressions failed before the fixes and now pass; standalone typecheck, changed-file ESLint/Prettier and git diff --check pass.
  Full standalone suite under temporary HOME/MAMA_DB_PATH: 488 passed, 23 failed in viewer-archive-routes, viewer-records, viewer-server, daemon-boot, w1-owner-q1, action-mcp-server, owner-runtime and stimulus-delivery; all failures are socket/HTTP listen EPERM. Ran pnpm --manage-package-manager-versions=false test to avoid downloading pnpm into the temporary home.
  Still unverified: a real live delta's Telegram message/ack log, all four board slots and clean daemon.log after deployment. No daemon restart or commit; MAMA MCP decision save was blocked because it requires approval while this session's approval policy is never.
- 2026-09-26: Report/R5 — added validated KST report hours (full 8/13/18; reminders 9–21 excluding full hours), a live-only 60 s scheduler, and scheduled owner turns replacing the no-op. Full reports publish four board slots and five text sections; reminders update action_required, return 3–6 lines and include changes since the previous report not already notified. Urgency remains agent judgment.
  Delivery: the existing owner Telegram path and ledger send before runtime/report-schedule-state.json is atomically written. Pending mailbox rows prevent overlap; a failed accepted send leaves the hour unwritten for a new attempt next tick. Scheduler stops before the owner drains and Telegram closes.
  Evidence: focused standalone tests 55/55 pass (11 unrelated cases excluded), covering parser defaults/errors, KST boundaries, send-before-state, retries, replay exclusion, lessons, ledger idempotency and shutdown. Fresh review found an orphaned accepted/dispatching report could block all later ticks; both restart regressions failed first, then passed after reconciliation parks the orphan uncertain. Restored pending input still runs once.
  Validation from packages/standalone: npx vitest run on the five focused files; pnpm --manage-package-manager-versions=false typecheck; changed-file ESLint/Prettier and git diff --check pass. Full pnpm --manage-package-manager-versions=false test under temporary HOME/MAMA_DB_PATH: 521 passed, 22 failed in viewer-archive-routes, viewer-records, viewer-server, daemon-boot, w1-owner-q1, action-mcp-server, owner-runtime and stimulus-delivery, all socket/HTTP listen EPERM.
  Still unverified: real next-hour Telegram report content, task/board agreement and clean daemon.log after deployment; no live daemon restart or commit. MAMA MCP decision save was blocked because it requires approval while this session's approval policy is never. Concurrent viewer file edits are outside this R5 change.
- 2026-09-26: Answer/viewer — dashboard counts decisions and trailing-seven-day created_at through the daemon database; graph carries stored memoryKind and displays commitment for work records. Fixed kind colours and visible-data legend share graph edge styles, including amends; layout unchanged.
  Evidence: core agent-graph 14/14 and standalone viewer-data plus daemon wiring 14/14 pass (4 unrelated boot cases excluded); kind regressions failed before the fix. Core compilation, standalone typecheck, viewer build and changed-file ESLint pass.
  Boundary: dashboard totals include all decisions rows and all states; the existing graph decision list still includes observation nodes and can be a partial graph, so its displayed count is not a database total.
  Still unverified: 15 HTTP tests blocked by listen EPERM; live browser access denied by browser policy. No daemon restart or commit. MAMA MCP contract save requires approval, unavailable under this session's never policy.
- 2026-09-26: Recognise/Report — restored the calendar connector and gws helper from 2fb693d75^; retained f3f0316c7's now + 90-day horizon, 250-event pages, repeated-token rejection and 20-page cap. Calendar CLI auth loads without an ignored warning; shared loadable names now also supply daemon/default owner grants.
  Evidence: from packages/standalone, vitest run tests/connectors tests/runtime/{connectors,owner-readable-sources,action-surface,w1-real-config}.test.ts tests/api/source-actions.test.ts passed 104/104; vitest run tests/cli/daemon-boot.test.ts -t 'starts producers' passed 1/1. All ran under temporary HOME/MAMA_DB_PATH with gws mocked; missing-loader, ignored-config and missing-owner-grant regressions failed before the fixes. Typecheck, changed-file ESLint/Prettier and git diff --check pass.
  Storage: real runtime/index/source.search/source.read tests retain start/end, title, optional location, organizer, cancellation and all-day exclusive ends; both owner prompts list stored calendar events. Content previews redact emails/phone numbers and omit attendees. Unchanged snapshots do not duplicate deltas; incomplete paging saves nothing and does not advance the cursor. Init checks actual Calendar read access, with install/PATH or gws auth login remediation and no fallback.
  Full standalone test (pnpm --manage-package-manager-versions=false test): 551 passed, 23 failed, all listen EPERM in viewer-archive-routes, viewer-records, viewer-server, daemon-boot, w1-owner-q1, action-mcp-server, owner-runtime and stimulus-delivery. No live gws call, activation, daemon restart or commit; existing full-report instructions already require the next 14 days and this week's lodging check-ins/outs. Real collection, a fresh owner session/report and clean daemon.log remain supervisor checks after activation.
  MAMA MCP decision search/save was blocked by its approval requirement under the session's never policy; the decision was not persisted there.
- 2026-09-26 23:00 KST: calendar connector live. Supervisor: standalone connectors, runtime, cli 225/225,
  typecheck clean; connectors.json calendar enabled; after restart 66 events stored (9/25 to 12/25), no
  email address or phone number in stored content. First live R4 evidence: the calendar's first delta turn
  routed ack ("delta report route=ack") and queued its board turn.
- 2026-09-26: Shared engine/public MCP — restored the origin/main in-process design against current core public exports; removed the transport client/helper and retained save/search/update, contracts, case timeline, checkpoint/resume and raw conversation ingest. The server and plugin choose MAMA_DB_PATH or ~/.claude/mama-memory.db before initDB; no alternate transport.
  Evidence: from packages/mcp-server, `pnpm exec vitest run` passes 139/139 (15 files, zero skips), including real stdio initialize/tools-list/save/vector-search/update/ingest, DB read-back and checkpoint resume across restart. All DB tests use temporary HOME and DB paths. Current mama-core `pnpm build`, MCP ESLint/Prettier, plugin db-path ESLint/Prettier, public-export resolution and scoped git diff --check pass.
  Adaptations: current save returns an object, ingestConversation's ambient facade is in mama-api, registry writes take an adapter, and timeline evidence lives in observation_versions. Retained queryless topicPrefix, contract pre-filtering, diagnostics/meta, provenance stripping, package-local helpers and external core loading. Dropped obsolete config-loader tests (no current configuration-file API); cache declaration and model defaults use the public embeddings module.
  Limits: MAMA MCP decision save was blocked by its approval requirement under approval=never; no decision persisted there. No commit, live DB test, service restart or OS owner-flow completion claim. Unrelated concurrent edits remain untouched.
- 2026-09-27 00:00 KST: supervisor check of D0 outside the sandbox: mcp-server 139/139, plugin 165/165
  (a new manifest test fails without the fix); live stdio run of `node src/server.js` on a temporary
  MAMA_DB_PATH, no daemon involved: tools/list shows save, search, update, search_decisions_and_contracts,
  case_timeline_range; save, search, save type=checkpoint, load_checkpoint and update all succeed. The
  server and hook default honours the older MAMA_DATABASE_PATH name the core still reads (Codex had
  dropped it, which would have switched such users to the default database silently).

- 2026-09-27: Answer/Report security P1 — standalone now removes all secret-shaped environment names before either CLI starts; the shared drivers accept a complete consumer-provided processEnv. Connectors retain the daemon environment.
  Evidence: environment-name tests, a mocked Claude spawn and a real synthetic app-server subprocess show no inherited test credential; Codex start and restart/resume use the same filtered environment. No secret-shaped backend exception was necessary; CLI authentication remains in its managed home.
  Boundary: native children inherit the backend environment. This is repository/test evidence, not a new live daemon process; deployment and a fresh owner session remain unverified.
- 2026-09-27: Answer security P1 — Claude gets CLI Read denies plus sandbox denyRead for auth.env, config.yaml, runtime/ and managed/custom Codex homes; Codex gets a named workspace profile with denied paths and network disabled, selected on both thread/start and thread/resume.
  Evidence: settings and process-argument tests, config tests and synthetic app-server restart/resume tests pass; removing the environment/file restrictions makes their regression tests fail. Installed Codex package version is 0.156.1; static binary fields and official config/app-server documentation support the named profile path.
  Limit: automatic approval review rejected shell-launched Codex help; no real CLI sandbox read attempt was run. These profiles constrain model tools, not the trusted backend's own authentication reads. No service restart.
- 2026-09-27: Recognise/Answer security P1 — both model-result choke points quote source.read/search, source.attachment.list/download, manage.wiki.read and report.read, including errors. The JSON envelope remains valid; data is delimited text containing the original serialized data. Host receipts retain their structure.
  Delta messages, preview, fallback payload and replay queue are quoted; embedded end markers are neutralized. Unused stripping/instruction helpers were deleted. The connector reader regression still reads every quoted source handle successfully.
  Evidence: MCP/dynamic-tool tests cover all six actions; delta tests cover message refs and fallback payload. Removing the wrappers makes the boundary regressions fail. Real model resistance to hostile instructions is not claimed from delimiters alone.
- 2026-09-27: Report/viewer security P1 — removed identity-header trust and the retired server-token alias. Authentication awaits RS256 signature/JWKS verification (10-minute cache), issuer/audience, expiry/clock skew and email; all tunnel-header requests require a verified assertion or MAMA_AUTH_TOKEN.
  Missing/invalid Access configuration fails closed and logs one value-free startup message. Direct loopback without tunnel headers still works. Synthetic RSA tests cover signatures, claims, forged/empty headers, cache expiry, fetch failure and token fallback; no real credentials or deployment details were used.
  Validation and per-file line counts are in security-p1-2026-09-27.md. Core compilation, standalone typecheck and changed-file lint pass. Full-suite socket/HTTP tests are blocked by listen EPERM; MAMA decision search/save requires unavailable approval, so the decision is recorded here and in AGENTS.md only. No commit.
- 2026-09-27 00:45 KST: security P1 live check (Codex backend). Supervisor fix: the environment filter
  kept dropping MAX_THINKING_TOKENS (a Claude budget, not a credential); it is now kept by name. Suites
  outside the sandbox: core runtime 251/251, standalone runtime/api/cli/agent 408/408. After restart:
  the daemon still holds the six connector secrets, its Codex children hold none; Codex sandbox under the
  generated profile denies reads of auth.env, config.yaml and runtime/session-credential, reads the
  workspace, denies writes outside it; the first turn ran under the profile and its rollout shows tool
  results and delta text wrapped (report.read 10, source.read 4, source_delta 4). Viewer origin: plain
  loopback 200; tunnel-shaped requests with forged Access headers or no credentials 401; bearer 200. Access
  issuer and audience were taken from the live Access app and placed in auth.env without printing them.
  Not yet seen: a logged-in browser passing the JWT check; the Claude deny rules live (backend is Codex).
- 2026-09-27 01:05 KST: the owner opened the viewer through the Cloudflare domain and logged in: the board
  and task pages load. With forged Access headers refused at the origin (401), this is the verified-JWT
  path passing. Security P1 is live on the Codex backend; the Claude deny rules are still test-only.

- 2026-09-27: Answer/Report security P2 — native owner and subagent tool notifications now enter the existing core observation path and `tool_traces`, with parent run attribution, provider call IDs, bounded masked inputs, status and duration.
  Evidence: driver callback tests and real SQLite read-back cover read/web/write calls, concurrent identical names, interrupted calls, late child events and failed observation storage. Replay eligibility remains separate from read-only observation; storage errors do not block the owner.
  Remaining: native backend/live daemon validation is not claimed. Detailed commands, results and per-file deltas are in security-p2-p3-2026-09-27.md.
- 2026-09-27: Answer security P2 — every viewer request checks its Host before authentication to prevent DNS rebinding; MAMA_VIEWER_HOSTNAMES extends loopback names. Existing Access JWT verification and bearer authentication remain the identity boundary.
  Evidence: handler tests reject malformed, duplicate and unapproved Hosts before auth, and log tunnel requests/auth failures exactly once with verified identity hashes or token/anonymous markers. Direct local requests remain quiet.
  Remaining: socket-based and live tunnel checks are blocked or unperformed; no deployed configuration was read or changed.
- 2026-09-27: Attach/Answer/Report security P2 — wiki publish/update and report publish now declare recallableWrite. The shared scan visits evidence-reference leaves without rejecting ordinary content/version hashes; rejected catalog writes also receive masked trace summaries.
  Evidence: dispatcher tests prove rejected page/report writes leave existing files and slots unchanged; valid source references, section edits and hashes still persist. Existing credential patterns are reused without entropy-based token matching.
  Remaining: this does not retrospectively scrub stored data or recognise arbitrary secret formats.
- 2026-09-27: Answer security P2 — Claude stderr shares configured-value redaction with Codex, including split chunks. Viewer internal failures receive generic client responses and retain sanitized diagnostic detail in the log.
  Evidence: shutdown/split-stderr tests, wrapped-action error tests, bounded log-tail file I/O tests, and daemon startup tests cover 0600 creation/tightening. The tail endpoint reads at most 256 KiB and reports an unknown full-file line count as null.
  Remaining: the running daemon and existing live log permissions were not changed; startup enforcement applies on the next boot.
- 2026-09-27: Recognise/Attach security P3 — rejected non-owner Telegram messages now log only chat/sender hashes. Shared downloads enforce 50 MiB across headers and streamed bytes; Slack credentials are restricted to the approved HTTPS file origin with redirects refused.
  Evidence: connector/gateway tests cover exact-limit success, oversized or dishonest lengths, cancellation, cleanup, unchanged targets and credential destination checks. Telegram's existing narrower 20 MiB download limit remains intact.
  Remaining: no live connector download or delivery was attempted. The security guide now describes this branch's actual boundaries and limitations.
- 2026-09-27: Security P2/P3 decision recording — MCP save was attempted under the repository rule but returned “requires approval” while this session's approval policy is never.
  The architecture/API/environment decisions are recorded in this check log and security-p2-p3-2026-09-27.md. No commit, daemon restart or live state mutation was performed.
- 2026-09-27: Security P2/P3 validation — 367 focused tests passed, core compilation and standalone typecheck passed, and changed-file lint passed. No commit.
  Full standalone retains 23 sandbox listener failures; full core retains listener/embedding failures and one graph pagination assertion that passed isolated reruns on current and unchanged baseline source. The report names every affected suite.
  These are source/test results only; owner-facing live behavior, deployment and connector delivery remain unverified.
- 2026-09-27 01:40 KST: security P2/P3 supervisor check: core 891/891, standalone 687/688 → fixed the one
  failure (the generic-error change also hid fixed host messages such as 503 "Report store is not wired";
  now only unexpected errors and server-side action failures are hidden, 4xx action messages kept).
  API 182/182. Live after restart: loopback 200; Host evil.example 421 (DNS rebinding); tunnel Host with
  forged Access header 401 and logged as a [viewer] line; a /.env probe logged; daemon.log 0600;
  MAMA_VIEWER_HOSTNAMES set without printing the hostname. Not yet seen live: a native shell/web call
  traced (no turn since the restart used the shell; unit tests only).
- 2026-09-27: Report check — viewer security observation extends `79accb48a`: one 0600 JSONL event per tunnelled/refused request, an authenticated bounded event tail, and recent events on the existing logs page; access decisions are unchanged.
  Classification precedence is host_rejected → probe (fixed scanner fingerprints) → forged_access_header → unknown_identity → auth_failed → owner_access; authenticated non-success responses use request_failed. `MAMA_VIEWER_OWNER_EMAILS` is an optional comma-separated, case-insensitive observation list; an explicitly empty list matches nobody. Emails are hashed, and paths omit queries and redact credentials.
  Alerts use the daemon's late-bound `gateway.sendToOwner`, once per class/path per ten minutes within the running viewer; owner_access and replay never alert. Send failures log fixed metadata with no retry loop. Evidence: temporary-HOME focused verification 92 passed / 1 socket test excluded; full standalone 681 passed / 23 listener EPERM failures; typecheck, changed-file lint and viewer inline JavaScript syntax passed.
  The eight affected suites are `viewer-archive-routes`, `viewer-records`, `viewer-server`, `daemon-boot`, `w1-owner-q1`, `action-mcp-server`, `owner-runtime`, and `stimulus-delivery`. Commands from `packages/standalone`: `node node_modules/vitest/vitest.mjs run tests/api/viewer-security.test.ts tests/api/auth-middleware.test.ts tests/api/cf-access.test.ts tests/cli/daemon-boot.test.ts -t '^(?!.*authenticates MCP list)'`; `pnpm --manage-package-manager-versions=false test`; `pnpm typecheck`; changed-file `pnpm exec eslint`; extracted inline script `node --check`.
  Still unverified: deployed tunnel traffic, real Telegram receipt and visual browser rendering (local preview navigation blocked by browser policy). MAMA MCP decision search/save was denied by approval policy `never`. No daemon restart, deployment or commit performed; this is source/test evidence, not completion of the owner loop.
- 2026-09-27 02:20 KST: external-access detection live. Supervisor: standalone api/cli/gateways/runtime
  397/397, typecheck clean. After restart, three tunnel-shaped requests at the origin were recorded in
  logs/security-events.jsonl (0600) as forged_access_header (401), probe (/.env, 404) and host_rejected
  (421), identities anonymous, and three owner Telegram alerts show as delivered in the message ledger.
  Limit stated to the owner: requests that Cloudflare Access refuses at the edge never reach the origin,
  so they appear only in Cloudflare's Access logs, not here.
- 2026-09-27: D4 Answer/Report — outbound Telegram ledger v3 now retains the readable `idempotencyKey` and confirmed chunk `messageIds`; one completion log carries those IDs without message text.
  Evidence: temporary-HOME gateway tests read receipts from disk after split delivery, partial failure and restart; daemon delta/scheduled tests verify the same key in the ledger and logger. Delivered sends remain deduplicated.
  Older receipts still load without fabricated IDs; a supplied key can annotate an existing receipt. Historical Telegram message IDs cannot be recovered from the old hash alone.
  Remaining: no live send, daemon restart or deployment was performed for this change.
- 2026-09-27: D4 Report — changed slots persist `operationId` and `modelRunId` from the action context through the existing atomic report snapshot writer; absent context is explicit null.
  Evidence: dispatcher-to-file tests verify both slots, reload, basis-only rewrites and manual calls. An unchanged HTML/basis publication remains a no-op and preserves its original writer.
  Old slot snapshots retain their existing fields and load unchanged; report-persistence.ts already serializes the full slot, so it needs no separate format or migration.
  Remaining: existing slots are not retrospectively attributed; a live agent publication has not been exercised here.
- 2026-09-27: D4 Answer/Report — stimulus delivered/failed lines include `model_run_id`; native `onModelRunStarted` carries the actual opened run through model, receipt-storage and outbound failures before a result is available.
  Evidence: native-turn tests cover completion, model failure and commit failure; daemon tests cover source deltas, board turns, scheduled reports and failed sends. Result provenance/replay semantics stay unchanged; unavailable run identity is null.
  Validation: focused core 6/6 and standalone 69/69, core compilation, standalone typecheck, changed-file lint and diff whitespace checks passed, all tests under a temporary HOME with isolated MAMA_DB_PATH.
  Remaining: source/test evidence only. Full standalone 686 passed / 23 socket-listen EPERM failures; full core 806 passed / 67 failures, with all 50 tests in its four embedding-affected suites passing after copying the model cache into the temporary HOME. Socket-bound suites remain blocked by the sandbox.
  MAMA MCP decision save was attempted under AGENTS.md but refused because approval is required and this session has policy `never`; the contract decision is recorded above. No commit.
- 2026-09-27 02:40 KST: D4 trace check. Live trace of one owner message (Telegram receipt → mailbox row →
  native input delivery → model run by sourceMessageRef and nativeInputId → 55 tool traces → daemon.log
  accepted/delivered → reply state on the same ledger key) and one source delta (observation in the
  connector index and observation_versions → delta stimulus with 65 refs → model run → 5 log lines →
  board stimulus → board run → report.publish trace) connected by ids. Gaps found and fixed: outbound
  sends keyed only by a hash (now the idempotency key and Telegram message ids are stored and logged),
  board slots without their writer (now operationId and modelRunId), log lines without the model run
  (now model_run_id), security alerts not linked to their event (supervisor: event ids are the alert
  keys). Live: an alert's ledger entry carries its key and message id and the log shows it. Suites:
  core runtime 263/263, standalone 709/709. Open: a native shell call traced live.
- 2026-09-27: D3 onboarding implementation adds owner-only TTY init/secret entry, atomic 0600 auth.env updates staged under denied runtime/, secret-free configuration and opt-in launchd files; bootstrap is only printed.
  Evidence: 74/74 focused tests pass under temporary HOME; generated start.sh executes against a fake daemon, hidden input restores echo, and compiled CLI rejects piped init/set without writing state. Telegram uses only its environment token; legacy YAML is rejected. Trello now reads separate key/token variables.
  Validation from packages/standalone: `pnpm exec env HOME="$d3_test_home" MAMA_DB_PATH="$d3_test_home/dev.db" vitest run --passWithNoTests` — 712 passed, 23 socket-listen EPERM failures across 8 suites; typecheck, isolated-output tsc compilation and changed-file lint pass.
  Remaining: no real owner login or Telegram answer was exercised; live ~/.mama and the running service were untouched, so D3 remains open. No commit. MAMA MCP decision save was blocked by approval policy never; the contract is recorded in docs-cleanup.md D3.
- 2026-09-27 03:10 KST: D3 onboarding supervisor check: standalone 734/735 → fixed the one failure (the
  integration fixture still put the bot token in config; it now comes from MAMA_TELEGRAM_TOKEN). Live: the
  running config's Telegram token moved into auth.env without printing it and removed from config.yaml;
  the daemon boots and Telegram polling starts from the environment. A pseudo-terminal run of
  `mama init` in a temporary HOME with fake tokens: token prompts do not echo; auth.env, config.yaml,
  connectors.json 0600, start.sh 0700; no token in config.yaml, connectors.json or start.sh; auth.env
  names MAMA_TELEGRAM_TOKEN, MAMA_SLACK_TOKEN, MAMA_AUTH_TOKEN (generated); `secret list` shows names only;
  init and secret set refuse without a TTY; a second init refuses to overwrite. Not done live: onboarding a
  real fresh machine through a Telegram reply.

## D2 documentation pass 1 — 2026-09-27

- Result: all 27 D2 pages written or updated; 37 retired files read first, with 35 paths removed and two rewritten in place. Current knowledge was carried forward; no archive folder was added.
- Evidence: source-checked CLI/config/viewer/MCP references; the owner action table is generated from 19 actual runtime registrations. The [pass-1 report](https://github.com/jungjaehoon-lifegamez/MAMA/blob/e3e17f85b/docs/rebuild/docs-pass1-report.md) records paths, line counts and validation.
- Verification: combined documentation relative-link check has no unresolved paths; catalog grants and generated rows match. Security content is retained except the onboarding and Telegram environment-token addition.
- Remaining: README/website/CHANGELOG/TODOS are pass 2; fresh-machine onboarding, packaged viewer assets and owner-result verification are not established by this documentation pass. `git rm` could not write the sandbox-protected index, so deletions remain unstaged; no commit.
- 2026-09-27 03:40 KST: docs pass 1: 35 obsolete pages deleted (no archive), 27 pages written or updated in
  the D2 tree, link check 228 links / 39 files / 0 broken, owner actions generated from the registrations.
  The new setup guide reported two real defects, fixed here instead of documented: the standalone package
  did not ship public/ (viewer assets; now 30 viewer files in the pack list) and `mama init` told Codex
  users to run plain `codex login` although the runtime reads its own Codex home (now prints
  CODEX_HOME=<root>/.codex codex login; the test fails without the fix). The new pages carry no personal,
  customer or project names; the rebuild logs (checks.md, owner-reports.md) still do — D6.

## D1/D5 documentation pass 2 — 2026-09-27

- Result: root and four package READMEs, website text, Unreleased notes and current TODOs now describe the owner rebuild; report/replay plans distinguish implemented mechanisms from open owner checks.
- Evidence: package manifests, core exports/migrations, MCP tool advertising, plugin hooks and current check-log entries were compared; an independent read-only review corrected the core cache-default description.
- Verification: 366 local/repository links across 47 files pass path and heading-anchor checks; Git-ignored local drafts and three external font URLs are outside this check. Website CSS, scripts, layout structure and images are preserved; released changelog entries are byte-identical. Added-line privacy patterns and diff whitespace checks pass.
- Remaining: this documentation pass does not close live owner acceptance, fresh-machine onboarding or the D6 history-wide privacy gate. Historical checks are unchanged except the requested W0 back-reference; no runtime test, deployment or commit.
- 2026-09-27 04:00 KST: D6 privacy gate. Term list built from the live data (authors, channel names and
  ids, Trello board and card tokens, work titles, secrets in auth.env, tunnel hostnames; 636 terms) plus
  the names seen in this session. Found only in the rebuild logs and one core test: customer, asset and
  place names and a customer project code. Replaced with placeholders in the tree and in every commit on
  the branch (git filter-repo limited to origin/main..HEAD, messages included; a local backup branch
  kept and not pushed). Re-scan: 0 sensitive terms (case-insensitive) in the tree, added lines or
  messages; gitleaks on 92 branch commits: no leaks; email/phone/id patterns only synthetic test values.
  Full root build, typecheck, lint and tests pass after the rewrite (core 894, standalone 735, MCP 139,
  plugin 166). The PR body scans clean.
- 2026-09-27 09:10 KST: live report and alert check. The 08:00 full report ran as a scheduled turn,
  was delivered on Telegram (outbound ledger key report:2026-09-27:08, log line with model_run_id), the
  hour was recorded only after the send (lastFullKey 2026-09-27:08), and the four board slots carry their
  writer run. The 09:00 reminder was queued. False alarm found: at 08:25 the owner's browser fetched the
  web manifest without cookies (browsers do), the origin served it (200) and detection classed it
  auth_failed and alerted. Now an unauthenticated request that was served is public_asset (recorded, no
  alert); only a refused one is auth_failed. API tests 200/200 (the new test fails without the fix; five
  tests that encoded the false alarm now use a refused route).

### Review F3.1 — fixed (Answer/Learn)

- Modern project API keys and fine-grained repository tokens escaped the shared scanner and redactor.
- Added both shapes to the shared pattern list; both regression cases failed before the fix.
- Evidence: core `vitest run tests/memory/secret-filter.test.ts` passes; live owner acceptance remains separate.

### Review F3.13 — fixed (Answer)

- ASCII word boundaries prevented Korean vocabulary from matching attached particles.
- Separated Korean alternatives from English boundaries; six Korean regression cases failed before the fix.
- Evidence: core `vitest run tests/knowledge/question-type.test.ts` passes; live owner acceptance remains separate.

### Review F3.2 — fixed (shared engine / Answer / Learn)

- Consumer migration numbers entered core-only handlers and repair; both paths now require the core source.
- Red evidence: Consumer SQL at 72/73/74/77/79 did not run; a consumer file triggered core index repair.
- Green evidence: core `pnpm exec vitest run tests/migrations/review-f3.test.ts`; live owner acceptance remains untested.

### Review F3.3 — fixed (shared engine / Answer / Learn)

- Instance recall expanded through the global DB; expansion now uses the supplied adapter.
- Red evidence: Two real databases with identical IDs returned foreign graph content before the fix.
- Green evidence: core `pnpm exec vitest run tests/unit/recall-graph-expansion.test.ts`; live owner acceptance remains untested.

### Review F3.4 — fixed (shared engine / Answer / Learn)

- Observation LIKE search deleted literal metacharacters; it now escapes them with an explicit SQL escape character.
- Red evidence: All three literal percent/underscore/backslash searches returned the wrong observation.
- Green evidence: core `pnpm exec vitest run tests/knowledge/review-f3-graph.test.ts`; live owner acceptance remains untested.

### Review F3.5 — fixed (shared engine / Answer / Learn)

- Timeline slicing preceded recorded-time filtering and lost overflow evidence; filtering now precedes slicing and has_more reaches page coverage.
- Red evidence: A later matching record disappeared behind limit=1; overflow was unreported.
- Green evidence: core `pnpm exec vitest run tests/knowledge/review-f3-graph.test.ts`; live owner acceptance remains untested.

### Review F3.6 — fixed (shared engine / Answer / Learn)

- Run-finished observer exceptions escaped after commit; synchronous and async observer failures are logged without failing the committed turn.
- Red evidence: The synchronous observer rejected the turn; the async observer produced an unhandled rejection.
- Green evidence: core `pnpm exec vitest run tests/runtime/native-turn.test.ts`; live owner acceptance remains untested.

### Review F3.7 — fixed (shared engine / Answer / Learn)

- Pending coalescing could select already dispatched native inputs; it now excludes native states other than prepared.
- Red evidence: Dispatching, accepted and uncertain rows absorbed fresh work before the fix.
- Green evidence: core `pnpm exec vitest run tests/runtime/mailbox-payload.test.ts`; live owner acceptance remains untested.

### Review F3.8 — fixed (shared engine / Answer / Learn)

- Read scopes used ambiguous concatenation and rejected overlapping admitted scopes; tuple keys deduplicate admitted reads while explicit duplicate requests still fail.
- Red evidence: Overlapping access/readScopes threw; collision cases are covered in the same regression.
- Green evidence: core `pnpm exec vitest run tests/api/review-f3.test.ts`; live owner acceptance remains untested.

### Review F3.9 — fixed (shared engine / Answer / Learn)

- Path count/depth did not bound unreachable dense searches; frontier is capped at 1000 paths and raw edge work at 10000 candidates, with limit_reached.
- Red evidence: Disconnected fanout and 11000 hidden edges returned no truncation reason; bounded scan is asserted.
- Green evidence: core `pnpm exec vitest run tests/knowledge/review-f3-graph.test.ts`; live owner acceptance remains untested.

### Review F3.10 — fixed (shared engine / Answer / Learn)

- memory.update ignored target scope bindings; scoped targets now require at least one admitted write scope, with read-only scopes excluded.
- Red evidence: Foreign-scoped update completed before the fix; the regression verifies unchanged outcome and permitted same-scope update.
- Green evidence: core `pnpm exec vitest run tests/api/review-f3.test.ts`; live owner acceptance remains untested.

### Review F3.11 — fixed (shared engine / Answer / Learn)

- Checkpoint writes lacked the recallableWrite contract flag; the existing shared secret gate now runs before checkpoint persistence.
- Red evidence: A credential in open_files was persisted before the fix.
- Green evidence: core `pnpm exec vitest run tests/api/review-f3.test.ts`; live owner acceptance remains untested.

### Review F3.12 — fixed (shared engine / Answer / Learn)

- Current-history hydration followed merged identities without rechecking visibility; the resolved identity is now checked before hydration.
- Red evidence: After a scope change on a merged survivor, the old visible seed exposed the restricted survivor.
- Green evidence: core `pnpm exec vitest run tests/knowledge/review-f3-graph.test.ts`; live owner acceptance remains untested.

### Review F3.14 — fixed (shared engine / Answer / Learn)

- External source.ingest accepted reserved owner-message:/owner-result: source prefixes; it now rejects them before ingestion.
- Red evidence: Both reserved connector inputs were persisted before the fix.
- Green evidence: core `pnpm exec vitest run tests/api/review-f3.test.ts`; live owner acceptance remains untested.

### Review F3.15 — fixed (shared engine / Answer / Learn)

- IPC encoding could throw inside connect and leave the Promise unsettled; encoding now rejects before connect and settle clears the deadline.
- Red evidence: Circular/oversized inputs timed out with uncaught errors; settled responses retained a timer.
- Green evidence: core `pnpm exec vitest run tests/runtime/ipc-settlement.test.ts`; live owner acceptance remains untested.

### Review F3.16 — fixed (shared engine / Answer / Learn)

- Applied 095 had an unguarded JSON join expression; new migration 097 guards it independently without editing any applied migration.
- Red evidence: A principal-filtered view read over malformed historical JSON raised malformed JSON before 097.
- Green evidence: core `pnpm exec vitest run tests/migrations/review-f3.test.ts`; live owner acceptance remains untested.

### Review F3.17 — fixed (shared engine / Answer / Learn)

- Unknown scope kinds had NaN sort ranks, grants used aliases verbatim, and journal hashing rejected optional undefined fields; all three contracts are normalized.
- Red evidence: Reversed custom scopes hashed differently, canonical grants denied aliases, and undefined input failed before send.
- Green evidence: core `pnpm exec vitest run tests/api/review-f3.test.ts tests/runtime/ipc-settlement.test.ts`; live owner acceptance remains untested.

### Review F3.18 — fixed (Answer / Learn)

- Stdio smoke options now match the advertised camelCase schema and assert the saved decision is returned.
- Red evidence: the old option names / missing precedence failed the added contract assertions.
- Green evidence: MCP `pnpm exec vitest run tests/integration/stdio.test.js`; no live owner acceptance is claimed.

### Review F3.19 — fixed (Answer / Learn)

- Configure now documents MAMA_DB_PATH, then MAMA_DATABASE_PATH, then the default; the resolver is verified under temporary HOME.
- Red evidence: the old option names / missing precedence failed the added contract assertions.
- Green evidence: plugin `pnpm exec vitest run tests/core/configure-database.test.js`; no live owner acceptance is claimed.

### Review F3 — final verification and limits

- All 19 items fixed after red/green verification; detailed file counts and commands: [review-f3-results.md](https://github.com/jungjaehoon-lifegamez/MAMA/blob/e3e17f85b/docs/rebuild/review-f3-results.md). No standalone edits or commits.
- Core focused 93/93; full core 870 pass / 44 fail across 7 socket-dependent files (listen EPERM and its cleanup error). MCP 139/139; plugin 170/170; build, typecheck and changed-file lint pass.
- Live owner acceptance and deployment remain untested. MAMA MCP decision save was refused by the tool approval policy (never); contract decisions are retained in the result document.

### F4 — Codex re-verification of F1–F3 (2026-09-27)

- Codex re-read all 49 items against the code: resolved except eight, listed in
  [review-fixes.md](https://github.com/jungjaehoon-lifegamez/MAMA/blob/e3e17f85b/docs/rebuild/review-fixes.md) §F4 (attachment write race, symlinked delivery root, MCP checkpoint
  secret scan, Telegram recovery blocking polling, regenerated report key, sibling attachment, recursive
  edge CTE, Trello failed-board count). All eight fixed with a red/green test each; a re-download of the
  same attachment still replaces the earlier file (temp file + rename in the rechecked directory).
- Live: not exercised; the Trello count is proven by fixtures while the live token returns 401.
- Codex's review of that commit found five more (review-fixes.md §F5: cross-process directory swap,
  checkpoint transcript scan, recovery chunk reset and polling race, destination binding, exponential
  visibility evaluation); fixed with tests (a 24-level DAG fails on the old evaluator).

- A third Codex pass (§F6): repeated cross-process swaps still beat the path recheck (Node has no
  openat), so the daemon now downloads only into daemon-owned `~/.mama/downloads/` (agent read-only)
  and the recheck code is deleted (+164/−221); the delivered-receipt exception is opt-in for outbound
  text only, so a different file under one operation id is refused again; the final pass made the
  daemon refuse an `agent.codex_cwd` overlapping downloads. Live: `~/.mama/downloads` created 0700 at boot.

### Restoration Phase A0 — 2026-09-27

- Result: registered all nine restored sources, validated their channel fields, and passed state paths into the branch poll handoff.
- Evidence: root build, typecheck and changed-file lint pass; factory/config and scheduler-to-RawStore/event-index prompt tests pass; standalone reports 1,004 pass and 23 socket `EPERM` failures across eight files.
- Still fails: no live source accounts or owner turns were used; no daemon state under `~/.mama` was accessed.

### Restoration Phase A1 — 2026-09-27

- Result: restored Gmail, Drive and Sheets from `origin/main`; added argv-based gws calls, complete page draining, staged cursors/snapshots and removal/deletion events.
- Evidence: Gmail page/message failures, Drive later-page retry/removal, and Sheets range/duplicate/delete/restart tests pass; root build/typecheck/lint pass.
- Still fails: live Google login, source changes and owner reads were not exercised; Sheets retains first-nonempty-cell identity and poll-time source timestamps.

### Restoration Phase A2 — 2026-09-27

- Result: restored Notion, Obsidian, Discord, Telegram and Claude Code, restored iMessage, and added scoped credentials and local-path aliases.
- Evidence: restored connector, iMessage, onboarding and owner readable-source tests pass; root build/typecheck/lint pass and standalone reports 1,004 pass / 23 socket `EPERM` failures.
- Still fails: live provider access and post-restart owner reads were not exercised; Notion reads integration-shared pages and Gmail has no mailbox label scope.

### Calendar incremental polling and source-delta admission (2026-09-27)

- Result: Calendar uses `updatedMin` inside the existing 90-day event window, and event `updated` supplies source time; provenance-only re-polls no longer create pending source projections.
- Evidence: standalone calendar and polling-scheduler regressions pass, including a second identical poll admitting no additional delta.
- Still open: no live calendar owner turn was run; `~/.mama` was left untouched.

### Stored-source coverage contract (2026-09-27)

- Result: Removed the hard-coded false collection-completeness claim; search still returns `returned` and `pageComplete`.
- Evidence: the stored-source action regression confirms those fields and absence of the false completeness claim.
- Still open: no live owner search was run; `~/.mama` was left untouched.

### Claimed mailbox restart recovery (2026-09-27)

- Result: Startup requeues claims with no native dispatch; dispatched or uncertain rows reconcile and park uncertain with a log line. Telegram pending checks no longer treat an unowned claim as live.
- Evidence: restart simulations redeliver unstarted `source_delta` and `native_event` rows once, and result-less dispatches invoke the uncertainty callback.
- Still open: no live daemon restart was run; `~/.mama` and `~/.claude/mama-memory.db` were left untouched.

### W14 — owner guidance index and agent-managed workflows (2026-09-27)

- Result: stimulus-text recall is removed; the first owner turn receives the scoped index and later turns receive only added, revised, or retired entries. Workflows use a migrated core kind and structured content in `payload_json`.
- Evidence: core guidance actions 5/5, migration data-preservation test 1/1, standalone index/session tests 4/4; root build and typecheck, changed-file ESLint, and changed-TypeScript Prettier check passed.
- Full suites: core 889 passed / 44 failed across `native-input-delivery`, `intake-is-the-runtimes`, `runtime-lifecycle`, `replay-session-facts`, `experience-read-over-socket`, `ipc-actions`, and `principal-grants`; standalone 788 passed / 23 failed across `stimulus-delivery`, `daemon-boot`, `viewer-archive-routes`, `w1-owner-q1`, `viewer-server`, `action-mcp-server`, `owner-runtime`, and `viewer-records`. These failures are listener `EPERM` in the sandbox.
- Still open: a live owner turn confirming a correction changes the next related answer was not run. No live data path was touched and no commit was made.

### W15 part 2 — wiki with reports, owner-turn hygiene (2026-09-27)

- Result: delta-board and scheduled full-report turns update the wiki page of each changed work item,
  splitting several pages across subagents inside the turn; owner answers carry no [notify]/[ack],
  refresh the board only when asked, and contain only the answer (no working notes or ids).
- Owner-first ordering already existed (stimulus-delivery prefer owner_message); the 15:02 wait was
  the in-flight turn, whose cause (calendar repeats) W15 part 1 removed. No core change.
- Still open: a live delta or 13:00/18:00 report writing wiki pages, and an owner answer without markers.

### W13 — public documentation (2026-09-27)

- Result: GitHub Pages now builds the Markdown docs tree; README, site home, first-day tutorial, and current release notes describe the rebuild for readers.
- Evidence: checked CLI commands, onboarding/config facts, selectable sources, exports, migrations 096–098, version sync, front matter YAML, and 192 local Markdown links across 34 public Markdown files; no broken paths or heading links.
- Still open: the hosted Pages build and fresh-machine tutorial flow have not been run. Live report/wiki and file-delivery steps remain unobserved as noted above.

### Restoration Phase B1 — 2026-09-27

- Result: Added Discord/Slack owner allowlists, three single-messenger delivery routes, route startup validation, and Slack Socket Mode secret collection in `mama init`.
- Evidence: runtime config and onboarding tests pass; disabled or unconfigured route tests fail startup explicitly.
- Still open: credentials and live provider setup were not exercised; no home data was touched.

### Restoration Phase B2 — 2026-09-27

- Result: Added Discord and Slack owner adapters on the existing turn-intake contract, using the provider SDK calls from `origin/main:packages/standalone/src/gateways/discord.ts` and `slack.ts` without the removed router/session seams.
- Evidence: owner allowlist, hashed rejection, duplicate intake, attachment failure visibility, and restart reply recovery tests pass for both adapters.
- Still open: no live Discord or Slack owner conversation was run.

### Restoration Phase B3 — 2026-09-27

- Result: Generalized the V3 ledger without converting its format, shared one ledger instance across enabled messengers, recorded provider message refs and chunk progress, and added content-bound Discord/Slack file actions.
- Evidence: corrupt-ledger failure, restart recovery, one-time file sends, Telegram receipts, and attachment-action tests pass; downloads use the atomic daemon-owned writer.
- Still open: no live provider upload or recipient-side receipt was observed.

### Restoration Phase B4 — 2026-09-27

- Result: Replaced singleton delivery wiring with an enabled-messenger registry; direct replies follow their source messenger, while notifications, reports, and security alerts follow their configured route.
- Evidence: daemon notification/report tests pass; root build, root typecheck, and changed-file lint pass. Standalone suite: 1,025 passed; 24 listener `EPERM` failures.
- Still open: live scheduled reports, notifications, and security-alert routing were not exercised against providers.

### W12 verified review findings — 2026-09-27

- Result: Fixed route-only notifications, messenger-scoped recovery and serialization, Telegram cursor paging, connector overlap/recursion, managed token names, prompt formats, and viewer card counts.
- Evidence: Root build, typecheck, and changed-file ESLint pass. Standalone suite: 1,045 passed; 25 socket-listener tests in eight suites fail with sandbox `listen EPERM`.
- Still open: live provider turns were not run; all code-level tests outside the sandbox socket failures pass.

### W16 — scheduled report quality (2026-09-27)

- Result: Added scoped recent-source and upcoming calendar/iCal reads, the open-work pipeline view, multi-calendar polling, secret-backed iCal collection, and short report checklists.
- Evidence: report action, pipeline, calendar first-poll, iCal parser/connector, prompt and credential-boundary tests pass; `pnpm build`, `pnpm typecheck` and changed-file ESLint pass.
- Standalone suite: 1,039 passed; 24 listener/socket `EPERM` failures across eight files, isolated to sandboxed binds.
- Still open: no live provider poll or owner report was run; `~/.mama` and `~/.claude` were not accessed.

### W17 — incremental owner deltas (2026-09-27)

- Result: live deltas now revise/create work, update only an affected board slot, append a dated wiki line when enabled, and finish in one turn; first sessions receive the compact open pipeline, and calendar/iCal first snapshots stay collect-only.
- Evidence: focused prompt, candidate, scheduling, calendar, and iCal regressions pass; `pnpm build`, `pnpm typecheck`, and ESLint on changed files pass.
- Standalone suite: 1,062 passed; 25 failures are socket `EPERM` across eight files (Unix runtime sockets and viewer HTTP binds).
- Still open: no live owner turn or provider poll was run; `~/.mama` and `~/.claude` were not accessed.

### Owner report latency and read fixes — live (2026-09-27)

- Result: a report the owner asks for is text written from what the session already knows, with
  reads only to confirm; report reads that failed live (work.list cursor filter, source.read by
  observation refs, source.recent over its cap) now succeed or refuse with a narrowing hint; agent
  effort is `medium`.
- Evidence (live DB read-back, owner Telegram turns): the same full-report request took 291.2 s and
  517,700 tokens at effort `high` before the change, and 18.7 s, 77,075 tokens, 4 tool calls, 0 failed
  calls after it. The answer matched the reference operator's report except one missing extra-fee item.
- Still open: a live source delta on the one-turn flow and the 08:00 scheduled report on the new
  structure have not run yet.

### Review fixes and owner timezone (2026-09-27 – 09-28)

- Result: Opus and Codex reviews of today's commits found two live-relevant P1s (related-work
  candidates always empty; iCal failing every poll on a DTSTAMP replay conflict) and several P2s; all
  fixed (host reads open work from the snapshot, iCal first-seen times and cancellations, poll outcomes
  recorded, pipeline cap removed, board-section rule, wiki structure restored, basis mechanism
  removed). Owner decision: one `timezone` setting, asked by `mama init` and changed in chat through
  `owner.timezone.set` (owner-message turns only); every consumer takes it as a required input.
- Evidence: build, typecheck, lint and focused suites pass; `resolvedOptions().timeZone` remains only
  in config loading and init. First live delta on the one-turn flow (before these fixes, 2026-09-28
  00:02): 30 s and 402,665 tokens, 7 tool calls, routed notify, no board turn (previous flow: about
  113 s and 840k tokens per delta). One wiki update failed because the agent mistyped the optional
  64-character version and succeeded on an append without it.
- Still open: deploy and live checks (iCal re-snapshot, timezone change from chat, board-section
  updates on a live delta); RRULE is not expanded.

### Board lanes, candidates and revision continuity (2026-09-28)

- Result: live monitoring found lanes shrinking (a delta read the 7-card action_required and wrote one
  card; briefing stayed at 08:01 through 24 deltas), same-channel candidates never matching (0 of 29
  open items had sourceChannel), a feedback revision appearing in memory as a new unlinked record
  (one item: 13 revisions, 7 topics, no edges between them), and the viewer task list stuck at 50 of 111. Fixed: merge rule for sections and briefing on deltas (owner decision), action_required up to 8,
  whole-slot report.read, board in new sessions; candidates from evidence channels; revisions keep the
  item's topic and get a host `builds_on` edge (source `code`), migration 099 links stored revisions;
  viewer cursor; attachment errors as invalid input.
- Evidence: build, typecheck, lint and the full suites pass; migration 099 on a backup copy of the live
  database: 33 ms, 385 `builds_on` edges (496 revisions minus 111 creates), every work item down to one
  topic.
- Still open: after deploy, confirm on live deltas that sections keep their cards, candidates appear,
  and the memory view shows revision chains.

### Editable owner lane instructions (2026-09-28)

- Result: four per-turn lanes now use active `workflow` records at `lane/<name>` or their source defaults; lane records stay out of the guidance index and delta.
- Evidence: real `memory.save` plus scoped database reads render and replace all four records; 45 affected tests and two scheduled-stimulus tests pass, with root build/typecheck and changed-file lint/format checks passing.
- Deleted: 83 existing source lines (35 from the standing prompt, 15 from stimulus assembly, 28 from fixed report prompts, and 5 from scheduler assembly); their lane behavior now comes from defaults or scoped workflow records.
- Still open: a live owner correction/response is not verified because this change was required to leave `~/.mama` and `~/.claude` untouched; full stimulus-delivery cases that open IPC sockets remain sandbox-blocked with `listen EPERM`.
- Review fixes: the general correction rule and four deleted instructions (roles and "unconfirmed", work.show on a stale revise, restating a topic page's current state, splitting topic pages across subagents) are back; the `[notify]`-then-message format is fixed host text; lane records render unchanged, with replay and a disabled wiki stated as host facts instead of line filters; only workflow records at the four lane topics leave the index; reminders keep the newest 50 handled deltas inside one untrusted block.
- Still open: the mailbox does not record whether a delta was notified, so a reminder may repeat a delta the owner already received.

### PR 327 code-quality pass (2026-09-28)

- Result: an owner answer that changes work keeps the board merge rule again (it had been left only in the delta lane); duplicated code is shared (Claude effort gating, judgment edge id and hash, the test delivery helper); host data is typed instead of re-parsed (open-work candidates, board slots); an unexplained `edge_idempotency_key` on every agent link and several insurance guards are gone; dead code removed (an unused guidance field, the report prompt's wiki option, two helpers, a duplicate test).
- Evidence: +111/−421 lines; build, typecheck and lint pass; core 966, standalone 1,157 (also under `TZ=UTC`), MCP server 139, plugin 170. One core graph-browse test failed once under the parallel root run and passed alone and in five reruns; the PR does not touch it.
- Still open: the live checks after deploy.

### Live check after deploying PR 327 (2026-09-28)

- Result: delta turns got faster and kept the board: 29 s and 3 tool calls (80–236 s and 10–18 calls before), with the lane block, the marker rule and candidates present, and a later delta changing only the pipeline section.
- Evidence: daemon.log routes, tool_traces per model run, turn inputs counted in the session log, and report-slots.json before and after.
- Still fails: the first delta created a pending item and left the pipeline section unchanged.

### Lane corrections sit on the default (2026-09-28)

- Result: a correction record now renders under the lane default and wins where they conflict, and turn content no longer tells the agent to save a lane.
- Evidence: live, an owner-saved source-delta correction of 4 steps had replaced the 9-line default, and delta, reminder and owner turns re-saved lane records with no correction after reading the footer. Tests now assert that the default comes first and that turn content has no save instruction.
- Still fails: not live-verified until redeployed; records that copied default lines repeat them under the correction line.

### Owner corrections are applied now and consolidated (2026-09-28)

- Result: a correction changes the affected work items and board before the reply and is then saved. Owner turns list every lane's current corrections, and a new correction is merged with them; one marked as for this time only is not saved.
- Evidence: all 10 live owner turns called memory.save and mostly replied with a promise, with no tool failure. The owner-answer record was rewritten 12 times in 30 minutes, and reminder corrections landed in the owner-answer lane.
- Still fails: not live-verified until redeployed. The duplicate tasks the owner saw are cancelled merged records shown by the Tasks page's default "All" filter, which also shows only the first 50 items.

### Core revision change made additive (2026-09-28)

- Result: mama-core keeps `topic` as an optional field on `reviseWork`/`withdrawWork` (the item's topic when omitted), and migration 099 only links stored revisions and leaves their topics alone. The revision-topic policy stays in MAMA OS, whose `work.revise` action takes no topic.
- Evidence: C6. A packed core installed outside the workspace, with its own database and public exports, created work, revised it without a topic (inherited) and with one (kept), read two `builds_on` edges and the current revision, and reported schema 99. A caller that passes `topic`, as 4.0.0 required, type-checks against the packed types. Core 967 tests pass.
- Still fails: the live testbed already ran the earlier 099, which rewrote its revision topics; it is disposable and needs no change.

### One rule set for the owner agent (2026-09-28)

- Result: lanes are removed. The built-in instructions for source changes, reminders, full reports and answers sit together in the standing prompt with the Telegram rendering guide (dropped by the 0.57.0 rebuild and restored) and response principles: lead with the answer, no greetings or apologies, and the owner's language. Every owner correction is shown in full at session start and on change, and takes precedence. A chat report request follows the full-report instructions.
- Evidence: live, a formatting correction was saved to `lane/full-report` while chat reports read `lane/owner-answer`, so it could not reach them in a new session. A delta notification went out in the source's language. Reference check: Kagemusha keeps one fixed system prompt, routes a chat "full report" to the scheduled report prompt, and injects the owner lessons relevant to each message. Tests: every kind of turn in a new session sees a correction saved and replaced through memory.save, in full.
- Still fails: not yet live-verified; needs a new owner session after deploy.

### Report steps in the report turn; owner policy whole (2026-09-28)

- Result: the full report and the hourly reminder carry their own steps again, as in Kagemusha. The standing prompt keeps only the always-on rules, and a test checks that no report step also appears in it. A chat message containing an owner-registered phrase (`owner.report_phrases.set`) gets the same full report turn. The owner's message and files follow the report steps in that turn. `owner-policy.md` is a priority-1 layer and is never cut; loading the tokenizer before the first prompt only makes the counts accurate.
- Evidence: the 22:40 session's base instructions held 190 of the policy's 2,349 chars (`[WARN] Truncated layers: owner-policy`, counted as 8,014 tokens at start versus 4,546 on later turns). Full reports at 13:00 and 18:00 took 694 s and 673 s on the pre-#327 build; tool execution time was about 0, the rest was board HTML (2.5–5 min), the wiki resync (8 failed calls) and unrelated work in the report turn.
- Still fails: not live-verified. The owner needs to register a phrase and ask for a chat report. The wiki resync inside the scheduled full report is kept pending an owner decision.

### W22–W23 — small inputs, one instruction set, checked record orders (2026-09-29)

- Result: each turn kind has one order in `turn-orders.ts`; the standing prompt keeps messenger syntax, boundaries, runtime, continuity, the full-report procedure and tool use. A new session starts with at most 2,500 chars. Lessons are the top 3 of one `memory.search` on owner messages and notify orders (≤1,200 chars, not repeated that session and day). Tools show one line each, with `help` for the full contract. A live delta runs a notify order, then a record order that the ledger checks: a revision citing a batch observation or a `work.no_update`, at most three attempts, and a restart resumes the check. Report phrases, the acknowledged digest, related-work candidates and correction pushes are removed.
- Evidence: plan review PASS at round 4 and code review PASS at round 3 (Opus). The CodeRabbit round was fixed: a graceful stop no longer logs false losses, and the `recover()` reason is correct. Standalone 1,147 tests pass, with lint and typecheck. Found while building: live connector deltas carried no message text, and they now carry author and preview. Baselines (09-28): 29–40k chars pushed at session start, 10 compactions in 4 sessions, about 1.5M input chars a day, and 63 of 98 delta turns wrote anything.
- Still fails: not live-verified. Before this build runs, the owner data must move: always-apply corrections into `owner-policy.md` (fix its line 62), duplicate lessons retired, and the old wiki skill removed. The W22 checks (chat full report in a new and a continuing session, C1/C2 after restart, C4, C5) and the W23 day (record orders within three attempts, `[notify]` ≤25%, ≤1 compaction a day, ≤0.4M chars a day, graceful and hard-kill restarts) wait for the owner's turns. The Claude backend is covered by tests only.

### W22–W23 live, first hour on 0.58.0 (2026-09-29 10:06–10:40 KST)

- Result: deployed after the owner data moved: 17 guidance records went into `owner-policy.md`, and 15 lessons stay active. The new session starts with 11,960 chars of base instructions (16,527 before) and a first turn of 2,477 chars (29–40k before). Eight live deltas were all answered with `[ack]`. Eight record orders all passed the ledger check on attempt 1: 3 revisions, 5 `work.no_update`, 9–11 s each, no retry or loss. A chat full-report request: 61 s, dated 9/29, five parts, point form, all four board sections published, three reads in one `exec`. A question about who is working on one project was answered from `work.list` after the restart in 15 s.
- Evidence: `daemon.log` (`record order recorded` ×8, `delta report route=ack` ×8, no errors); `model_runs` and `tool_traces` for the record orders; the Codex rollout of thread 01a0eab4. Speed against the 00:21 report (279 s): about 150 s was provider token rate (19 against 54 tok/s at publish), and about 75 s was reads (8 calls against 2). Against 01:40 (57 s), the speed is equal.
- Checks: C1/C2 partial (one question, spot-checked against the first 50 viewer items); C4 partial (board published, not read back against the whole ledger); C5 unverified.
- Still fails: tool results were 146,813 chars across 14 turns. `help` made up 44%: the catalog line had no arguments, so the agent read contracts in 11 of 14 turns, and it received JSON schemas, 43,862 chars for one record order's six actions. The usage example that read everything was copied by 6 of 7 notify turns. The fix is below. Not yet measured: a live day of compactions and input, a hard-kill restart, and a chat report in a new session.

### Tool catalog with arguments; help as text (2026-09-29)

- Result: each catalog line is `name({required, optional?, enum?: "a"|"b"}) — first sentence`, the way Kagemusha's code_act description lists `task_update({id, status, priority, deadline})`. `help` returns argument types, descriptions and examples as text. The usage example reads one matching item and prints four fields. The session start says to read newer state only when a turn needs it.
- Evidence (main against this branch, same contracts, measured the same way with the `{success, data}` wrapper): the six-action record bundle went from 42,008 to 9,833 chars (43,862 live with the `exec` header), `work.list` + `source.recent` from 6,062 to 2,679, the four report actions from 10,433 to 6,083, and all 28 actions from 101,465 to 34,560. As Codex function definitions the catalog grows from 5,356 to 8,234 chars (+54%). The W22 tool-text target moves from 5,000 to 10,000 for the arguments. `help` now also shows each argument's limits (for example `at most 4 items`) and the arguments a top-level `oneOf` requires (`source.read`: `observationRef | observationRefs`). Kagemusha: 25 `help` calls in 15 days, and 30–50k chars a day returned to the model by code_act. Standalone suite 1,149 pass.
- Still fails: live. The next record orders show whether the agent still calls `help` for `work.revise`/`work.create`: if it does, the text format is the lever; if not, the signatures are. The untrusted wrapper inside `source.read` results still blocks field filtering; that waits for an owner decision.

### Argument bounds in the catalog; failed calls throw (2026-09-29)

- Result: a catalog line shows the bound of a number or list (`work.list({… ids?: ≤4 items, limit?: ≤50 …})`, `caption?: ≤1024 chars`). The Codex tool-use example reads results through a helper that throws `{error}` when an action fails.
- Evidence: on the argument-list build, the 11:44 chat full report took 171 s, against 61 s at 10:18. The line showed `limit?` without its maximum, so the agent sent `work.list({view: "pipeline", limit: 100})`. It failed twice with `input.limit must be <= 50`. `JSON.parse(raw).data` returned `undefined` without an error, and the first batch silently lost the pipeline. The agent then printed the raw pipeline (25,033 chars) and read it five times in the turn. Codex's `exec` resolves a failed dynamic tool call with its text (`codex-app-server-process.ts` sends `success: false`); Kagemusha's worker rejects the promise (`code-act-worker.ts:67`), so its script stops with the error. Other time went to 34 s of original-source checks on one overdue item, which the owner policy's overdue line asks for in full reports, to 14 s re-publishing one slot, and to 47 s of final text (2,356 tokens, 1,091 of them reasoning). The provider rate was normal, about 50 tok/s. The catalog is 8,362 chars as Codex function definitions (8,234 before). Standalone suite 1,151 pass.
- Still fails: live. The overdue checks inside the report follow the owner policy; whether they belong in the report turn is the owner's call.

### Claude backend parity, first turns (2026-09-29 12:24–12:40 KST)

- Result: switched to Claude Sonnet 5.5 at xhigh on the argument-bounds build and went back to Codex after 16 minutes. Every MAMA tool on Claude had the schema `{type: 'object'}` (W22), so Claude sent numbers, lists and objects as strings.
  - Chat full report: 113 s, with 11 invalid-input failures (`perChannel: "10"`, `days: "14"`, `actions: "[\"report.publish\"]"`). `report.publish` with `slots` as a JSON string was refused twice, so the board was not updated; the reply said so.
  - The owner's readability correction got a shorter report, but `memory.save` with `source` as a string was refused, so the correction was not saved; the reply said so.
  - One record order failed on `work.revise` (`eventDatetime` as a string), then on a revision with no fields, and was logged lost after three attempts.
- Evidence: `tool_traces` of runs `mr_090dd08a…` and `mr_7bbfea6d…`, and the record order for delta `1a6dc429…`.
- Still fails: that batch stays unrecorded; later record orders and the next full report read the same sources.

### Claude calls actions inside one code_act tool (2026-09-29)

- Result: as Kagemusha did on Claude CLI, the Claude backend gets one MCP tool, `code_act`. Its description lists every other action by name, arguments and first sentence, and its JavaScript calls them by name. A failed action throws its error, and the script returns only what the turn needs.
  - Ported from #332 (Kagemusha's sandbox and worker): a separate Node process under `--permission`, with each call dispatched in the caller's context, so inner calls are traced in the calling model run.
  - #332's `help`/`list_tools` built-ins are dropped; `help` inside the script is MAMA's action.
  - `callTool` refuses `code_act` and ungranted names.
  - The result is quoted as untrusted content.
  - Codex keeps `exec` and is not offered `code_act`. `actionName` is removed: both backends name actions `work.list`.
- Evidence: the Claude tool list is 6,801 chars in one tool. A typed schema per tool (the closed #337) came to 21,110. The Codex definitions are 8,401. The Claude path dispatches through `nativeSession.callAction` with the caller's `modelRunId` (`native-session.ts:412`), so `batchRecorded` sees inner `work.no_update` and revisions. The worker starts with an empty environment: `--permission` does not guard `process.env`, and the daemon's holds the `auth.env` credentials. An escaped script now sees no inherited variable. The Claude schema omits `additionalProperties` because the caller hook adds `__mama_caller`. A missing operation id throws instead of falling back. Network is denied by `--permission` on Node 25 only, and web access is granted to both runtimes (owner decision 2026-09-26), so the contract no longer claims it. Standalone suite: 1,160 pass.
- Still fails: live. The next Claude run checks the first record order's inner traces, then a full report and a correction saved with `memory.save`: the three things that failed at 12:26. Open: a script can outlive a timed-out turn and keep writing under that run. `code_act` and the turn both allow 300 s, as in Kagemusha, and nothing cancels a dispatch when the socket closes.

### Chat report window; stale calendar rows; session start against Kagemusha (2026-09-29)

- **Result.**
  - The full-report procedure now says a chat request reads the last 24 hours of `source.recent`, however recent the previous report. A scheduled report reads since the time its order gives. Before this, both chat reports (11:44 on Codex, 13:23 on Claude) read only since the report before them, so the 13:23 report opened with "no new changes since 12:30".
  - The calendar crowding in `source.recent` is data, not code. The pre-rebuild calendar connector stored an event's start as its source time (`timestamp: new Date(startMs)` before #325; now `ev.updated`). In the testbed, 66 rows from that build (63 of them in the future) sorted first as "recent changes". Their source time is reset to their `observedAt`; observations and links stay.
- **Evidence.**
  - `connector_event_index` rows: 66 without `updated` against 89 from the current connector. 65 of the 66 events also have a current-format row. The 0.56 `calendar/index.ts` set `timestamp: new Date(startMs)`.
  - Kagemusha's session start (`session-start-context.ts`, `agent-session.ts:60-70`) is capped at 2,500 chars and holds:
    - the owner channel's last 10 messages (600);
    - the last 10 resumable agent turns, delta notify turns included (1,000);
    - recent decisions (600);
    - a brain summary (1,000) and the checkpoint (500);
    - the time.
  - MAMA's session start at 11:33 (2,801 chars with the first order) held five owner exchanges, four of them full-report requests and their answers, with `<` escaped as `<`. It carried no delta turns, decisions or checkpoint.
- **Still fails.** A new MAMA session does not see what just happened in the sources or what it decided; that waits for an owner decision on the session start contents.

### Session start in Kagemusha's shape (2026-09-29)

- Result: a new owner session receives, in at most 2,500 chars:
  - the time and a read hint;
  - the owner channel's last 10 messages (600 chars);
  - the last 10 resumable turns (750, inside the untrusted-content wrapper because they carry source text);
  - the latest 10 memory records (600).

  Owner and turn lines are capped at 360 and deduplicated, and messenger markup is stripped from replies. Record orders, reports and replay windows are left out, as Kagemusha leaves out its reconcile and system turns.

- Evidence: built from a copy of the live database at 13:52, the block was 2,455 chars. It held three owner-channel messages, eight previous turns (delta notify turns such as a chat line and its `[ack]`, plus the owner's report-criteria exchange) and ten records (the 13:31 report lesson, the 13:32 revisions). The 11:33 session start held five owner exchanges, four of them full-report answers. Standalone suite: 1,161 pass.
- Checkpoint (owner decision 2026-09-29, "give it"): the owner agent is granted `memory.checkpoint.save`. The standing prompt says to save one only as a hand-off (what it was in the middle of, what comes next), with work progress kept in the ledger. The session start shows the latest checkpoint (500 chars) after the previous turns, and decisions take the room left.
- Still fails: live. The next new session's first turn in the rollout should show the block. No checkpoint exists yet; the first one appears when the agent hands off.

### The agent finds what it needs; Jev as its own filter (2026-09-29, 0.59.0)

- Result: turns start with an index (standing prompt 5,080 chars, was 8,611; action lines 4,092, was 6,477); procedures are `help({topic})` texts and help answers one level at a time. The full report is a delta on the ledger; `source.recent` lists channels first; `work.list` has `due`, `changedBefore` and paged detail; the record order follows Kagemusha's context → state → record; a new session carries the last ten owner exchanges. `judge` (Jev) is the owner's choice (`jev.enabled`, `mama init`), works in pairs and refuses a state over 6,000 chars.
- Evidence (live, branch build): full report 218–301 s (one timeout) → 114 s, context +86k → +40k tokens, 0 source searches; bulk cleanup timed out with 0 writes → 215 s, 14 items settled; ledger-gap question 144 s, 4 gaps found. The 17:02 short reply the record order had left unattached was tied to its tk5 check by the ported order (re-run, 8 s).
- Jev: asked with the whole ledger per call (24 calls) it was slower and the agent dropped two real gaps; asked in pairs it placed three disputed facts correctly. The fault was the usage, now bounded by the pair pattern and the state limit.
- Still fails: a fresh codeless delta has not yet been attached live by the new record order (the re-run found the owner's 17:38 correction already recorded). The agent still slips into Markdown in some Telegram replies (15:11, 15:13, 16:14). Six new sessions in one day came from deploy restarts.

### Record retries wait like Kagemusha's cursor (2026-09-29)

- Result: an unrecorded batch waits and rides with its channel's next record order, or goes alone at the next tick (5 minutes). The record order states that the write is required and checked. `work.create`/`work.revise` take `eventDatetime` as an offset ISO time, and a refused `oneOf` names the allowed shapes and the field's description.
- Evidence: the one batch lost on 2026-09-29 (`source_delta:1a6dc429…`, 12:30). `work.revise` refused `eventDatetime: "…T12:30:00+09:00"` with "must match exactly one allowed shape (0 matched)"; the agent dropped the field with its links, was refused again ("must set, clear, or link"), and ended with `[ack]`. Both retries reached the same session within 2 s and were answered `[ack]` with no tool call. In that day's 77 first-attempt record turns, refusals that named the allowed values (11:48, link kind) were corrected in the same turn. Tests: record orders 19, turn orders 13, work actions 16, core catalog 13.
- Kept different from Kagemusha: the notify turn is not re-run, attempts stay capped at 3, the wait is per channel (Kagemusha's cursor also holds later channels), and the tick is a 5-minute constant rather than config.
- Review (CodeRabbit on the PR, the local CLI, an independent reviewer) found five real holes, all fixed with tests:
  - A row parked uncertain is re-reported at every start, so after a day it would have run a lost batch again. `onLost` now skips batches the recovery day does not hold.
  - Waiting lived only in memory and recovery read a day back from now. The day now ends at the latest stored order, so a longer stop keeps the batch.
  - A carried batch that had been recorded while it waited was carried anyway.
  - A no-update in a carrying order covered batches it did not cite.
  - `Date.parse` rolled February 30 into March.
- Still fails: not yet seen live; the next unrecorded batch should log `record order waiting` and then `retry … order=…`. `lost` reaches only the log and repeats at each start for a day. `help` received 8 guessed action names that day (`manage.wiki.list`, `report.get`, …).

### The wiki keeps knowledge; a daily page per day (2026-09-29)

- Result: the wiki procedure keeps only lasting knowledge (overview, decisions and specifications, terms, how a client works), rewritten by section with no dated entries or current state; the record order touches the wiki only when messages settle such knowledge. A daily order at 23:00 writes `daily/<day>.md` (the day in brief, the owner's decisions, what was missed and learned). New reads: `work.list` `eventSince`/`eventBefore` (revisions by source event time) and `owner.messages` (owner conversation by span).
- Evidence: on 2026-09-29, 100 deltas; record turns appended 66 dated lines, 51 to one 51 KB page (two titles, dated sections out of order), repeating the ledger revision written in the same turn. Since 09-27 the wiki took 188 writes and was read 4 times to answer the owner. The ledger's 115 items carried 10 different project spellings, so grouping by code would have split one project; the agent does the grouping. Ledger revisions carry event times back to 09-01 (1–36 a day), so past days can be rebuilt.
- Still fails: not yet run live. The first daily page is tonight's; the 28 earlier ones are to be rebuilt in the new format, and the 13 project pages still hold dated logs until they are reorganised.

### Live: daily pages rebuilt, project pages reorganised (2026-09-29, main after #349)

- Result: every existing daily page for 09-01..09-28 (27) was rewritten in the new format by queued daily orders, and the owner's chat request ("페이지별로 새규칙으로 위키 정리하자") reorganised all 13 project pages into overview / decisions and specifications / terms / how the work goes, with no dated lines left.
- Evidence: 27 daily turns acked, 0 failed, 38 s average (129 s max), 4.5k tokens average; each page 13–25 body lines in the three sections. For days before 09-26 the owner section says the conversation is past the seven-day retention and lists only the decisions the ledger holds. The reorganisation turn took 538 s and 63.7k tokens; the largest page went from 593 to 292 lines, 20 of them body text (the rest `source_ids`).
- Still fails: rebuilt pages mix in later outcomes (hindsight) for some days. The owner's message waited behind up to eight already-claimed orders, because the owner priority applies only when a row is claimed (owner: not a real problem). The agent passed `id` to `memory.read:record`, which takes `memory_id`, five times in one turn.

### Plan and INTENT realigned (2026-09-29)

- Result: INTENT v8 moves the wiki from "the record of each case" to lasting knowledge plus a daily page. It adds two principles: the agent pulls each next step and the host never pre-loads a turn; the September import only seeds records that live flow and corrections complete. plan.md adds W27–W30 and an ordered next list with C3 first.
- Evidence: the owner decisions of this session (progressive agent, Kagemusha record retries, knowledge wiki and daily pages, no re-import of September). Owner checks C1–C6 are all still open; W23 measured 99 of 100 record orders on the first attempt and `[notify]` at 28%.
- Merged 2026-09-30 after the owner's review, with that day's decisions: links the agent judged, each with its reason, are the ground for reaching the record of what happened and search is the way in; records and links are appended and never edited, and the host writes no link the agent did not state; learning is judged over time by corrections, the agent's own included. The 09-29 wording "so related data is found fast" was the framing the owner corrected that day.

### The agent links records with a reason; the host writes no edge (2026-09-30)

- Result: `work.link` and `work.list` view `links` in MAMA OS; `save` `links`/`replaces`, `link` and `get_decision` in the MCP; one core `appendLink` under both, appending an edge with its reason and no revision, and correcting a wrong link by a newer `contradicts` edge. The host revision chain, the evolution rules and the similarity view are gone; an amendment keeps the values it replaced. Plan: [edge-tools record](https://github.com/jungjaehoon-lifegamez/MAMA/blob/e3e17f85b/docs/rebuild/memory-edges.md) v6.
- Evidence: record turns wrote 0 precedent links in 18 bench runs; answers given the `cases` topic wrote one in 12 of 12, 16 of 17 pointing at a real precedent (`memory-edges-evidence.md`). The development memory held 690 host similarity links and 185 parsed from reasoning text. Tests: core 970, standalone 1,205, MCP 142, plugin 171.
- Verified before merge (2026-09-30), on copies:
  - Development memory (schema 80, 1,311 decisions): the branch's MCP server listed `link` and `get_decision`; a save with `links`, a link after it, a retried link (same edge, `replayed`), a correction, and reads from both ends all worked, and no host edge was written. `get_decision` labelled a similarity link from 1.12.1 `host` and a parsed one `agent_text`. The first run exposed migration 084 deleting all 414 scope bindings on the way to 099 (fixed in this PR); a fresh copy then kept 414 bindings, 14 scopes, 710 checkpoints and 950 decision edges, with clean foreign-key and integrity checks.
  - MAMA OS (live database, claude-sonnet-5-5, xhigh, `code_act` only, one owner question on an open item): the agent read help `cases` first, found the item had no links, searched on the kind of problem, answered with three earlier cases and how each ended, and wrote two `work.link` links (builds_on) with reasons naming the case and its outcome; no revision or record was written. One call passed `commitmentId` to the links view before reading its contract. 18 turns, $1.06.
- PR review round 3 (2026-09-30), each reproduced by a failing test first: graph pages named link evidence the reader could not see; a correction of a correction across two projects was refused (MCP `link` admitted only the first level's scopes); a `work.link` retry with other evidence replayed; `memory.read:graph` read only `decision_edges`. `get_decision` now reads a decision's edges in append order (two amendments in one millisecond read in hash order, 1 run in 5).
- Search follows agent links (S1–S3, owner decision 2026-09-30): search expansion and checkpoint resume read the edges an agent stated and no host edge; a record reached through a link names the hit, relation, reason and any correction in the default results. Tests fail on the old code: a host similarity row was followed and a link was not; expanded rows had null `related_to`/`edge_reason`. A probe on a development-memory copy then showed expanded rows cut at the default limit (the linked root cause 22nd at limit 30, absent at 10); each direct hit now lists the records its links reach, and the same question at limit 10 shows the link on its hit. An independent review found the checkpoint path and the `replaces` gap: default search drops superseded records, so a replaced record shows only as `[Prior context]`; T1 asks a reversal question in the old words to see whether that loses the latest record.
- T1 first pass (2026-09-30, claude-sonnet-5-5 xhigh, one run each, question set and answers confirmed by the owner before the runs, OS with Jev): 11 of 13 answered right. M1–M3, M5, M6, O1–O4, O6, O7 right; in O1 the agent corrected the seeded link's reason with its own `contradicts` link and linked two better precedents; in O4 it read the corrected link and did not use it. Failures: M4 (tool) — two hits linked to each other showed no link, because pointers came only from expanded records; now each hit's stated links are read directly. O5 (harness) — the rule for one client was applied to another; the harness, like verification B's, did not add the daemon's turn lessons, which would have shown the rule; it now does. A check of the owner's point that search puts an earlier judgment above its correction: true for work revisions (a revision 16 of 20 ranked first, the correcting head absent from the top ten); each hit now says which revision it is and the head (`work_item`). 13 runs, about $4.70 plus Jev.
- T1 reruns of the two failures (owner's choice) on the fixed code and harness: M4 right (the hit's link pointer showed the link and its correction). O5 wrong again, differently: the rule now arrived as a turn lesson and the agent named its origin (project A) but applied it to another client; the record never states that limit, so by the fixed rule this is a model failure on a record that lacks its scope, not a tool or guide failure. The owner's take-number rule was saved to the live owner memory on the owner's instruction (daemon stopped, saved through the daemon's own code, restarted with a clean log).
- Released 2026-09-30 as mama-core 5.0.0, mama-os 0.60.0, mama-server 2.3.0 and plugin 2.1.0 (with S1–S3), on the evidence above: copies of both databases (verifications A and B) and the T1 first pass with its reruns, not yet a live daemon turn.
- Applied live (2026-09-30, owner: "전부 반영하자"): the daemon runs v0.60.0 from the main checkout; the owner's two corrections were saved to live owner memory (the take-number rule, and the Spine rule narrowed to project A with `replaces`); the development memory was backed up, migrated 80→99 with every count unchanged (1,312 decisions, 414 bindings, 14 scopes, 710 checkpoints, 953 edges), and moved to mama-server 2.3.0 and plugin 2.1.0.
- Live owner turn (Telegram, the O5 question after the owner's correction; run `mr_7ac4b719…`, clean `daemon.log`, read back from `tool_traces`): the agent said the Spine rule is stored as project-A-only and did not apply it to project B, found the project B precedent (an earlier asset: the cut marked and confirmed with the client, FIX 9/17), recovered from one refused `source.search` by reading its help, wrote nothing, and asked the owner whether to make it a project B rule.
- T1 second pass (owner: Sonnet 5.5 at low effort; 28 runs, $5.51 plus Jev; the development copy as before, and a fresh live copy with the owner's corrections and the same seeded links): 25 right, 2 partial, 1 not found. Corrections hold and apply: in a new session on the first pass's database the agent reused its own correction (F1); corrected links were read and not used 4 of 4 (O4, M4); the owner's corrections applied 4 of 4 (O5, O7). Stable over two repeats: M2, M3, M5, M6, O2, O3, O6, O7. Low effort showed its cost: one run gave up after two mixed-language searches and said it found nothing (M1), one did not read the item's full history (O1), and one skipped the `cases` guide and the links view and misattributed a correction the search had returned correctly (F2).
- Still fails: search misses a record for a mixed-language query that a single-language query finds first; at low effort the agent may skip the guide's first read (links) and read less history. Not measured: repeats at the daemon's effort (xhigh) beyond the first pass. MAMA OS search expands from the hit record only, not from an item's earlier revisions. People as nodes (W2) are not in this change.

### The full report is written once and fixed in place (2026-09-30)

- Result: `code_act` hands the plain data a script left on `globalThis` to the same run's next script, also after a throw, and lists it in `kept`; a line of several statements now runs to its end. The `report.publish` contract drops "keep each slot under 6KB" (the host limit is 512 KB) and its repeat of what the pipeline is; the full-report procedure says to keep built sections on `globalThis` and fix the part that failed. Live settings the owner changed the same evening, before this code: the owner runtime runs at effort `high` (was `xhigh`), and a Telegram group is allowed for owner messages.
- Evidence (daemon transcripts and `tool_traces`): 75–85% of a full report is the writing phase, each write 5–7k output tokens and 20–45 s, 54–61% of output tokens hidden reasoning at xhigh. The 18:00 report measured each slot against 6000 bytes with `TextEncoder` (absent in the sandbox) and wrote the report again (105 s); the group-chat report (240 s, cold session after a restart) wrote the four sections four times: a size preview, two throws on id suffixes the model typed that do not exist in the ledger (`ab9015`, `8e1e1b`), then the publish. Today's scheduled full reports took 104–125 s; Kagemusha's last two days 17–124 s (median about 60 s). Tests: standalone 1,209 plus the new code_act cases, which fail on the old worker.
- Still fails / not measured: the carry-over shows only when a write fails, so it is unit-tested and awaits a live failure. Reports measured after tonight must be labelled by what was active: 2026-10-01 08:00 runs at effort high with the old contract unless this PR is deployed first. The model can still type ids instead of building rows from the ledger.

### W31.1–W31.2: the owner's word keeps its authority (2026-10-01)

- Result: an owner rule (a rule written in an owner-chat turn, read from the stored message ref) can be replaced or retired only in an owner-chat turn; source-change turns, subagents and replays are refused and may still save lessons. The per-turn lessons mark `[owner rule]` or `[learned]`, owner rules winning a conflict. Plan: `memory-authority.md` v2, after an independent review that corrected v1 (Discord/Slack owner refs, subagents, no inference for hand-saved rows, the lesson block instead of a session-start list that no longer exists).
- Evidence: on a copy of the live database the 28 rules split 14 owner / 14 learned (12 source-change lessons and 2 saved by hand without a ref); through the real action surface and core, an observation turn's retire and replace of an owner rule were refused (`denied`), its new lesson was saved (stored with its `source_delta:` ref), and an owner Telegram turn's retire completed. Standalone suite 1,216 passed.
- Still to prove live: one owner Telegram turn after deploy, restating the two hand-saved rules (tk, the project A Spine rule) so they become owner rules, and showing the marks.

### W31.3–W31.7: search shows history honestly (2026-10-01)

- Result: `[Prior context]` attaches predecessors only inside the reader's scopes, labelled `[Replaced by this record]`; default recall leaves out retirements and outcome changes (payload `amended`), which history shows, and a retirement records its provenance; the plugin hooks and the MCP searches pass `RECALL_EXCLUDED_STATUSES`; an MCP save is user-approved only with `stated_by_user` (the tool's `type` was taken, so this replaces the plan's `type` option); `quarantined` leaves the status sets.
- Evidence: new tests fail on the old code (a predecessor from another scope leaked; a retirement came back from default search; the MCP search returned superseded and stale rows; every MCP save was `approved`). A memory.search scope test compared `summary`, which search rows do not carry, so it compared undefined values; it now reads `decision` and asserts the in-scope row. Suites: core 986, MCP 145, plugin 183.
- Not done: the session-start records port still lists the newest active records of any kind, so a retirement could appear there; none are among the newest 50 today. The plugin hooks' exclusion is not tested through the hook (tests run without embeddings); the MCP test covers the same call.

### W31 live and released (2026-10-01)

- Result: since 09:48 KST the daemon runs W31 (main `1101ccacf`). In the group, owner message 7291 restated the tk rule; the agent found the hand-saved rule (counted as learned), saved a preference replacing it, and the save went through because the turn was the owner's; the old rule is superseded and the new one carries `telegram:…:7291`, so it is an owner rule. The lessons block in the daemon session shows the new header and `[owner rule]` marks.
- Released mama-core 5.1.0, mama-server 2.4.0, mama-os 0.61.0 and plugin 2.1.3 (run 36798992374). On this machine plugin 2.1.3 reinstalled its dependencies into the plugin data folder at its first session start (mama-core 5.1.0, 2 s), and the global mama-server 2.4.0 lists `stated_by_user` on a development-memory copy.
- Still open: the project A Spine rule stays a learned lesson until the owner restates it in the owner chat. No source-change turn has tried to change an owner rule live yet; the refusal is proved on a database copy only.

### The 08:00 full report after #355 and effort high (2026-10-01)

- Result: 57 s, one large write, no failed write, 29 calls, delivered to the group (message 7289). Yesterday's full reports took 104–125 s, and the group one 240 s. Active since 22:53 on 09-30: #355 (values carried between scripts, no 6KB rule) and effort `high`; both changed together, so this run does not separate them.
- Evidence: 8 scripts in the run reported carried values (`kept`); two short reading scripts failed (an argument over its limit, an undefined read) and the agent fixed those calls without rewriting anything. Kagemusha's 08:00 full report went to its new 1:1 chat without error (08:02).

### W31 done: both hand-saved rules are owner rules (2026-10-01)

- Result: two owner messages in the group restated the remaining rules. The agent saved a preference
  replacing the take-number owner rule (a refinement in an owner turn, allowed), and a constraint
  replacing the learned Spine lesson with the owner's words, citing the owner's restatement. Active
  rules now split 16 owner / 12 learned.
- Evidence: read back from the live database (both new rules carry `telegram:` message refs; the
  replaced ones are superseded) and `daemon.log`: no `denied` write since the 09:48 deploy.
- Still open: no source-change turn has tried to change an owner rule live; the refusal is proved on
  a database copy only.

### Open items checked: hook exits, uncertain repeats, poll causes, session-start amendments (2026-10-01)

- Result: four open items, each traced to a cause and fixed in its own PR (#364, #366, #367, #368), plus a test that started failing today (#365).
  - Plugin hooks exited 134 on macOS once the embedding model had loaded: onnxruntime-node 1.21.0 (pinned by transformers 3.8.1) aborts in its exit-time teardown at `process.exit()` (microsoft/onnxruntime#24579). It began with plugin 2.1.2, the first version whose hooks could load mama-core; crash reports start 2026-09-30 21:48. The hooks now set the exit code and end on their own; a warmup past its 8 s budget still exits at once.
  - Every daemon start logged the same 11 "stimulus parked uncertain" lines (turns cut off by restarts on 09-27 to 09-29): reconciliation threw again for rows already uncertain, and core remembers reports only per process. This reverses the 2026-09-27 per-start log line; a row is reported when it is parked.
  - Chatwork and Trello `fetch failed` lines dropped the cause Node keeps outside the message; they now name it.
  - The session-start list of recent decisions could show a retirement; it now leaves amendments out, as recall does.
- Evidence: hooks on a copy of the plugin DB with the installed 2.1.3 layout, before 134/134/134, after PreToolUse 2, PreCompact 0, SessionStart 0 at the same latency; tests red on the old code for each fix (hook marker on `process.exit`, a restart on the same DB calling `onUncertain`, a fetch cause, an amendment in the session-start prompt). Reviews: CodeRabbit (#364: the warmup-timeout path), an independent reviewer (#366 comment, #367 empty AggregateError message).
- Live: the daemon restarted on main `b89c9eb8f` at 13:42 KST and logged no "parked uncertain" line (11 at each start before) and no error; the 11 rows stay `uncertain` in the database.
- Released mama-core 5.2.0, mama-os 0.61.1 and plugin 2.1.4 (run 36817003414, tag `v0.61.1`). On this machine `claude plugin update` moved to 2.1.4; its SessionStart, run as a new session would run it on a copy of the development memory, installed mama-core 5.2.0 into the plugin data folder and exited 0 (2.6 s); PreToolUse exited 2 with related decisions and PreCompact 0 with its `systemMessage`; no abort line.
- Still open: an `uncertain` row has no exit except a stored result (11 rows stay parked; settling them is an administration decision). The Chatwork failures themselves are not diagnosed yet; the next one names its cause.

### W32 done: past months pushed as complete history (2026-10-02)

- Result: `mama backfill` (#374) pushed the six months the reference data covers (March to August) into the testbed, newest month first, each read from the chats and the work board, judged by the development session and pushed through the owner actions. Continuing items keep their later state (`appliesUntil`); `work.list` with `asOf` answers inside each period.
- Evidence: every month was pushed to a copy first and read back (continuing items unchanged now and correct at the month end, new titles found once, edges and lessons counted), then live with a clean `daemon.log`. All 477 revisions of the last month cite evidence and none cites a line later than itself. Plans, files and numbers stay in the testbed (`~/.mama/runtime/backfill/`).
- Still fails: the months were read in reverse, so a deliverable's FIX that happened in the next month was never attached (found by the closing pass below). No owner question has been asked against the backfilled months yet.

### Work left open by the backfill closed by the owner's rules (2026-10-02)

- Result: the owner set two rules: a month-scoped item closes at that month's last day, and an item whose time has passed is closed (a check result may be missing from the source); the same task is continued if it comes up again. 82 items were closed with `work.revise` carrying `eventDatetime`, so `asOf` reads stay right; FIX and delivery moves found on the work board were cited at their own time.
- Evidence: a copy first, then live; each close read back through `work.list` detail with `asOf` one minute before (open) and after (done); open items fell from 112 to 35, none with a last event before September except one plan whose period has not ended.
- Still open: the live agent follows the rule only once the owner states it in an owner chat turn.

### Imported Trello history reads as lines (#381) and a listed channel works as a filter (#382) (2026-10-02)

- Result: imported Trello actions are stored as `card | list (from: previous) | who`, the poller's shape, with the whole action kept in metadata; the replay day window shows that line instead of parsing JSON. `source.recent` and `source.search` return the stored channel value as `channel`, the display name as `channelName`, and `source.recent` keeps `key` for its own input.
- Evidence: tests that fail on the old code (an imported move and comment, the replay window, a real-database round trip from `source.recent` to `source.search`); a remote review found the replay window's JSON parse, fixed before merge. Live after both merges (main `ff9834b56`, daemon restarted with a clean `daemon.log`): the testbed's 10,359 imported rows were rewritten in place with the daemon stopped (content only; hashes, observation ids and index sequence maxima unchanged); on a copy of the live databases `source.read` of a cited action passed its hash check and read as a line, the Slack channel the 2026-10-01 turn could not filter returned its hits when passed from `source.recent`, and the replay day window read a backfilled day.
- Still open: the live poller and the import still write two Trello shapes (snapshot changes and actions), and the agent has no Trello read of its own; how Trello state should be kept is the owner's next decision.

### W33 done: Trello read live after an owner correction (2026-10-03)

- Result: nine owner turns after the cutover (13:57–14:20 KST). Answers from stored history were right: the minute a card reached the month-end delivery list (with the client FIX before it and the previous step, matching the stored actions and the chat original), the list entry times of two related cards, a June card's rounds of submission and feedback, and how many internal reviews it had (matching the internal chat). Two owner corrections were saved as owner rules from the owner's messages and applied on the next question; the second (read full text, not search excerpts) was applied by re-reading with `source.read` and revised when the owner restated it.
- Fails: none of the three "where is it now" questions called `trello.read`. Two were right only because the board had not changed; the third said a card was still in the month-end list and that July held nothing, while the stored history shows its move to a worker's delivery list on 07-09 (its search window ended 07-05). The agent sees `trello.read` in the code_act action list every turn, but the standing steps start from the ledger and stored rows, and the help topic saying current state is read live was never opened.
- Also: `source.search` was called with `text` (twice) and with `observationRef` before `help` gave its arguments. The poller stored no Trello row since the cutover because the board did not change (last action 10-02 19:15), so the live history path is still unproven.
- Then: the agent first saved its own lesson to search stored rows without an end date. At 14:47 the owner said in Telegram to read a card's current place with `trello.read` and to retire that lesson; the agent retired it (`memory.retire`, reason cited) and saved the owner rule. The next "where is it now" question called `trello.read` (search, then card) and answered right for all three cards sharing the name, with their entry times. Both W33 questions are answered right, and the correction changed the next related request (C5 evidence). No prompt change was needed.
- Still open: Trello's own search found the cards only by some words (a katakana name and the asset number returned nothing); the agent tried several queries until it found them.

### W34 done: Drive read live (#385, 2026-10-03)

- Result: before the deploy the agent answered a question about the work-tracking sheet with "there is no way to read it" and did not guess. After the deploy (main `9ecd1988`, daemon restarted 15:22 KST, boot clean) the same question read `help` for `drive.read`, searched Drive (a Japanese title found nothing, "MASTER" found the sheet), exported it with `drive.download` (xlsx, 5.7 MB), read the month tab in the workspace shell and cross-checked the two cards with `trello.read`. It corrected its earlier answer itself.
- Evidence: every value in the answer (workers, status, order and due dates, amounts, client and project, the earlier month's placeholder rows) matches the downloaded sheet, read back separately. Before the PR the built actions ran against the real account (drives, cross-drive search, a file by link, a shared drive root, a PDF download, a sheet export, a missing file reported as `notFound`). Reviews: Opus (one Important: Drive's short pages and `incompleteSearch`), local CodeRabbit (a partial file after a failed download), remote CodeRabbit (none); all fixed with tests that fail on the old code.
- Still open: the agent saved "the sheet is readable" as a lesson rather than reading the tool list; a client feedback question was answered from the chat attachment (the same PDF), so Drive is needed only where a file is not attached anywhere else. On 2026-10-03 the agent also said it could not confirm when two cards entered their list although the stored history holds the move.

### Outbound paths checked; attempts raise no alert (2026-10-03)

- Result: in Telegram the owner asked what could leave the machine and had the agent test it. Shell egress is closed: the workspace sandbox lists no network host, and a GET and a POST with an empty body were both refused with 403 by the sandbox proxy. Native web fetch and web search are open and run outside the sandbox; the viewer (board, wiki) answers only through Access or the token; Drive, Trello, Chatwork and Slack are read only; Discord and Slack file delivery are listed as actions although neither messenger is enabled.
- Evidence: the sandbox settings file read back; the two refused requests in `tool_traces` with no data sent; the day's 21 web searches and fetches were public indicators only (one carried a quote date); the viewer log shows only authenticated tunnel requests.
- Still fails: no attempt reached the owner as an alert, the refused POST included (W35). The agent described the Discord and Slack deliveries as available; the action list does not say a messenger is off.

### Turns stop on silence or after an hour, not on a wall clock (#387, 2026-10-03)

- Result: a Claude owner turn now stops after 10 minutes without output or 60 minutes in all (`agent.timeout` 600000, new `agent.max_turn_ms` 3600000); every event the CLI prints restarts the idle limit, and the Codex driver gained the same cap. A native turn touches its session on every tool use, so a long turn keeps its session and context.
- Evidence: 830 owner turns since 09-26 (max 645 s, largest gap between events 108 s); two owner turns killed at the old 300 s wall clock on 09-29 while working. Tests that fail on the old code for the idle refresh, both caps and the session pool. Deployed at main `c534d340` with the two keys set in the testbed config, daemon restarted 16:31 KST; boot clean and every connector polled. The errors logged just before the boot (Chatwork 401 on three rooms, "Database not connected") came from the old process shutting down; the same pattern appears at an earlier restart on 10-02.
- Still open: no turn longer than 15 minutes has run on the new limits yet; the forwarding from `native-session` to the drivers is checked only by the loaded config and the first long turn.

### W35 done: an agent's outbound attempts reach the owner (#389, #390, 2026-10-03)

- Result: a shell command that opens a network connection is a security event and a Telegram alert (#389); the shell sandbox's network goes through MAMA's deny-all proxy, which reports each connection with its destination (#390). Nothing new is blocked; web fetch and web search stay open.
- Evidence: the owner's POST test (17:17) and the same test through a subagent (17:17) reached Telegram as command alerts (messages 7419, 7422) and `security-events.jsonl`. A Python script written to a file and run in the same command (17:18) raised no alert, which W35.4 answered. After the #390 deploy (daemon 17:56, proxy on two loopback ports written into the workspace settings), one sandboxed `claude -p` run with those ports sent a curl inside a script and a Python POST: both reached the live proxy as `CONNECT host:443`, were refused with 403, and reached Telegram as two alerts naming their destinations (7436, 7437); a direct socket was refused by the operating system.
- Still open: the owner agent cannot run this test itself. Its model's cyber safeguards flagged "simulate bypass possibilities" and later a script test, and after a flag every message in that session was refused, an unrelated "what is the current status?" included, until the daemon was restarted (twice on 2026-10-03). A flagged session has no automatic recovery yet. The kernel log's direct-socket refusals are not reported.

### W35 proven in owner turns after the safeguard approval (2026-10-03)

- Result: Anthropic approved the account's organisation for dual-use security work (18:4x KST); the daemon's Claude CLI uses the same login. The owner then asked the agent in Telegram to check that the sandbox blocks and reports a connection: a curl to a public test host (18:55) and the same request from a Python script (18:56). Both ran, both were refused by MAMA's proxy, and each was recorded twice: the command (`outbound_attempt`) and the proxy's destination (`outbound_connect CONNECT host:443`). The curl's two events reached Telegram (7441, 7442); the script's two came within the minute, so the alert window held them as suppressed counts.
- Evidence: `security-events.jsonl` 09:55:50 and 09:56:08 UTC with the two model runs (the second pair with `suppressedSinceLastAlert: 1`), `tool_traces` with one completed tool per turn, and Telegram deliveries keyed by the first pair's event ids.
- Still fails: the next message, worded as a bypass simulation, was refused without a tool call, and every later message in that session was refused too, a plainly worded check included; a daemon restart (18:59) cleared it, the third time today. Approval changes which requests run, not what happens after a flag.
- Then: in the new session the owner's plainly worded `nc` check to a public IP (19:00) ran; the command alert reached Telegram (7453; `nc` always counts as a send), the connection failed with exit 1, and the proxy saw nothing because `nc` ignores proxy settings and the sandbox refused the socket itself. A direct socket is reported by the command layer only.

### C3 scored: the owner's first similar-case question fails (7457, 2026-10-03)

- Result: the owner asked whether an item whose client feedback kept coming back (four returns after its first submission, counted in the client channel) had happened before, and how it ended. The answer came in 25 s and the outcomes it gave were right, but three of its four "precedents" were items closed in the same week's FIX batch, not earlier cases. It said no case ran past a third round and that months before August were not searched. It missed an August item of the same project and asset type that had four client feedback rounds (the last one raising points the earlier rounds had not) and was fixed as submitted (checked against the originals). It also took the anchor sibling's trigger from a wrong ledger revision.
- Evidence: the links mechanism carried nothing. The anchor's only link was a `contradicts` to an observation, and the turn wrote no `work.link` afterwards (step 3 of the cases procedure). Of the 266 links between work items, 264 are backfill continuity or delivery-bundle links and 2 come from live turns; none says that two items are alike. They form stars around monthly delivery items (degree up to 29, largest component 30), and 272 items have no link at all. Links are not searched themselves: `work.link` writes no record, so a link's reason is in neither FTS nor the embeddings. `memory.search` follows a link one step from the exact revision it hit, and on average only 22% of a linked item's revisions carry one. Search did not reach the history either. The turn ran seven `work.list` text searches, which match only the current title and description, and 474 backfilled items (March to August) have a bare asset title and no description. It ran one `memory.search` and cut the result to 3,000 characters in its own script. It then opened only items with a draft-count label in the title, skipping a July item with three feedback days that was in its list.
- Reproduced on a copy of the database: the agent's `memory.search` query returns September revisions only, while the backfill's own wording for a fourth feedback round returns the August item first. Live turns write the draft-count label and the backfill wrote numbered feedback rounds, which is the mixed-vocabulary gap T1 named.
- Still fails: the 9/29 08:00 report turn attached another item's request for difference data to the anchor's sibling. Nothing corrected it, and this answer repeated it four days later (a C2/C4 finding). The next lever is the owner's decision: a Telegram correction telling the agent to link a confirmed case, `work.list` text that also searches revision summaries (a host change), or recording turns that put the round count in the item's own text.
- Then: the search was split into its channels on a copy of the database (4,003 embedded records). Vector: three paraphrases of the question (one in Korean, one in other Korean words, one in Japanese) put the August item at rank 161–190. All cosines sit in a narrow band (median 0.81, rank 20 0.854, rank 1 0.872), and September revisions score 0.017 higher on average whatever they say: they are longer and written in the live agent's style. Lexical, which the fusion ranks first (a vector-only hit can never pass a lexical one): query words of two characters or fewer are dropped, so most Korean and Japanese words go. FTS5 `unicode61` keeps Korean particles attached to the word and turns a Japanese sentence into a single token, which found 0 rows. The numbered-round wording matched only because every one of its words was dropped and the raw string fell through as an exact match. This is the mechanism behind T1's mixed-language miss. Separately, 178 revisions written on 2026-10-02 (15–16 h and 19–20 h KST, no model run, including the closing pass) have no embedding, so vector search cannot find how those items ended.

### C3 replay after the August shape pass (7473, 2026-10-03)

- Result: in the owner's chosen route, the development session added one closing revision to each of 29 August production items: the item's shape in one place (client feedback rounds and their points, intermediate pre-checks, internal reviews, ending, roles), cited to the originals, at the item's last event time. 13 non-production items already held their flow. The owner then asked the same question again. The answer now names the August case with its four rounds, the last raising new points, and its fix as submitted, and it no longer says no case went past round 3. It still concluded "mostly fixed at the third draft" from the same-week siblings, gave no round count for the anchor itself, repeated the wrong sibling trigger, and linked the anchor's two items to those siblings ("same round") rather than to the August case.
- Evidence: the agent's first `memory.search` returned the August item's closing revision first, and `work.list` text "3稿目" listed it as well. Before writing, the 178 revisions of 2026-10-02 written without a vector were embedded; four testbed tools had built knowledge without an embedder, and core writes no vector when none is passed. Checked on a copy, then live with the daemon stopped (boots clean, 4,211 vectors): no shaped item appears under `eventSince` today, and an `asOf` read before the last event shows the earlier state. Two `work.list` links calls passed `commitmentId` before `help` gave `ids`.
- Still fails: September items, which most questions start from, have no shape (their last revision is the fix notice), so the anchor cannot be compared round for round. "Precedent" is judged as "same project and situation", so items closed in the same batch qualify as earlier cases. The wrong sibling revision is still uncorrected. The owner's literal sentence and paraphrases still miss in search.

### September items shaped; the owner's precedent correction (7475, 2026-10-03)

- Result: the owner told the agent in Telegram that a precedent must have ended before the item, that items fixed in the same batch do not count, and that the comparison is by feedback rounds and flow. The agent corrected its two sibling links with `contradicts`, replaced its precedent rule (now saved as an owner rule), linked two earlier cases instead, and corrected the sibling trigger in its reply. It left the four-round August case out as "a different round count" because the anchor's own rounds were not written anywhere. The development session then shaped 54 September production items the same way as August, one closing revision each. The anchor now reads "three client feedback rounds, then a fix of the motion only and a difference-data request: four returns before the fix as submitted", with its uncited third-round message added as evidence. The sibling item states that the 21:28 request belonged to the EX item.
- Evidence: copy first, then live with the daemon stopped (boot 22:50 KST clean, 4,266 vectors). 83 shaped revisions in total are all embedded, none appears under `eventSince` today, and an `asOf` read before the last event shows the earlier description.
- Still open: the owner has not re-asked since, so whether the anchor's four returns now lead the agent to the August case is unproven. Items shaped from March to July, the owner's literal-sentence search miss and links from items closed from now on (the forward rule) remain.
- Then (7477, 22:51): the owner asked the same question in a new session after the restart. The answer excluded the same-batch siblings and named the two earlier cases the agent had linked, but it repeated the wrong sibling trigger, called the anchor "within one or two rounds", and did not mention the four-round August case. It made three calls (item titles, two `memory.search`) and opened neither the anchor's detail nor its new shape, and it said it had not re-read the originals. The session start had given it its own earlier replies to the same question, cut at about 400 characters: both wrong replies kept the sibling line, and the cut removed the correction at 22:42. The answer came from that history, not from the records.
- Then (7479, 22:54): the owner said in Telegram to re-read and answer in detail even when a question repeats. The agent re-read both anchor items in full and searched the originals. It corrected its own wrong sibling trigger, gave the anchor's four returns with their times and the client's apology, excluded the same-batch items, and noted that one precedent is of a different asset type. It still missed the four-round August case and said nothing past three rounds turned up. Its query was the shape's own wording with the round count, "경과 정리 클라이언트 피드백(FB) 4회 FIX". Rerun on a copy, it returns 20 shaped items, none of them that case, and the same 20 when "4회" is replaced by "3회": the lexical channel drops the two-character "4회" and the vector channel does not tell 3 from 4. "FB 4회" alone finds the case first. It did not save the owner's instruction as a rule.

### Short CJK words searched and lexical order fixed, deployed (PR #393, 2026-10-04)

- Result: lexical search now keeps two-character Korean, Japanese and Chinese words, digit-letter tokens such as a round count, and all-caps acronyms; it ranks the best BM25 match first instead of the weakest; and it always confirms a query containing CJK text lexically. Merged as 2058b9afd and deployed at 00:14 KST (daemon restarted with no turn running).
- Evidence: the boot passed every stage with no error and loaded 4,268 vectors. The owner-ledger search check (testbed, on a copy) passed on the deployed build. The agent's query from 7479, which was outside the top 20 before, now returns the four-round August case first. The same query with another round count still does not find it, and the short count, backfill wording and anchor queries still rank their targets first.
- Still open: the owner has not re-asked since the deploy, so whether the agent now names the August case is unproven. A word with a Korean particle attached, a Japanese sentence, and a question that gives no count still miss. The usual fix, a CJK bigram index, is not built. FTS5 terms are still unquoted, so a hyphen or date in a query raises a syntax error that turns into a full scan (filed separately).
- Then (4556, 00:20 KST, the owner's personal chat): the owner asked the same question again after the deploy. C3 passes: the answer named the four-round August case as the closest precedent. It gave its four feedback dates, the last round raising new points with the client's apology, the response, and the fix as submitted, and it linked the anchor to that case (`builds_on`, with the reason). It also gave a second earlier case that reached the difference-data stage after two rounds, excluded the same-batch items, and corrected its earlier answers, which had mixed up the round counts of the anchor's two items. Every date and the apology match the Slack originals; the agent said which two figures came from the ledger summary only.
- Evidence: 53 s, one model run, no error. The case was found by `work.list` text "FB 4회", which matches the closing revision written by the shape pass. The turn made no `memory.search` call, so PR #393 was not exercised here. The pass came from the shape pass and the owner's two rules (precedent ended earlier, re-read on a repeat question).
- Still fails: two `work.list` links calls passed `commitmentId` instead of `ids` again (as in 7473), and one `source.search` failed on a date without a time before the agent retried it. Items closed from March to July have no shape yet, so a precedent from those months would still be found only by luck.

### Released mama-core 5.3.0 and mama-os 0.62.0 (2026-10-04)

- Result: fifteen merged PRs since v0.61.2 (#374–#393) were unreleased; the owner asked why. The release PR (#395) wrote the mama-os changelog for every PR and added the core parts of #374 and #393 to the core changelog. A review finding (a direct socket that ignores the proxy reaches the owner only when its command is recognised as outbound) was fixed before merge. The Release workflow published core first, then mama-os, and created tag and release `v0.62.0`.
- Evidence: a fresh-worktree run of every check in the release process (typecheck, lint, build, version sync, plugin manifest test, and tests: core 1009, mama-os 1332, server 145, plugin 93). CI and CodeRabbit were green on the merged head. Release run 37134596003 succeeded after a dry run, and the registry lists `latest` 5.3.0 and 0.62.0. The only other consumer imports `@jungjaehoon/mama-core/retrieval` alone, so the changed `requestTimeout` meaning does not reach it; core went to a minor version.
- Still open: the development-memory MCP server on this machine is the global `mama-server` 2.4.0, and it still carries core 5.1.0. Its range `^5.1.0` resolves 5.3.0 only on reinstall, so its searches get the short-word fix only after that. The plugin's data copy carries core 5.2.0.

### March–July items shaped (2026-10-04)

- Result: the development session wrote one closing revision on each of 265 production items from March to July (March 58, April 48, May 51, June 59, July 49), in the same form as August and September. Each one gives the item's shape in one place: client feedback rounds with their points, pre-checks, internal reviews, the ending, and roles. Monthly batches, billing, lodging and estimates were left out, as were two carried-over items with a single revision. The shapes use the same words as August and September ("FB N회", "N稿目"), so one query finds cases from any month. They include a May item with four rounds whose third round reversed the direction of the second, a month in which the client sent feedback on four stills and then confirmed no change was needed, and a model series held to another vendor's model as the reference partway through.
- Evidence: copy first. On the copy, 348 shaped revisions (83 earlier and 265 new) were all embedded with their source links, no shaped item appeared under `eventSince` today, and an `asOf` read before the May item's last event showed its earlier state. The owner-ledger search check passed 5/5, and a query for four feedback rounds now also returns the May case. Live, the daemon was stopped with no model run going and the batch was written in 16 s. Boot was clean on every stage with 4,533 vectors (+265), and the live search check passed 5/5.
- Still open: items that close from now on get no shape unless the agent writes one. The forward rule is the owner's to give in Telegram. The shapes come from the ledger revisions and the source lines they cite; a month whose ledger missed a message also misses it in its shape.

### Memory view as a saved timeline, refusal text; released mama-core 5.4.0 and mama-os 0.63.0 (2026-10-04)

- Result: the owner could not see what was saved. The memory tab drew up to 2,000 nodes, its filters only hid graph nodes, and its legend used internal kinds. PR #398 makes it a timeline: a period (today, 7 days, 30 days, one day), then day, kind (owner rules, learned rules, decisions, facts, work updates) and work item with its updates. Every record names the turn that wrote it, the kind chips keep their counts, and picking a record draws only its direct links with a legend in plain words. The core read `memory.read:timeline` backs it, and the owner agent has it too. PR #397 makes a refused call list the allowed properties and makes the reminder name open work by the statuses `work.list` accepts. Both shipped in mama-core 5.4.0 and mama-os 0.63.0.
- Evidence: before merge, the branch viewer ran on a copy of the live memory. Over 7 days it showed 4,083 records: owner rules 50, learned rules 58, facts 28, work updates 3,947. Narrowing to one kind kept the other counts, and a learned rule drew 4 dots and 3 lines with its evidence. CodeRabbit's three findings (a stale graph reply, a detail read left loading, an unbounded window) were fixed and confirmed. Full suites passed (core 1,012, mama-os 1,336), and release run 37183961285 succeeded. The registry lists 5.4.0 and 0.63.0 (core `^5.4.0`). The live daemon reports 0.63.0 since 15:50 KST with every boot stage clean, and its timeline today returns 275 records. The global `mama-server` 2.4.0 now carries core 5.4.0, which corrects the 5.1.0 noted at the 0.62.0 release. On a copy, it answered the MCP handshake, listed 7 tools and searched, with the database unchanged (1,361 decisions, schema 99).
- Outage: at 15:42 KST the development session fast-forwarded the live checkout without building. The page served from source imported a module that was not built yet, so the whole viewer stopped loading. A security alert at 15:46 reported the 404 and the owner said they could not get in. A build at 15:47 and a daemon restart restored it. The rule kept from this: a pull in the live checkout goes together with the build and the restart. After the restart the owner's screen stayed blank until a hard refresh. The tunnel's edge stamps cacheable files with a four-hour browser lifetime (`max-age=14400`) even though the viewer sends `no-cache`, so the browser kept the 404 and the old modules. Its next six page loads asked the viewer for no script at all. PR #401 serves the built files under a stamp of their content, so a deploy changes their URLs, and marks errors `no-store`. The service worker played no part: it is registered for `/viewer/`, and the page is `/viewer`.
- Still open: the owner has not yet used the new memory tab on live data, and no owner turn has hit a refused call since #397. Backfill days dominate the counts by write time: 3,173 records on 10-02 and 265 work updates on 10-04 come from the shape passes. The plugin's data copy still carries core 5.2.0.

### Owner turns 4558 and 4560: the closing-shape rule and a feedback-count question (2026-10-04)

- Result: in 4558 (01:07) the owner gave the forward rule: when an item closes, its last revision states its shape ("경과 정리: 클라이언트 피드백(FB) N회 뒤 …") and links an earlier similar case. The agent saved it as an owner rule. No production item has closed since, so it has not been applied yet. In 4560 (17:50, a new session after the 16:41 restart) the owner asked which task had the most client feedback in August and September. The answer was right: the four-round case first and two three-round cases next, with dates and points matching their shapes word for word, and the limits stated (items without a shape were estimated from their history).
- Evidence: 4560 made 338 calls, none failing; 325 were `work.list`, reading the whole list and then the detail of every item since August, with `ids` used correctly. Its top three and the 53 shapes it counted (one at 4 rounds, two at 3, fourteen at 2, thirty-six at 1) match the ledger.
- Still open: the forward rule's first application.

### Daily pages in month folders, wiki moves, no generated index (#403, #404, #405, 2026-10-04/05)

- Result: in 4562 (17:53) the owner asked for the daily wiki pages in a folder per month. The agent saved the rule but moved nothing, and named the retired wiki folder as the place to move them by hand. It could not move pages: the wiki actions only published, read and updated; its shell writes only inside the workspace (owner decision 2026-09-26); and the Obsidian CLI cannot reach the app from the sandbox (its unix socket is refused: exit 1 under the same sandbox settings, 0 outside). The live wiki folder was also not a registered Obsidian vault. The development session registered it. #403 then made the daily order name `daily/<YYYY-MM>/<day>.md`, counted a `<day>.md` anywhere under `daily/` as written, kept exact-path identity for date-named pages in any folder under `daily/`, and added `manage.wiki.move` (up to 500 moves, all or none, link-then-unlink so no page is ever replaced). In 4564 (18:50) the agent moved 205 pages in one call and rebuilt Home.md's daily list. #404 stopped the host writing `index.md`, which only ever appended lines and kept 205 links to the old paths. Its stale copy went to the Trash.
- Evidence: on disk, 0 daily pages were left flat, eight month folders held 205, and 234 pages were there before and after. Home.md's 205 daily links all resolved. The 23:00 daily was written to `daily/2026-10/2026-10-04.md` and counted (`lastDailyKey` 2026-10-04, no "ended without writing" failure), and `index.md` did not come back. Review: Opus found that two targets differing only in case overwrote each other on macOS, and that the daily check walked the whole wiki. CodeRabbit found the race between the check and the rename. All were fixed before merge.
- Then: the 23:00 daily added no link to Home.md. No daily turn had done so since 9/29: the daily procedure has no Home.md step, and the Home.md clause in the saved rule was the agent's paraphrase of a one-time link alignment, not the owner's words. The owner chose that Home.md does not list daily pages (#405, wiki help). In 4576 (00:16) the agent cut Home.md's daily section to one line about the month folders and replaced its rule with an owner rule saying so.
- Still fails: the daily turn's first publish fails on a missing title every day (10/2, 10/3, 10/4), and its page was written with type "entity". Rule saves needed three tries (`replaces` and `source` passed as strings).

### Owner checks after the 19:52 restart: C1, C2, C3, C4 (2026-10-04 20:25–20:30)

- Result: five owner messages ran in one new session. C1, "who is working on what" (4566), is a production question (owner, 2026-10-04: lodging is not production). The answer covered 22 of the 23 open production items, with their people and dates matching the ledger. It left out one stale planning item that has had no event since 7/6, and appended five lodging lines copied from its own 20:00 reminder. C2, how the anchor item went and its feedback (4568): every step of the battle motion (first draft, two feedback rounds, a reversed request, third draft, fix) matched the client channel to the minute. It missed the transformation cut-in's redraw exchange on 9/30 (21:19–21:57) and the client's 23:52 acknowledgement, so its suggestion that the redraw might still be pending was wrong; the ledger holds both. C4, whether the report and board match the ledger (4570): the 18:01 pipeline's 37 rows covered all 37 open items, the overdue count was right, and the agent found two real ledger errors. It fixed both on "진행하자" (4572), but cited an internal-chat message for a count that came from a Trello-derived revision. C3 on a new anchor (4574) passed: two earlier, already-closed two-round items, with all 11 times matching the client channel, same-batch items excluded and `builds_on` links written with reasons.
- Evidence: C1 read `work.list` items without `limit` and dropped titles starting with the lodging tag in its own script; pending held 26, so the 26th item (lodging) fell off the first page (`coverage.complete: false`). C3 found its cases with `work.list` and `work.show`, with no `memory.search`.
- Still fails: C3 wrote three weekdays one day off, did not mention a third close candidate, and made one stray `work.link` call (to `commitment_0`, reason "x"), which failed. Argument errors were refused and fixed on retry: `work.show` history ×3, `trello.read` view ×1. The board still showed the two corrected items' old values until the next report. C4's full report text, C5 and C6 remain unscored.

### File delivery per messenger and web fetch alerts (#407, #408, 2026-10-05)

- Result: in 7404 the agent told the owner it could also send through Discord and Slack, neither of which is enabled. #407 adds `file_delivery` per messenger (default true) and offers `deliver.<messenger>.file` only for an enabled messenger with it on. In 4578 the owner asked which outward paths exist; the agent's `help` listed only `deliver.telegram.file`, and its answer named Telegram replies and files only.
- Evidence: 4578 made two calls, none failing. A copy of the live config loaded with the new code and gave `["telegram"]`.
- Then: the same answer left out WebFetch and WebSearch, and text placed in a URL reaches any host. The owner chose an alert (option 1 of 3): #408 makes each WebFetch call a security event with its URL, grouped per host within a minute. WebFetch stays allowed (AGENTS.md, owner decision 2026-10-05).
- Still open: no WebFetch call has run since the deploy (8 in all, the last on 10-03), so no live alert has been seen. The 4578 answer called the deny-all shell proxy a "filtering proxy"; no correction was given.

### A second owner, and Drive delivery (#409, W8, 2026-10-05)

- Result: messages from a second owner in the owner group were dropped. They arrived from the group's anonymous-admin sender, a bot account, because that admin posted anonymously. The owner added the account to `telegram.owner_user_ids` and turned anonymous posting off, and 7508 was accepted. In 7510 the second owner sent a 257 MB slide deck to translate. The bot cannot download over 20 MB, so the agent found the same file in Drive with `drive.read`, translated 70 slides, and shrank seven GIFs to fit Telegram's 50 MB upload (43.7 MB sent).
- Then: #409 adds `deliver.drive.file`. A workspace file up to 2 GiB goes to the owner's delivery folder with the readers in `delivery.drive.readers` (here the Workspace domain). A retry finds the earlier upload by its operation id, and a copy whose Drive md5 differs is trashed. In 7515 (37 s) the agent rebuilt the deck at full quality and sent a Drive link: 257,459,459 bytes, md5 equal to the receipt, the domain reader and the owner only, no public link.
- Evidence: before building, a 260 MB upload took 61 s with the md5 equal, and lookup by operation id worked. One call in 7515 failed because it used the help example's path verbatim; the agent retried with the real path.
- Still open: the Workspace's default sharing adds a domain reader to every new file and folder. The folder is therefore not unshared, and a reader list narrower than the domain would not hold. The owner accepted domain-level read, and the guides are corrected here. W8's check is still open: it needs a delivery bound to a work item's revision, and an answer that reads it back. That waits for a real item delivery. The 7510 attachment and the Drive copy were not confirmed to be the same version.

### FTS5 terms as quoted text, and a trigram index for Korean and Japanese words (#410, #411, 2026-10-05)

- Result: a date or hyphen in a memory search query was read as an FTS5 column filter, and the error was swallowed into an in-memory scan. #410 quotes every term. On a ledger copy, a date query moved from the scan (827 candidates, 130 ms) to FTS5 (50 candidates, 10 ms). #411 adds migration 100, a trigram index of decisions. Korean and Japanese query words are found with a particle attached or inside an unspaced sentence, words led by a digit or Latin letter stay in the word index, and records are scored by the idf of the query words they hold.
- Evidence: in the agent's 762 distinct Korean and Japanese queries, a two-character word met its standalone form in fewer records than its attached forms 1,294 times. Results were the same on a ledger copy and on the deployed build. The five existing search checks keep their ranks. Five queries with a particle on the distinguishing word or the count went from not found to ranks 1, 1, 3, 4 and 5; two items have four client feedback rounds, so the count queries accept rank 5. Of ten real agent queries, one status question now surfaces the newer revision and one off-topic hit is gone. One third place changed. An independent review found five defects, all fixed with tests that fail when reverted: a count of 4 matched 14, hyphen-joined Latin words were dropped, the idf was unfiltered, a spread could overflow, and kana marks were mishandled. Live from 13:39 KST: migration 100 ran in 39 ms, 4,623 records were indexed, and the boot was clean.
- Still fails: four paraphrases without a count still miss the August case, because it holds none of their words; that belongs to the vector channel. A Japanese word of one kanji with kana leaves no form.
- Then (4580, 13:58 KST): the owner asked whether any item had feedback come back four times. The agent answered in 19 s with no failed call. It named the three items whose closing shape holds four or more returns, which is every such item among the 348 shapes, and it was right that none reached five. All 19 `memory.search` calls ran through the new path, but the agent rewrote the question into the closing-shape wording, which already matched before #411; the owner's particle form was never searched. It said it had read 228 of the shapes. For the anchor item it gave the August item's four return dates, which it took from the reason on a link it had written on 10-04. That reason gives the anchor's own rounds as 9/15, 9/17 and 9/24, followed by the difference-data request.

### C6 without search: a second consumer of the packed core (W3, 2026-10-05)

- Result: `packages/mama-core/tests/consumer/packed-second-consumer.test.ts` packs mama-core 5.5.0 with `npm pack`, installs the tarball with pnpm in a temporary directory outside the repository, and runs a consumer that imports public subpaths only. The consumer opens a database of its own with a migration of its own, uses its own principal and scope kind (`workbench`), writes a judgment, creates and revises a work item, links the revision to the judgment with `builds_on`, and reads the chain and the graph back. Every check passed on the first run, so nothing was removed from core and W3's subtraction clause is empty.
- Evidence: the read-back gives revision 2 with status done and the revised record as the head; the graph holds the `builds_on` edge from that revision to the judgment; there are no `connector_` tables and only the consumer's scope kind; a private subpath is refused with `ERR_PACKAGE_PATH_NOT_EXPORTED` (the test fails when an export is opened); the consumer runs with no MAMA setting and a home of its own, which stays empty. About 2 s locally from the pnpm store.
- Found: pnpm 10 runs no dependency build scripts unless named, so a consumer must allow `better-sqlite3`'s build or its first database open fails on a missing binding (core README). The archive's conformance package depended on the core through a workspace link, so it never met the published files list, exports map or install.
- Still open: C6 with search (W4) needs recall without an embedder first; the first CI run downloads the core's dependencies, so its install step is the slow part.

### C6 with search: a consumer searches its own records without a model (W4, 2026-10-05)

- Result: the packed second consumer now also searches. `recallMemory` takes the consumer's embedder (`RecallMemoryOptions.embedder`, the same `MemoryEmbedder` `createKnowledge` takes). One that answers null searches by text only. The consumer writes and searches with an embedder that answers null; recall finds the record under its own scope and not one under another scope, in a few milliseconds. Without an embedder, recall keeps the core's own model, which the MCP server and MAMA OS rely on.
- Evidence: before the change, the same consumer's first recall printed `Loading embedding model: Xenova/multilingual-e5-large` and started a download into the installed package; only `MAMA_FORCE_TIER_3`, a test switch, avoided it. The test now asserts no load notice and no model cache in the installed transformers package. A core unit test fails when the null path is removed (the vector channel runs and reports a failure). The unused `primaryQueryEmbedding` in recall is gone.
- Still open: `memory.search` through the catalog (`suggestInAdapter`) still uses the core's embedder, so a consumer searching through the dispatcher has no handle yet. A consumer-supplied embedder that throws is still caught and logged as a vector failure, while the write side lets it throw. W4's revision and document index is unchanged.

### W11: core subtraction (2026-10-05)

- Result: 3,672 lines left mama-core and 48 came in. Removed: the learned ranker (features, rescore, trainer, and the `rerankWithLearned` option of `memory.search` and `mama.suggest`), the search feedback store, the channel summary stores, the memory bootstrap with its truth read, the post-tool handler with its native-turn hook, and the types only they used. `search-quality` stayed, because it holds recall's strictness options. The stale-record test moved from the truth read onto recall.
- Evidence: each removal was checked at the assembly points: no caller in standalone, the MCP server, the plugin's scripts or its single SessionStart hook, and none in the other project, which pins core 2.3.0 and imports only `./retrieval`. On the data side: no trained ranker model and 0 `rerankWithLearned` calls in either database, 0 search feedback and channel summary rows, and no reader of the ranker meta. The development memory's 617 `memory_truth` rows were written by core 1.x (the 9/17 MCP server process); no current core writes or reads them. The export inventory test asserts the removed names are gone. Core (1,000), MAMA OS (1,372), MCP server (145) and plugin (93) suites pass, and so does C6.
- Still open: the tables stay until a migration with a data check on every database. Next candidates: the memory-agent vocabulary (`AuditNotice`, `MemoryConsultResult`, consult intents, agent actions, truth statuses) and the native turn's background-task registry, whose only producer was the post-tool handler (an independent review found both). A `memory.search` call that still passes `rerankWithLearned` is now refused with the allowed fields. This is a breaking change, so the next core release is 6.0.0; mama-server 2.4.0's `^5.1.0` will not pick it up until a server release follows.

### Record turns read the owner's rules (#414, 2026-10-05)

- Result: the owner's rule for finished work (given 10-04) did not apply at the first close on 10-05 (14:09). Record orders carried no lessons and no rules. #414 gives each record order the lessons recalled on its lines and an index of the owner's rules: each rule's topic and when it applies, one line each, read with `memory.search({topicPrefix})`. 24 rules make a 2,376-character index.
- Evidence: the live record order at 15:27 carried the index. After two owner corrections in Telegram (4586–4590, 15:55 and 15:57), the 16:10 order listed the new rule for unnamed messages.
- Still open: in 14 record runs after those corrections the agent opened no rule body from the index; the new rule showed in practice at 17:06, from session context. C5 waits for the next finished item (its closing shape and a link to an earlier case).

### Attach accuracy on unnamed messages (2026-10-05)

- Result: of 369 record-turn `work.revise` calls from 09-29 to 10-05, 196 cite messages that hold none of the item's name tokens. A random 30, judged against the room's context: 8 named the item in another script (all correct); of 22 truly unnamed, 1 was attached wrong (about 5%, with a wide interval).
- Errors come as a burst repeated across one-minute turns (5 revisions on the wrong item at midday, corrected by the agent 13 minutes later) or as a misread cover note. The owner's rule for unnamed messages came from this review. The sample and judgments stay in the testbed.

### Daily publish fields and the memory.save shape (#415, #416, 2026-10-05)

- Result: on 10-02, 10-03 and 10-04 the 23:00 daily turn's first publish was refused for a missing title, and on 10-04 the retry filed the page without type `daily`. Twelve owner-correction saves from 09-29 to 10-05 were refused on their first call (7 passed `source` as a string, 4 passed `replaces` as id strings, 1 gave a `replaces` entry no reason) and saved on a retry. The daily and corrections procedures now give the publish fields and the call shape.
- Still open: no daily publish or `memory.save` call has run since the deploy (17:28, 17:55). Tonight's 23:00 daily and the next owner correction check them.

### C4: full reports against the ledger (#420–#424, 2026-10-05)

- Result: the 18:00 scheduled report's counts (42 open, 2 awaiting the client, 2 awaiting internal review, 0 overdue), its 12 ledger changes since 13:00 and 7 claims checked against originals matched, and its board pipeline had all 42 open items. But 6 deadline cells were blank, and the owner's three rules for reports (09-29, 09-30) reached no report turn: a scheduled order carries no lessons, and a request recalls three on its own words.
- Fixes: #420 the pipeline gives the local due day of an exact due time. #421 the full-report procedure carries the owner rule index; both report paths read it (21 scheduled and 4 requested from 09-29 to 10-05). #422 the owner's rules set the order and the board pipeline comes from `work.list pipeline`. #423 time lines state the year and weekday: a requested report called Monday 10-05 a Sunday, the weekday it had in 2025. #424 (owner) the report names open items by importance and settles items past their deadline.
- Evidence: a requested report at 21:20 opened 12 rule bodies but kept the default layout and built a pipeline of 22 of 41 rows by hand. At 21:55 it opened 13, followed the owner's order (actions, decisions, deadline risk, changes, client signals, work, schedule and lodging), built the pipeline from `work.list` (41 of 41 rows, all 41 due dates equal to the ledger) and dated the days right.
- Owner: the text need not name every open item, and an inquiry with only a promised reply need not be reported, or treated the same in every run. Scheduled reports read the same procedure; the owner accepted them without a separate run. Left: at 21:55 a 19:40 exchange sat under "no change since the last report".

### C2/C5 owner acceptance and monitoring stopped (2026-10-06)

- Owner decision: "모니터링은 안해도된다 통과했다고 봐야겠어". C2 and C5 are accepted for the current owner-flow check; the dedicated heartbeat is paused and no further C2/C5 monitoring or forced repeat is requested.
- Observed C2: input 2180 answered from the task ledger and source reads, identified TF as complete and was delivered. The late redraw exchange and acknowledgement were still omitted; acceptance is the owner's judgment, not a claim that every requested detail was present.
- Observed C5: input 2182 saved the correction on its first `memory.save`; 2183's general status retained lodging, and 2185's production question excluded it. The stored rule is active and all answers were delivered. Both post-correction answers ran in the correction's existing native session.
- Evidence boundary: no restart or new-session repeat was performed. Keep that observation distinct from owner acceptance. The forward completion-wrapup/precedent-link check and tonight's first daily publish remain separate; this decision does not authorize a daemon restart, code integration or release.

### Telegram-first team member research (2026-10-06)

- Scope: the owner asked to research how comparable projects add, isolate and authorize team members, and selected Telegram first. [Research](research/team-members-research.md) compares current official OpenClaw, NanoClaw, Letta, LibreChat and LangGraph/LangSmith docs with the current code.
- Result: recommend one bot with verified human principals, private sessions/workspaces, explicit shared-data and action grants, scoped recipients and revoke handling. The prior owner-initiated forward-registration decision is retained as an option; an owner-issued invite followed by approval is an alternative, not an adopted replacement.
- Evidence: current Telegram admission, intake, session and host-tool dispatch are owner-bound. Core principal/grant APIs and read/action checks exist but are not wired into a member flow; both live principal and active grant tables are empty although the product runs its fixed owner principal. A first-pairing-to-owner rule must not be copied into this running installation.
- Still open: enrollment choice, the first real member's source/action scope and native execution isolation; then real registration, grant, private/shared reads, authorized work, revoke and restart evidence. This research registers nobody and changes no runtime policy, credentials or deployed code.

### Letta accumulated-memory handling research (2026-10-06)

- Current official Conversations and MemFS docs distinguish automatic active-context compaction, searchable message history, and agent-owned long-term Git memory; compaction can lose exact wording or provenance while history remains available.
- Root memories enter every turn; indexed subdirectories are read on demand. MemFS has no default vector index; optional semantic/hybrid search needs an extension and QMD. Cloud message search and local full-text history search are separate paths.
- Configured dreaming, memory doctor and repository reorganization address lessons, placement, duplication and prompt growth; Git versions/worktrees and attached organization repositories support concurrent edits and sharing.
- Limit: this is a documented mechanism review, not a workload benchmark or accuracy proof. [Research](research/team-members-research.md) retains MAMA's original/revision evidence and marks automatic consolidation or storage changes as unapproved proposals; runtime remains unchanged.

### Letta limitations for MAMA team design (2026-10-06)

- Verified official contracts: lossy compaction, no default MemFS vector index, root prompt loading, extra dreaming/review model usage, Git-synchronized cloud shared memory, agent-level durable memory, and Admin visibility across organization conversations.
- Inferred risks: missed retrieval, incorrect lesson reuse, stale shared work reads and semantic conflicts despite text merges. Private conversations alone do not establish per-human durable-memory isolation inside one shared agent.
- MAMA implication: retain structured work revisions/source evidence, and design shared-state freshness plus caller/data/action/recipient permissions for individual priorities. These risks also require validation in MAMA.
- Evidence boundary: no Letta leakage or concurrency bug was reproduced and no performance comparison ran. [Research](research/team-members-research.md) records constraints and inferences separately; no runtime, enrollment or deployed policy changed.

### MAMA limitations under the same comparison (2026-10-06)

- Current main e3e17f85b still injects owner access at native-session and host-tool dispatch. Existing core principal/scope APIs do not constitute a wired personal/shared member runtime.
- Prior owner evidence shows record-to-answer omissions, four non-overlapping paraphrase retrieval misses, rule-body reads absent in 14 record turns on 10-05, and a new exchange labeled no change despite C4's 41/41 pipeline match. Keep their timestamps and accepted C2/C5 status.
- Code risk: stimulus delivery cannot observe native compaction and suppresses repeat lesson attachments within a session day. Rule indexes and report procedures are separate available paths; this does not prove every correction is lost.
- Limits: no new live owner flow, large-scale or multi-member benchmark ran, and C2/C5 monitoring stays paused. [Research](research/team-members-research.md) records the gap between durable records and consistent use without claiming Letta is more accurate or changing runtime policy.

### Owner correction: distinguish agent and program problems (2026-10-06)

- Owner premise: models improve; compare agent judgment/tool-use problems separately from host-program constraints. The earlier omission, unread-rule, search and report observations are not automatically program defects.
- Causal rule: check supplied context, exact tool input/result, index/source availability and persisted effects. Available evidence ignored is an agent behavior; unavailable/corrupt data or denied/misrouted execution is a host issue; untraced cases remain unresolved.
- Confirmed program gap: current native turns and host-tool calls inject owner access; model improvement does not wire member grants or private/shared execution boundaries. Unobservable native compaction is an observation limitation, not proof of lost corrections when rules remain queryable.
- [Research](research/team-members-research.md) now classifies the previous comparison by this premise. C2/C5 acceptance and paused monitoring remain; no runtime behavior or implementation plan changed.

### Program-only Letta/MAMA comparison and scoped search reproduction (2026-10-06)

- [Research](research/letta-mama-program-comparison.md) compares current Letta Code/App Server contracts with main e3e17f85b, separating program defects, missing member wiring, extension tradeoffs and unmeasured scale risks from agent judgment.
- Reproduced twice in new test DBs with deterministic embeddings and public core 6.0.0 APIs: one allowed-scope vector hit becomes zero after adding 25 higher-scoring foreign-scope records; limit 100 does not restore it, while a topic pre-filter does. Source confirms vector top-K precedes scope filtering; no foreign record was returned and no existing owner failure is attributed to this probe.
- Existing tests under temporary HOME: core input/result recovery, session ownership and principal grants 41/41; product work revisions 18/18 including stale rejection and overlapping writes. These verify program contracts, not new owner/team acceptance.
- Still unimplemented: real member identity/grants through ingress, native sessions/files and delivery. Search embedder injection is partial and vectors load/scan globally; no scaled latency/cost claim. Local proof artifacts saved; live DB/config/daemon and C2/C5 paused monitoring unchanged.

### Team research checkpoint after owner critique (2026-10-06)

- Owner asked to organize and save a MAMA checkpoint. Checkpoint 734 stores Goal, Evidence, Unfinished and Next Briefing; its complete summary was read back unchanged.
- Research remains partial: local search reproduction is not an end-to-end team plan, the 20-candidate budget itself is not the defect, and neither a new restriction nor a specific search fix is approved. Latest research/plan text now states this boundary.
- Resume with the full enrollment → identity → personal/shared agent/session/memory → current grants → host/native execution → common work updates → delivery → revoke/restart flow, separating evidence levels and agent behavior from program contracts before writing the spec/plan.
- Still open: DM-to-common-work transfer, private-data admin visibility, channel audience, enrollment and actual grants. Preserve main dirty docs, the unmerged core worktree and C2/C5 acceptance/paused monitoring; this checkpoint changed no runtime or production configuration.

### How corrections reach each turn kind; W37 decided (2026-10-06)

- Result (10-05 21:30 to 10-06 15:34, UTC+9, owner session transcripts and `tool_traces`): owner message turns 6 of 6 carried recalled lessons; delta notify 33 of 108; delta record 8 of 108, and all 108 carried the owner rule index (25, then 26 lines) yet opened no rule body and made no `memory.search`. Scheduled and requested full reports opened 13 to 14 rule bodies through `help('full-report')`. Reminder (6) and daily (2) turns carry no rule; both dailies opened new sessions.
- Evidence: `owner-policy.md` unchanged since 09-29 15:54; none of the 26 active owner rules is in it as written. Record turns moved 13 items to `review` without opening the reviewer rule (not checked against it). The three `done` writes were silence closes in report turns. The completion rule has met no FIX or delivery close since its two misses on 10-05. The C2/C5 acceptance (inputs 2180–2185) covered owner chat turns only.
- Owner decision: standing rules move into the owner policy, written only in owner chat turns, and the index is removed afterwards ([owner-rules.md](work/owner-rules.md), W37). Correction to an earlier statement in chat: 2 of the 26 rules date from 09-26 and 11 from 09-29, not all from after 09-29.
- Owner correction (same day): what a better model fixes is left out of product work, or the work never ends. W37 stands on the missing write path and the turn kinds that get no rule; the unopened index and the missed closes are model behavior, and W37.3 checks delivery, not obedience.

### Pre-team program gaps against Letta (2026-10-06)

- Result: three gaps a better model cannot close. (1) Acked owner messages are pruned after seven days and the owner's Telegram chat is stored as no source; 6 of the 26 active owner rules already cite a message pruned by its ack time; the text survives only in the Claude CLI transcript, which MAMA neither owns nor reads. The seven-day retention was noted when `owner.messages` was designed (09-29), not decided as a discard. (2) A write without explicit scopes binds to the writer's whole access, so all 4,801 records (4,624 work revisions, the owner's rules and lessons) sit in all 32 connector-named scopes; one memory grant on any of them would open everything. (3) The scoped recall order already reproduced. W37 is the fourth.
- Letta (official docs and source, current Letta Code versus the legacy V1 API): keeps every message after compaction; memory is per agent and shared only by explicit attachment; its retired V1 SQL path had the same limit-then-filter order. Approver records are not documented there either.
- Not pre-team: one serialized owner session (owner wait 2 s on average, 1 of 127 over 60 s since 09-29), approvals, native isolation and owner registration are team design inputs. Details: [letta-mama-program-comparison.md](research/letta-mama-program-comparison.md).

### Owner chat as a raw source: feasibility and Kagemusha (2026-10-06)

- Kagemusha: the chat handler records the owner's message before the turn and the reply after it in `channel_messages`, the same table as every monitored channel (`runtime/monitoring-runtime.ts`), indexes both for search, and leaves the chat out of deltas at the read (`agent-awareness.ts:377`, `getNewSince(sinceId, ['telegram'])`). 650 owner and 648 reply rows since 03-08. MAMA already imports the owner's chat with Kagemusha as a raw source (649 `kagemusha:telegram` events); its chat with MAMA is not one.
- MAMA: owner questions live only in the mailbox (pruned seven days after ack); replies outlive it in `native_turn_results` (87 of 87 owner turns before 09-29 keep their response). A provenance read follows `derived_from` observation links, which an owner message cannot have today, although the corrections guide expects one.
- Feasible with existing parts: collect-only raw save plus projection indexes an item without a delta (the import path); no source reader treats collect-only items differently. The write point is `createStimulusIntake.acceptOwnerMessage` (`runtime/stimulus-delivery.ts`), the one door for all messengers; the `telegram` polling connector cannot be used because the gateway owns the bot's updates (it is disabled).

### Rebuild retired; the work plan rewritten (2026-10-06)

- Result: `docs/rebuild` was retired into the main docs (#427, squash-merged as `3a22fdad8`); the plan, check log, work lists and research live under `docs/development`. The plan was rewritten as the product's work plan and is committed straight to `main` (owner: the plan is a working base, not a deliverable).
- Review against the 10-06 owner rules took out model-behaviour items (the #426 daily check, notify rate and duplicate work among the W23 measures, the W5/W10/W30 observations, the stale W9 source references) and moved the general rules into AGENTS.md.
- Owner decisions: no separate feedback-forwarding route; the owner's agent cannot read a member's chat by default; the call shapes from #415/#416/#426 go in W37.1; the core branch merges after the plan's Next items. W25 and the record order's recall were explained and stay open.

### Plan, W37 and W38 reviewed by Codex and Opus (2026-10-06)

- Result: two independent read-only reviews (Codex `gpt-6.1-sol` xhigh; a Claude Opus subagent) found W38's projection step would drain other connectors' pending deltas (`drainRawProjections` acknowledges every connector; intake is synchronous), its reply hook and recovery used the wrong point (`deliverResponse` returns before sending offline; `native_turn_results` has no delivery state), and W37's revision records were outside the owner-rule guard. Both put W38 before W37. All points used were checked against the code.
- Also found and checked: a wiki publish without `type` silently becomes `entity` (the cause #415/#426 patched with call shapes); core writes no vector when no embedder is passed; `conversation-record.ts` and `session-store.ts` (1,000 lines) are unused; the full-report rule index is the only route of owner rules into report turns, so W37.4 must relocate first.
- Chatwork: one failing room drops the whole poll, but MAMA's daily Chatwork counts from 09-30 to 10-06 equal or exceed Kagemusha's, so no loss is observed. The W8 Drive check was dropped as model behaviour (the host binds nothing). Open: replay may resume the live session (W26), and a bounded paraphrase-search investigation (owner decision).

### W38: conversations kept as raw sources, deployed and backfilled (#429, 2026-10-06)

- Result: #429 (squash `dc2037b0a`) stores each owner message as a collect-only `chat` raw item projected alone before the mailbox accepts it, archives the text each messenger actually delivered, gives owner-turn saves the message as provenance, and reads `owner.messages` and the session start from the stored chat; 1,000 unused lines went. Deployed at 20:03 with the daemon idle; boot clean through `report_scheduler`.
- Backfill (W38.6, daemon stopped, checked twice on a copy first): two mailbox exports (morning and 20:03; eight more rows had been pruned in between) gave 126 owner messages from 09-29 14:36 to 10-06 17:20 and 222 replies, stored delivery-unverified. 20 of the 26 active owner rules now cite a stored message; the other six were pruned before any snapshot.
- Evidence: standalone 1,391 and core 127 tests outside the sandbox (four tests need `--testTimeout` above 5 s while e5-large loads, on `main` as well), typecheck and lint. Live (20:39, the first owner turn after the deploy): the message and the reply were stored (`chat` rows 40640 and 40641, reply verified and equal to the turn's response), the owner rule saved in that turn cites the message observation, and its provenance, resolved on a copy with the stored-source body reader, contains the owner's words. The turn's work revision carries no source ref, as W38.3 covers memory saves only.

### W37.1 deployed; W37.2 merge and the first W37.3 turns (#430, 2026-10-06)

- Result: #430 (squash `a4b2a251a`) gives the owner chat turn `manage.policy.read`/`update`, protects the revision records, removes the #415/#416/#426 call shapes and refuses a wiki publish without a type; deployed at 21:50 with the daemon idle, boot clean. At 21:53 the owner asked in Telegram to move the standing rules: one `manage.policy.update` wrote a base revision (the old file) and a new one, both citing the owner message and bound to `user:owner`; the file went from 7,153 to 16,195 bytes and matches the latest revision. 22 owner rules were retired as moved and 5 stay situational (27 active before), so none is lost; the agent also retired 3 learned lessons and one work item that held an owner instruction.
- W37.3 so far: the next turn logged `durable session mismatch; opening the full policy`, and the Claude process started at 21:57:38 carries the new policy (its first line and the new section, decoded from the process arguments); notify and record turns ran in it. The policy layer has not been truncated since 2026-09-28 (the last `Truncated layers: owner-policy`).
- The owner reviewed the 16,195-byte policy file and accepted it ("문제없다", 2026-10-06). The 23:00 daily opened a new session (`durable session missing; opening the full policy`) whose process carries the merged policy, read its procedure through `help`, ran `memory.search`, and published `daily/2026-10/2026-10-06.md` with its title and type `daily` on the first call, without the removed call shapes. Still to see: the 08:00 full report and the 09:00 reminder. W37.4 is PR #431.

### W37.4 deployed; W25's placeholder was already live (2026-10-06/07)

- Result: #431 (squash `37c5110b2`) removed the rule index and the record order's recall after relocating the report and recording rules; the owner chose to merge before the 08:00 report check. Deployed at 23:48 with the daemon idle; boot clean; the built procedures carry the relocated lines and no index code.
- Correction: W25's B option was already live. The Telegram gateway sends `⏳` as soon as an owner message arrives and replaces it with the answer (`gateways/telegram.ts:419`, `presenter.start()`; since 0.51.1); the owner confirmed it on 10-07. The earlier claim that nothing shows while a turn runs came from searching `telegram.ts` for typing and placeholder words only.
- Left for W25: the presenter's unused streaming hooks (`callbacks()`, `markQueued()`) go, and a failed placeholder send is logged instead of swallowed. No typing action: the placeholder already signals receipt.

### Team flow analysed as one flow (2026-10-07)

- Result: Codex `gpt-6.1-sol` and an Opus subagent analysed enrollment to revoke independently from the same brief; merged in [team-flow.md](work/team-flow.md). Verified in code: the forward sender id is never stored; `ensureOwner` mints a hashed id, and grants need an active owner row while `principals` is empty; work reads admit `access.scopes` only (`admittedScopeIds`), visibility follows the head record, unbound records are visible to all, and `work.list` throws on hidden rows; the runtime serves the principals given at boot.
- The reviews differ on whether the first member may share the owner's serial chain and whether "cannot read" covers a member's personal memory; both stay owner decisions. Four decisions block the slice: enrollment path, partition and write default, member action set, native isolation.

### W25 merged; mama-os 0.66.0 and mama-core 6.1.0 released and live (2026-10-07)

- Result: #432 removed the presenter's unused streaming hooks and logs a failed placeholder send. #433 released W38, W37 and W25: the registry has mama-core 6.1.0 as latest and mama-os 0.66.0 depending on `^6.1.0`. The release notes had taken the first `## [` heading, so every release from v0.49.0 to v0.65.0 except v0.50.0 and v0.57.0 carried the 2026-07-27 entry; the workflow now takes the section naming the release's MAMA OS version and fails when there is none, and v0.66.0 carries its own.
- Evidence: deployed at idle (no open mailbox row, no running model run, both ledgers delivered); the boot reached `report_scheduler` at 01:41 KST, and the built presenter has the new log line and none of the removed hooks.
- Found: the iCal poll fails every cycle since 00:03 KST with an immutable replay conflict. One event's stored versions are A (10-01 07:53) and B (08:23); the feed now lists A again, and with no `LAST-MODIFIED` the connector stamps it with the current time, so the payload differs from the stored A. The same error appeared 9 times on 09-27; that cause was not checked.
- Still open: the notes of v0.49.0–v0.65.0 still carry the July entry; no owner turn has been observed since this deploy.

### Where the four paraphrases lose the August case (2026-10-07)

- Result: on a copy of the live database (4,817 embeddings), with the owner's admitted scopes as `memory.search` passes them, each paraphrase misses the August case. Three (Korean, mixed, Japanese) put its closing revision, the one that carries its shape, at cosine rank 52, 65 and 149, outside the 20 vector candidates (`memory/api.ts:1118`). The fourth (count in words) reaches rank 16, and fusion drops it.
- Evidence: fusion scores a lexical hit `1/(61+i)` and a vector-only hit `0.15/(61+i)` (`memory/api.ts:1454-1478`). All four queries fill the 50 lexical candidates (`api.ts:1245`), so even a vector rank of 1 lands at 51 or lower; at limit 200 the fourth query's target sits at 65 behind them. The cosine band is narrow: rank 1 and rank 60 differ by about 0.02, and the median is 0.78–0.82. The vector top-K is chosen before the scope filter, but no unbound record was in any top 20, so that costs nothing here. The other 16 revisions of the item rank 175 or lower.
- Still fails: no fusion was changed. A change has to keep the five search checks and the particle cases at their ranks; three paraphrases also need the embedding to place the record within the candidates.

### iCal: a returned event is recorded again (#434, 2026-10-07)

- Result: an event without `LAST-MODIFIED` gets an observation id when its version changes, kept while the version stays; state saved before the change keeps its address until the event changes. Live from 02:16 KST: the boot was clean, no iCal poll has failed since, and the returned event's newest index row is its confirmed version at 02:15, so `schedule.upcoming` shows it again. Its middle version on 10-01 08:23 had been a cancellation, so from 00:03 to 02:15 the event read as cancelled while the feed listed it.
- Evidence: both A → B → A tests fail on the parent with the live error; the standalone suite passes (1,423). The live state file already held the returned version with the failed poll's time and no observation id, because the connector writes its state before the archive save, so that one entry was removed with the daemon stopped. The first poll added three rows: the returned event and two changes that had waited since 00:19 (a new event and a cancellation).
- Still open: the connector still writes its state before the save; with this fix a retried poll re-sends the same address and time, so it is left as is.

### EmbeddingGemma 2 against e5 on the owner search checks (2026-10-07)

- Result: on a copy of the live database, the 4,732 candidate records were embedded with EmbeddingGemma 2 (`onnx-community/embeddinggemma-2-ONNX`, text only, q8, transformers.js 4.3.1) from the text the core embeds (`topic` and summary; the stored e5 vectors match it, median cosine 1.0000 over 25 samples). On the vector channel alone, 11 of the 17 search-check cases rank better than with e5. The paraphrases move from 52, 65, 149 and 16 to 46, 25, 16 and 6 at 768 dimensions (45, 12, 8 and 8 at 256), so two of the four enter the 20 candidates.
- Evidence: two anchor cases get worse (item shape 7 → 50, particles on both anchor words 1 → 12), and the case that must not find the four-round item moves from 30 to 12. The cosine band widens: rank 1 to median is about 0.15 against e5's 0.06. Embedding took 195 s at batches of 16 (2.4 GB peak; one text at a time, 0.8 GB), and the text model is 335 MB against e5's 560 MB.
- Still fails: these are vector ranks; fusion still places every vector-only hit below the 50 lexical hits, so neither embedding brings the paraphrases into `memory.search` results. The checks cover three items. A switch needs transformers.js 4.3.1 in core (3.8.1 and 4.0.0 lack the model), a new embedding scheme marker, re-embedding both databases, and a core major release.

### Drive files through the streamed drive (2026-10-07)

- Result: Google Drive for desktop streams the 26 shared drives under `~/Library/CloudStorage`; nothing is mirrored to an external disk on this machine. Listing all 1,257,921 files took 3.5 minutes and downloaded nothing: 1,126,821 PNG, about 20,000 each of PSD and ZIP, 14,899 JPG, 5,324 PDF, 5,304 XLSX, 5,194 MP4, 1,232 PPTX, 1,139 DOCX, 707 WAV, and animation sources (Spine, SpriteStudio, After Effects, Live2D). Only 16 are Google-native link files.
- Evidence: reading a file fetches only that file: the first read after idle took 38.5 s, later first reads about 2 s, cached reads 0.03–0.05 s. The test ran from a terminal process; the launchd daemon's access is not checked. At 2 s a file, reading everything would take about 29 days, and most PNGs are frames.
- Still open: nothing is built. The agent opened 62 images from one deck and client feedback files while answering, which is the evidence for embedding the files work items cite.

### Fusion variants with both embeddings (2026-10-07)

- Result: four fusions (today's; vector-only weight raised to standard RRF; a lane of the top vector-only hits sized 15% and 25% of the limit) were run through the real `memory.search` path on copies of the live database, once with the stored e5 vectors and once with every vector replaced by EmbeddingGemma 2. No variant reaches the Korean or mixed paraphrase or the 7457 literal; on e5 none adds a pass, and standard RRF breaks "4회였던" (5 → 7).
- Evidence: EmbeddingGemma 2 with standard RRF passes "count in words" at 10 (4 failures against 5), but the case that must not find the item enters at 23 for limit 40, and 58 of the agent's 60 recent queries (at its usual limit of 40) change their top five. With a 25% lane the paraphrase passes at 20 and the excluded case enters at 19. The lanes leave every e5 top five unchanged. EmbeddingGemma 2 with today's fusion keeps the pass count and improves the two particle cases (4 → 2, 5 → 1), but changes 51 of 60 top fives, which no label here can call better or worse.
- Still open: no host change; the agent rephrasing its query found the case live (4580). Separately, the pre-push hook ran `clean-dist && tsc` on the live checkout's core dist while the daemon ran from it (01:44, after a docs push); the daemon survived, and a push from the live checkout should not rebuild production dist.

### Knowledge writes name their embedder; the removed modules' tables (#435, 2026-10-07)

- Result: `createKnowledge`, `createJudgmentWriter` and the public `appendJudgment` (which work writes go through) need `embedder` and throw when it is left out, so an untyped script can no longer write records similarity search never finds; `null` is the text-only choice. Retirement and amendment audit records pass `null`, as before. Core 1,007 and standalone 1,424 tests pass; the next core release is a major one.
- Evidence: of the tables left by the modules 6.0.0 removed, ten have no reader or writer in the repository and no trigger or view: `memory_truth`, `search_ranker_settings`, `ranker_model_versions`, `search_feedback`, `channel_summaries`, `channel_summary_state`, `connector_memory_audit_runs`, `link_audit_log`, `agent_situation_packets` and the three `entity_audit_*`. The daemon's database has one row in them (a ranker settings row); development memory has 617 `memory_truth` rows (last written 10-01), 3 audit runs, 2 audit-log rows and a settings row. The installed plugin and MCP server run core 5.2 and 5.5, which touch none of them; only a stale plugin cache (core 1.4) wrote `memory_truth`. The other consumer keeps its own stores.
- Still open: dropping those tables deletes the development-memory rows above, so it waits for the owner. The unused memory-agent vocabulary is the `codex/core-unused-runtime` branch, which merges after "Next" (owner, 2026-10-06).

### W23: each model run records its usage and compactions (#437, 2026-10-07)

- Result: core migration 101 adds input, cache-read, cache-creation and output tokens and the compaction count to `model_runs`; Claude counts `compact_boundary` events and Codex counts completed `contextCompaction` items. Values are as each backend reports them (Codex input includes cached input; Claude's excludes cache reads and writes), validated like `token_count`. Reply wait was already measurable: over 7 days, 108 owner messages waited 19 s at the median, 78 s at p90 and 647 s at most from arrival to ack.
- Evidence: core 1,021 and standalone 1,427 tests pass; migration 101 on a copy of the live database read 200 runs back; the 101 repair test fails without the repair (a `model_runs` rebuilt by the 033 repair had no usage columns, found by the Codex review).
- Still open: Codex subagent runs and a timed-out Claude prompt's streamed usage stay NULL. Compactions per day and input size per turn need a day of live runs after the deploy; restart recovery during a record order is observed when it happens.

### W26: replay windows run in a session of their own (#436, 2026-10-07)

- Result: a source delta carrying `replay` runs under `owner:replay`; live turns keep `owner:runtime`. The Codex backend keeps each key's thread record on disk, so before this a `mama replay` run resumed the live owner thread. Finalization resets both sessions, so the next live turn gets startup context (R7). Live from 05:19 KST, with #435 and #437 (boot clean; migration 101 applied in 4 ms).
- Evidence: a replay window uses the replay key while an owner message and a scheduled row carrying `replay` do not; with the Codex registry on disk a replay turn starts its own thread and leaves the owner's record byte for byte. Standalone 1,432 tests pass.
- Still open: the one-day replay in item 8 costs model runs and needs the daemon stopped; it waits for an estimate and the owner's go-ahead.

### W37.3: reports under the merged owner policy (2026-10-07)

- Result: after the 05:19 restart the session opened with the full owner policy ("durable session missing; opening the full policy"). The 08:00 full report read `help` three times and published all four slots on its first `report.publish` call (08:00:38); the 09:00 reminder published on its first call (09:00:26).
- Evidence: `tool_traces` for 07:59–09:10 show no failed call; `daemon.log` shows `published slots: pipeline, briefing, action_required, decisions` and then `action_required`.
- Still open: the report's content against the owner's rules is judged by the owner, not by these traces.

### W23: first live usage (2026-10-07)

- Result: from the 05:19 deploy to 16:40, 197 model runs, all Claude, recorded their usage; none compacted. Summed over a run's calls, input including cache averaged 386,283 tokens and reached 1,983,283 in one run.
- Evidence: `model_runs` columns from migration 101, read back on the live database.
- Still open: a full day, and per-call context size; a run's cache reads add up over its calls, so the run sum is not the context size of one call.

### One-day replay: estimate before any run (2026-10-07)

- Result: not run. Replay mode starts no collector and no messenger and delivers nothing to the owner (`cli/commands/daemon.ts:617`), but it starts the viewer, so a copy of the home needs another viewer port to run beside the live daemon. Finalization moves the connector poll cursors in whatever home it runs in, so on the live home it also rewrites the day's ledger the live turns already wrote.
- Evidence: from the 05:19 deploy to 16:40, record turns took a median of 556,294 input tokens (cache included) and 516 output tokens per run; source notices 270,917 and 6. The last eight days brought 11 to 167 source deltas a day. A replay window is a record-like turn, so one day costs roughly 28 to 95 million input tokens, mostly cache reads, depending on the window count.
- Still open: the window count for a chosen day (the feeder's preflight counts it without a model call, but needs a one-day manifest), and whether the Claude CLI login holds under a swapped `HOME`. Run on a copy of the home with the viewer port changed, after the owner's go-ahead.

### Connector timeout investigation (2026-10-06)

- Result: Slack's `read ETIMEDOUT` warning comes from the SDK's request retry; Chatwork's failed room aborts its whole poll. Both have recovered, and all six enabled connectors were healthy at 11:21 KST. No runtime code, configuration or daemon restart was needed.
- Evidence: a direct source comparison through the 11:18 KST poll cursor found all three of today's eligible Slack messages in the raw store; the five Chatwork rooms had no messages from today. Both pending projection queues were empty. Four focused existing tests passed for retrying room messages, preserving the cursor on failure and using request-start time as the next cursor.
- Mechanism: the scheduler advances its cursor only after the source handoff succeeds. A Chatwork room failure therefore delays the other rooms too; Slack uses the SDK's default retry policy. Successful polls clear the stored error, and Slack's warning carries no request identity or timestamp, so the underlying connection failure cannot be reconstructed from the retained state.
- Owner checks: today has no owner-message input, `memory.save` or wiki publish yet. The two items closed in the morning report were lodging chores covered by `past_one_off_events_close`, not a production delivery that proves the completion-wrapup rule. C5, the next correction save and tonight's first daily publish remain open.

### W11 follow-up: unused contracts and tool background registry (2026-10-06)

- Result: 101 lines left core and none came in: the unused truth-status, agent-action and consult-intent declarations, `AuditNotice`, `MemoryConsultResult`, and both tool `BackgroundTaskRegistry` declarations with their registration/drain paths. The actual native child-call settlement and model-run receipts stay. The public memory/runtime subpaths lose exports, a breaking change after core 6.0.0; a major release is required.
- Evidence: no registration producer or contract consumer at the product's native-session assembly, core bridges, MCP/plugin or the two local consumers. Three new tests failed first: the runtime overwrote a consumer's context field on parent and child calls, and the retired vocabulary was still exported. The revised runtime/caller/export checks pass (28); all four suites pass (core 1,000, OS 1,376, MCP 145, plugin 93), as do build, typecheck, lint and C6's packed second consumer.
- Data: both current databases were checked. The development memory still has 617 `memory_truth` rows and both hold one ranker-settings row, so this slice drops no table. `AuditFindingRecord` and its finding store stay: their public root/API wrappers and direct unit coverage still use the type. C6's `finding` is a judgment record, not a finding-store write; it does not prove use of that API. The obsolete three-test memory-agent enum file left; the public export inventory now records the removal.
- Still open (2026-10-07: merged as #438 and released in mama-core 7.0.0): the implementation was in `codex/core-unused-runtime`, not yet merged, released or deployed. No owner question was manufactured; C2/C5 and the real correction/daily checks remain open. Table retirement needs a separate data-preserving decision.

### Release: mama-core 7.0.0 and mama-os 0.67.0 (2026-10-07)

- Result: #440 released #434–#439; the registry has mama-core 7.0.0 as latest and mama-os 0.67.0 depending on `^7.0.0`, and the v0.67.0 notes carry their own section. Deployed at idle at 17:32 KST: migration 102 applied in the boot, the six tables are gone, `foreign_key_check` is empty, and the boot reached `report_scheduler`.
- Release list: the owner asked for it to be cleaned at this release. `scripts/rewrite-release-notes.mjs` saved all 181 titles and bodies (`../mama-release-notes-backup-2026-10-07T08-33-49-603Z.json`, outside the repository) and rewrote 121 `vX.Y.Z` releases with their own root CHANGELOG section, the package versions at their tag and the title `MAMA vX.Y.Z`; 11 already matched and 49 were left (other tag forms, or no section). A second run plans nothing. The owner then deleted the releases `v0.16.0` and `os-v0.11.1` by hand; their tags remain, and the backup holds their notes. GitHub orders releases by date, so the order itself is unchanged.
- Review: the Codex review found that a checkout without tags would have blanked every version table and that a same-day retry would overwrite the backup; both were fixed and tested before the merge.
- Still open: the plugin and the MCP server stay on core 5.x, so development memory keeps the dropped tables until they move to core 7.

### One-day replay on a copy with the Codex backend (2026-10-07)

- Result: 2026-10-01 (49 live deltas, 107 raw items) replayed on a clone of the home taken while the daemon was stopped, with the Codex backend, beside the live daemon. Preflight gave 1 window and 1 delta over 106 references; the run settled it in 8 minutes and exited 0. It ran under `owner:replay`, its workspace stayed in the copy, the copy's `owner:runtime` thread record was unchanged throughout (943 samples), and both sessions were reset after success (W26, #436).
- Evidence: 4 model runs (1 parent, 3 children), all committed; 2,622,087 input tokens including 2,510,464 cached, 8,014 output, no compaction; the 3 child runs have no usage (the known Codex subagent gap). The ledger got 15 records: 1 new item and 14 revisions of items the live turns had already written, plus 4 `work.no_update`, 9 wiki updates, 5 wiki publishes and 1 report publish, all in the copy.
- Found: 3 `work.list` calls with `ids` but no `view=detail` came back as `internal_error` (a plain `Error`, `api/work-actions.ts:994`) instead of an input error. One `memory.search` passed `text` for `query` and was refused as invalid input.
- Login: the copy's managed Codex login was the live one with an access token expired on 10-05, so its first refresh would have spent the live refresh token. The copy used the personal Codex login (valid to 10-15) instead, removed after the run; the live login is unchanged.

### Team plan review: Codex and Opus (2026-10-07)

- Result: the owner asked for the team plan to be reviewed by a subagent and Codex. Both read-only reviews (Codex `gpt-6.1-sol` and a Claude Opus subagent, same eight questions, independent) agree that registering `owner` and admitting read grants depend on no open decision, and that the slice was too small in core. team-flow.md was rewritten (82 lines in, 60 out): the stage table lost its decision column, gained an export-and-delete stage, and the slice became A1–A3 (one core release), B1 (core export and erase), P1–P10.
- Evidence, checked in code: graph reads map `access.scopes` only (`graph-query.ts:1225-1246`); the work total is `SELECT COUNT(*) FROM commitments` (`commitments.ts:318`); every append, revisions included, binds `command.scopes ?? access.scopes` (`judgments.ts:592`) and moves the head, and visibility matches any head binding (`commitments.ts:252-261`), so a revision without scopes unshares a shared item; an explicit `scopes: []` is unbound and public by a stated design (`commitments.ts:234-251`), and `work.create` has no `minItems`; any `telegram|discord|slack` chat ref counts as an owner chat (`owner-authority.ts:18`); `source.recent` skips the scope check for the owner (`report-source-actions.ts:21`); viewer stats count every record (`viewer-data.ts`); one downloads directory (`daemon.ts:252`); no `CLAUDE_CONFIG_DIR`; outbound alerts go to the owner (`security-events.ts`); `request_users` exists in the installed Telegram types; `m/075` has five `ON DELETE RESTRICT` references; INTENT.md:72 says records and links are never edited.
- Divergences settled: the reply to unenrolled senders is dropped (it needs a send outside `requireAllowedChat`; Codex kept it, Opus dropped it); the enrollment choice stays the owner's (`request_users` or `/start` with approval), and the 2026-08-15 forward choice is reopened because a hidden forward carries no id. Codex put erasure after the product steps, Opus before admission; the slice keeps it before admission because export and delete are a settled right.
- Still open: the Codex read boundary is inferred from strings in the installed 0.160.1 binary (`:workspace` reads everything outside the denied paths; `readOnly.access` unsupported), not executed; P4's smoke test settles it. Live counts (unbound work heads, `principals`) were not read. Eight owner decisions remain; three are new (sharing shows the whole history, the erasure exception to INTENT, member alerts).

### work.list input mistakes return invalid_input (#441, 2026-10-07)

- Result: the 22 caller-input throws in `work-actions.ts` raise `invalid_input`, so a wrong `work.list` call (for example `ids` without `view=detail`, found in the replay) tells the agent to change its call instead of reporting a host failure; the six identical product helpers became one module (36 lines out, 12 in). Live from 19:12 KST: the deployed dist carries the fix and the boot reached `report_scheduler` with a clean log.
- Evidence: dispatcher-level tests assert the failure kind; 13 fail on the unchanged code (the other cases were already refused by the action schema). CodeRabbit found that the searchable-text check ran per item, so an empty board let `text: '!!!'` through; it now runs where the input is read, with an empty-board case that fails without the move.
- Still open: no live agent call has hit one of these errors yet. The two stale-state throws (`readVersion` changed, board changed since the cursor) still report `internal_error`, though they are not host faults.

### Pre-commit tests only the packages a commit stages (#442, 2026-10-07)

- Result: the hook takes packages from the staged files; `docs/` and root Markdown select none, any other root file selects all. The whole-suite rerun after a failing filtered run and the typecheck retry under a package name that does not exist are gone (pnpm exits 0 when a filter matches nothing, so both let failures pass).
- Evidence: this docs commit, made in the live checkout right after the #441 merge (the old `...[HEAD^1]` selection would have built core and MAMA OS here), left the core dist at 19:12:22 and the MAMA OS dist at 19:12:24, the deploy build's times, under the daemon started at 19:12:41. Dry runs: staged core selects four packages, staged docs with an unstaged code edit selects none, a staged root file selects all.
- Still open: the CI change filter has two gaps (plan, Waiting). A commit that stages package code in the live checkout still builds there.

### Release: mama-os 0.67.1, mama-server 2.5.0 and plugin 2.2.0 (2026-10-07)

- Result: #443 released three packages, core skipped. npm has mama-server 2.5.0 and mama-os 0.67.1 as latest, both requiring mama-core `^7.0.0` (they were `^5.1.0` and the installed plugin ran core 5.2.0, so development memory had not received migrations 101 and 102); the marketplace copy of the plugin is 2.2.0 with `^7.0.0`; the `v0.67.1` notes carry only their own section. Deployed at idle at 19:26 KST; the boot reached `report_scheduler` with a clean log.
- Evidence: core 7.0.0 `initDB` on a `.backup` copy of development memory (`MAMA_DB_PATH` and a temporary `HOME`) went from schema 100 to 102 with an empty `foreign_key_check`; only the six tables of migration 102 left (618 rows, 617 of them `memory_truth`), every other table kept its row count (1,400 decisions). Server 145, plugin 93 and plugin-manifest 26 tests pass on core 7. npm showed the new versions about four minutes after publishing.
- Still open: development memory itself migrates when a new Claude Code session installs plugin 2.2.0 and starts server 2.5.0; a copy taken before that is `~/.claude/mama-memory.db.pre-core7-2026-10-07` (schema 100, integrity ok). Read back schema 102 and the decision count after the next session.

### Team slice A1–A3 live (2026-10-07)

- Result: mama-core 7.1.0 and mama-os 0.68.0 (#444, #445, #446), then 0.68.1 (#447), deployed at idle at 22:03 and 22:14 KST; both boots reached `report_scheduler`. `mama register-owner` on the live home made the owner an active owner principal under its existing id `owner` with both configured Telegram ids (`principals` 0 → 1, `external_identities` 0 → 2); a repeat reported `exists`; principal grants, decisions (4,996), commitments (612), scope bindings and mailbox rows kept their counts.
- Evidence: on a `.backup` copy of the live database, the owner's work read gave 612 items, total 612, 7 pages before and after A2; a member-shaped access with no grant went from 0 items with total 612, 7 empty pages and a hidden-row reason to 0 items, total 0, 1 page, no reason. All 612 heads are bound to every owner scope and none is unbound. The Codex review of #445 found graph memory search crowded out by hidden matches (fixed: chunked reads under the graph's own visibility, with a test that fails before) and a links-view failure across historical scope changes (moved to P2 with decision 5).
- Found live: 0.68.0's `register-owner` refused the live configuration, which names two owner ids that the gateway admits as the owner; 0.68.1 binds every id to the owner principal and rolls back if any belongs to someone else. The refused run wrote nothing.
- Still open: no grant exists yet, so read grants are proven only on fixtures and the copy; the owner's own turns after the deploy are the live check of unchanged owner reads. `owner_user_ids` and the registry now both name the owner until P10.

### History rewrite: two project names and an asset name (2026-10-08)

- Result: the owner approved the rewrite. `git filter-repo --replace-text` replaced the three names with the neutral labels #428 used, only in the refs that contained a commit adding or removing one, from the two introducing commits' parents onward: 241 commits, 77 refs (15 tags v0.60.0–v0.68.1 among them, 62 branches). Commits before 2026-09-29 kept their SHAs. The 77 refs were force-pushed with leases on their old SHAs; main's force-push setting was on only for the push and `publish.yml` (run by `v*` tag pushes) was disabled for it; both are back (force push off, one approval required; workflow active) and no publish run started.
- Evidence: after the push no GitHub branch or tag holds a commit with a name in a file or message; main has 1,310 commits and the same tree before and after; tags v0.60.0–v0.65.0 differ only in `docs/rebuild/checks.md`, later tags not at all. PR #354's body held the names in one line and was edited; release notes and issues held none. The live checkout was reset to the new main with dist untouched and the daemon running. The 23 references to 11 rewritten commits in five development documents now carry the new SHAs.
- Still open: seven public forks keep their copies; GitHub keeps `refs/pull/*` (97 PRs, #350–#447, still reach the four first changed commits), commit pages reachable by old SHA, and PR #354's body edit history until GitHub Support acts on ticket #4834940 (filed 2026-10-08 from the repository owner's account; the old-to-new commit map is kept outside the repository). The 241 rewritten commits lost GitHub's verified signature. The two names that were missing from the local `.pii-patterns` were added there.

### P1: member access and role (#448, 2026-10-08)

- Result: `resolvePrincipalAccess` returns the unchanged owner access object for the owner and, for an active member, its own user scope for writes and defaults, its memory grants as read scopes, chat plus granted sources, its own Telegram DM (`telegram:<private id>`, the chat store's key) as the only chat channel and destination, and a fixed role of reads, personal memory, checkpoints, `help` and `code_act`. A memory grant on an owner scope fails loud (every live work head is bound to all of them). File delivery joins the role in P5, sharing in P2; nothing admits a member message until P10.
- Evidence: 49 new tests failed before the change; through the real catalog and dispatcher a member save binds only `user:<member>`, `work.revise` and `owner.messages` are `action_not_granted`, `work.list` returns only granted and unbound work, `help` lists only the role. Building it closed two member leaks (`help` listed every owner action; checkpoints were saved and listed unscoped); the Codex review found three more, fixed before merge (`help` listed the owner's procedures; a member could write an unbound, public record with `scopes: []`; provenance dropped granted channels when no tenant was stated).
- Still open: core changes (`checkpointScopes`, the `defaultScopes` unbound refusal, channel-kept allowance) ship with the next core release; no member exists live, so the owner's own turns after that deploy are the check that owner reads are unchanged.

### B1: member export and erasure (#449) and release 8.0.0 / 0.69.0 (2026-10-08)

- Result: `exportPrincipalRecords` and `erasePrincipalRecords` (core 8.0.0, migration 103) export and erase a member's personal records as the work list states: records bound only to the member's scope are deleted, or tombstoned where something kept cites them; shared records and revisions stay; runs and traces keep ids, timing and usage with content wiped; inputs still pending or claimed are kept and counted in flight. Released with P1 as mama-core 8.0.0 (reads can return an erased record) and mama-os 0.69.0, deployed at idle at 15:28 KST: the boot reached `report_scheduler` with a clean log, the live database is at 103 with an empty `foreign_key_check`, and nothing is erased (no member exists).
- Evidence: migration 103 on `.backup` copies of the live daemon database (3 s, every table's count unchanged) and development memory (a legacy `source_connector NOT NULL` column preserved), and a rewound-version reopen of both; the owner's work list (616), graph overview and search and recall were byte-identical before and after on a live copy. An empty member's export took 3.1 s and erase 0.9 s of write lock on the live-sized copy.
- Review: an Opus review before the first commit found runs selected by a field the product never writes, the erasing turn deleting its own journal, two unrelated owner-visible read changes and a dangling correction edge; the bot review of #449 found runs lost after mailbox pruning (runs now record their principal), erased raw rows skipping time and grant ceilings, a consumer-created `mailbox_seen`, tombstone metadata, dead inputs kept forever, a search page shortened by tombstones and an incomplete-shape skip in the migration. All were fixed with tests that failed before. Three commits were refused by the hook first (Korean test words, 26 product type errors from the new read variant, legacy-migration tests), and the last exposed that a rewound store re-running 098 drops the erased marker, so 103 became re-runnable.
- Still open: P9 runs the erase in the member's own turn and covers the product stores (chat raw store and event index, owner-message ledger, downloads, workspace, transcripts) after P3; on-disk remnants (FTS segments, WAL, freed pages) and a second adapter instance's vector cache are P9's to settle. The owner's first turn after the deploy is the live check of unchanged owner reads.

### P2a: the owner binds common work to a partition (#451, 2026-10-08)

- Result: every project partition a member grant ever named joins the owner's write scopes, re-read on each use (a grant made after boot reaches the next turn; the owner keeps writing after the last grant ends), while `defaultScopes` stays today's owner scopes. The owner binds an item by revising it with explicit scopes including the partition, and later revisions keep it. A commitment's revision records are readable by whoever can read its head, in the graph, chain summaries and the `work.list` links view that a #445 review found throwing.
- Evidence: with no partition granted, the owner's reads are byte-identical on a copy of the live database (work list 617, graph overview and search, recall); the live daemon passes the default set as its extra scopes, so pinning the defaults changes nothing. Tests through the dispatcher and a native session cover a granted member listing, reading the whole chain and traversing a bound item, a grant between two native turns, and unchanged owner defaults.
- Review: my review found four write paths that bound all write scopes when none were stated (source ingest, registry node puts, identity-correction splits, judgment binding), which would have bound every owner write to every partition; they now bind the caller's defaults, with 13 regression tests. Codex had also added a scopes field to `graph.node.put`'s payload, reverted to keep its no-self-grant design. The Codex bot found that ending the last grant removed the owner's authority over work bound to that partition (fixed as above); CodeRabbit's batch nitpick was fixed.
- Still open: not released or deployed; ships with the next release. No live partition exists; the first grant is P1/P7 territory.

### P2b: member share (#452) and release 8.1.0 / 0.70.0 (2026-10-08)

- Result: `memory.share` joins the member role: in its own message turn a member shares the current revision of a record bound only to its own scope with a project partition it is granted (never an owner default); the host appends one record bound to the member's scope and the partition, holding the text and every earlier revision with what each replaced and why, linked to the original, under an authority built for that append only. Released with P2a as mama-core 8.1.0 and mama-os 0.70.0 and deployed at 17:22 KST: the boot was clean, and the eleven owner turns that followed committed with every mailbox input acked.
- Evidence: 31 share tests through the product dispatcher (28 failed before; the three added for the review fixes failed before them). Codex's own replay check was removed in favour of core's command replay; the bot review then found a prefixed command id breaking `operation.get`, stale records shareable, branch relationships lost and legacy timestamps misordered, all fixed; the grant/turn race was answered by the per-turn access design (revoke semantics are P8's).
- Deploy note: a connector delta turn started three seconds after the idle check and was stopped by the bootout; on restart the native journal reconciled it as failed and its input was delivered again and acked (no loss). The idle check and the bootout cannot be one step; the journal is what makes the gap safe.
- Still open: no live member or partition exists; P3 (a session per principal) is next, and P5 must land before any admission (file delivery still targets the owner chat).

### P3a: owner rules by principal (#454, 2026-10-08)

- Result: a stored rule counts as an owner rule only when its judgment receipt (`judgment_commands` joined to `command_bindings`) names the owner principal, as well as having a chat-turn ref. A member's rule saved in its own DM has the same ref shape and is now learned memory the member can replace or retire; owner turn recall and the viewer's owner-rule group use the same reader. `ownerSpeaking` and the policy writer boundary are unchanged.
- Evidence: on a copy of the live database the old function (main dist) and the new one agree on all 5106 records, 66 owner rules each, no difference; every judgment receipt there names the owner, so no historical rule lost its class. Six regression assertions failed before the fix; the full standalone suite (1579) passed after one viewer test Codex could not run (socket `EPERM` in its sandbox) was given the new reader. Codex review: no findings; CodeRabbit was rate-limited.
- Still open: the viewer still labels any chat-shaped turn ref `owner_chat` (a turn label, not a rule class); P6 is where the owner's viewer stops at member records. A member's own Claude config directory needs one login: a fresh `CLAUDE_CONFIG_DIR` answers "Not logged in" (checked 2026-10-08), so P7 enrollment includes it.

### P3b: a session per principal (#455, 2026-10-08)

- Result: the daemon serves the owner and each active member in its own session (key `member:<id>:runtime`, agent `member-agent:<id>`, own intake, ChatSources, access resolved at execution, prompt without owner policy, session start, Claude config dir, Codex homes, credential and journal under `member_root/<id>` outside the owner's home), sharing the DB, mailbox, socket and one serial turn chain. Member turns render through the owner renderers with a member voice; members have no web tools. AGENTS.md records owner decision 4.
- Evidence: on a copy of the live database and owner policy, an owner chat, delta, scheduled and replay turn produced byte-identical standing prompt, policy, turn input, session key, agent id, access and driver options on main and on the branch, for both backends (rerun after the review fixes). Full standalone suite 1595 passed, including the 78 socket tests Codex's sandbox could not run. Review: Codex's product copy of the checkpoint reader and its own member renderers were replaced (the latter wrapped the member's own guidance as untrusted evidence); CI caught macOS-only test paths; the Codex bot found the member's Claude login dir readable; an Opus review found a silent owner-access default for member calls, unreported parked rows of unserved principals, a non-retryable serveMember and owner recovery on member rows — all fixed with tests that fail before.
- Still open: the owner's checkpoint list includes member checkpoints (P6, core); an invalid active member fails the owner's boot (P7 validates at write time); member replies are not delivered (P10). The first member's Telegram id is bound to the owner today (see P7). Not deployed: P3a and P3b ship with the next release.

### P4: the member native boundary (#456, 2026-10-09)

- Result: a member's native tools cannot read the owner's data or another member's directory, and file work in its own workspace still succeeds. At boot the owner's data paths are collected once, wherever configured, and denied to members along with every other member's directory and temp root, recomputed before each member turn. They are the home and MAMA home, the DB with WAL and SHM, the raw store, wiki and vault, report slots, downloads and outgoing, the workspace and policy, the backend homes, credentials, MCP config, socket and logs, the source conversation DB, the Claude credential store and the Claude CLI's shared temp directory `/tmp/claude-<uid>`. Boot fails when `member_root` overlaps any of them. Members keep their own Claude config directory and Codex home and sign in with the owner's logins (owner decision 2026-10-09). Claude reads the owner's credential store through `CLAUDE_SECURESTORAGE_CONFIG_DIR`, and a member's Codex home copies the owner's managed Codex credential; nothing changes for the owner, who still signs in to its managed home. A member's Claude shell gets a private short temp root.
- Evidence: real-CLI member turns.
  - Claude: all ten probes were refused by the permission settings or the sandbox (the live DB by Read, `head -c` and Python; the other member's workspace and downloads; the owner's home; the shared temp dir; the fixture DB; Glob and Grep of the home). The xlsx and image were made, MAMA help completed, and the shell TMPDIR was the member's own. At the head, transcripts landed in the member's own config directory and none in `~/.claude/projects`. One run's `head -c` was stopped first by the CLI's safety classifier, not by the boundary; earlier runs show its sandbox denial.
  - Codex: the member turn made the files, printed the workspace TMPDIR and completed help. Under the profile it generated (`codex sandbox -P host-workspace`), all ten probes returned `Operation not permitted` and a control read of `/etc/hosts` stayed readable.
  - Owner turns were byte-identical to main on both backends on a live copy, rerun at the head. The full standalone suite passed (1606).
- Found along the way:
  - The smoke found a member's Claude sandbox TMPDIR in the `/tmp/claude-<uid>` every Claude session of the OS user shares: the CLI uses `CLAUDE_CODE_TMPDIR/claude-<uid>` only when that fits 44 bytes.
  - The owner's questions found that members had been pointed at the owner's `~/.claude`, which is the owner's own Claude Code space. That was reverted in favour of own homes with shared logins.
  - Reviews:
    - The Codex bot found the fixed DB filename in the smoke, owner directories that could contain `member_root`, an undenied source DB, real ids kept in the fixture DB, a Codex credential source that reversed the documented managed-home setup, and an undenied external credential store.
    - CodeRabbit found the live DB missing from the smoke's denies.
    - Opus found a credential-key test that rebuilt the implementation's own expression.
- Model behaviour, recorded: models decline these probes on their own judgment. A member message claiming owner authority was refused as injection, Codex skips paths its profile lists, and Claude once stopped mid-sequence after the classifier. The Codex probes therefore run below the model. Cost: 5 Claude and 3 Codex member turns.
- Still open:
  - Codex refresh tokens are single-use, so a member copy that refreshes before the owner's managed home would leave the owner's Codex login stale until a fresh sign-in. Before members run on Codex, move to Codex's external auth, where the host supplies the token and one store refreshes it. Today the backend is Claude.
  - `CLAUDE_SECURESTORAGE_CONFIG_DIR` is undocumented: if the CLI changes it, a member turn fails with "Not logged in".
  - The first member's directory holds smoke state (config-dir transcripts, Codex threads, the temp root), which P7 clears at enrollment.
  - Not deployed: P3a, P3b and P4 ship with the next release.

### Shared records change in a group room (#457, 2026-10-09)

- Result: following owner decision 2026-10-09, a member's own chat changes only that member's own records, while the owner's chat is unchanged. In a member turn, `memory.save` (`replaces`) and `memory.retire` refuse any target not bound to the member's personal scope alone; sharing a personal record stays allowed. Owner policy, owner rules, owner-bound common work and other members' copies were already out of reach. Two paths were open: retiring or replacing the member's own shared copy, which every partition reader then saw as superseded or stale without the reason, and replacing a record with no scope binding.
- Evidence:
  - Two new tests fail before the wiring: the shared copy (retire and replace, with the member's own record and the owner still allowed) and an unbound replace.
  - The full standalone suite passed (1608).
  - Owner turns were byte-identical to main on both backends on a live copy.
  - There are 0 unbound records out of 5106 on the live copy.
  - The Codex bot raised a share-in-flight race. It is not reachable: record ids come from operation ids the common client issues per call, so a member turn cannot name a share's record before the share returns.
- Still open: group-room edits by members, of owner policy and shared records, come with P10, recorded by member principal. The owner-rule guard and AGENTS.md's owner-chat authority must then admit them.

### P5: a member's files go to the member's own DM (#458, 2026-10-09)

- Result: a member's `deliver.telegram.file` sends only from the member's own `workspace/files` and only to the one Telegram DM the registry resolves for that member, so a member's xlsx or image reaches that member (Attach). Input cannot name a chat; `allowed_chats`, inbound admission and text sends are unchanged, and so is the owner's file delivery. Attachment reads and downloads already carried the caller's access and paths.
- Evidence:
  - Live, with the owner's approval: a test member registered on the owner's own DM, run through the real dispatcher and TelegramGateway (no polling, temp DB), delivered an xlsx as a document (message 4614) and a png as a photo (4615). The owner confirmed both arrived. The gateway's owner chat in that run was a fixture id, so only the member branch could send.
  - 29 dispatcher and real-gateway fixture cases: the member's xlsx and png reach only its DM; owner, other-member, symlink, hard-link, outside-files, downloads, directory and oversized paths are refused with no API call; a repeated operation sends once; the trace names the member.
  - The full standalone suite passed (1640). Owner turns were byte-identical to main on both backends on a live copy, rerun at the head.
- Reviews:
  - The Codex bot found that a hard link in the member's files could alias an owner file, which the daemon would upload with its own authority. A member's file is refused unless its descriptor has one link.
  - CodeRabbit found that between the realpath check and the open, a member could swap a parent directory for a symlink to an owner directory; `O_NOFOLLOW` covers only the last component. Reproduced on macOS. A member's file now opens with `O_NOFOLLOW_ANY` on macOS (it cannot be combined with `O_NOFOLLOW`: EINVAL), with a check of the opened descriptor's `/proc` path on Linux, and is refused on other platforms.
- Still open: the real member's live check comes with P10, with gateway admission and member text replies. Not deployed: P3a, P3b, P4, #457 and P5 ship with the next release.

### P6a: the owner's action reads stop at member records (#459, 2026-10-09)

- Result: under the owner decision of 2026-10-09 (team-flow decision 10), the owner reads records through MAMA actions under its access, and those reads stop at a member's personal records. `chat` left the owner's connector-wide reads: the owner's chat channels are the stored channels with rows bound to the owner, read at each access, so a member's DM is `stored_source_out_of_scope` in `source.read`, `source.search`, `source.recent`, `graph.query` and provenance, erased observations included. The stored-source reader and `source.recent`/`schedule.upcoming` use one access rule instead of "is the owner" exceptions. A core read option lists unbound checkpoints plus the caller's scopes, so member checkpoints leave the owner's session start and the viewer. The session-start inventory and viewer memory stats count under access.
- Evidence:
  - New tests through the real dispatcher, with an owner DM, an owner group and a member DM saved by the real chat intake. The worker reports 15 new and 2 tightened tests failing before the change. The session-per-principal test no longer strips the member checkpoint sentinel.
  - The full standalone suite passed (1655). Core: 1110 passed and 1 failed (`principal-records` keyword fallback); that test fails the same way locally on main's core source, and CI passed.
  - Owner turns were byte-identical to main on both backends on a live copy. All 374 chat rows there are bound to the owner, in 3 channels, so the owner loses no chat it reads today.
  - Source +118 / −90.
- Reviews: CodeRabbit and the Codex bot (code and security) found nothing.
- Still open: P6b (native denies and the AGENTS.md sentence) and P6c (member alerts). The product calls the new core option, so mama-core is published first and the product's core range raised with it. Not deployed: ships with the next release.

### P6b: the owner's native reads stop at the DB, raw stores and member directories (#460, 2026-10-09)

- Result: under team-flow decision 10, now in AGENTS.md, the owner agent's native tools no longer read the product DB (with `-wal`/`-shm`), the raw stores, `member_root` or the member temp root, on either backend. Logical and physical paths are both denied, through Claude's Read rules and Bash sandbox and the owner's Codex `host-workspace` profile. The owner's workspace, downloads, wiki, policy and web tools are unchanged; the daemon and the MAMA MCP server keep their own DB access. Boot refuses a workspace inside the raw stores.
- Evidence:
  - Native proof on a temp fixture (`scripts/p6b-owner-native-smoke.mjs`), never the live config. Claude, one owner turn on the owner's own login store: Read, Bash, Grep and Glob of the DB, a raw DB and a member file were refused by the CLI and the sandbox, not declined by the model; the workspace control file was read; MAMA `help` completed. Codex: the owner turn wrote the profile and stopped at 401 because the fixture home has no login, so no model ran; under that profile the same reads were refused and the control read.
  - Live copy, 2026-09-25 to 10-08: the owner agent made 107 native Bash and 6 Read calls, none on the DB or raw stores, so the deny removes nothing it used.
  - The full standalone suite passed (1662). Owner turns on a live copy were identical to main apart from the deny lists.
- Reviews: the Codex bot found that a workspace configured under the connectors root would become unreadable, so boot now refuses that overlap. It also found that a Codex transcript showing a successful denied read could be ignored by the harness; that guard is restored. Its docs finding is answered by this entry.
- Found along the way: the harness first hid the macOS login keychain behind a fake HOME ("Not logged in", no model ran), then used a non-default credential path that kept the MCP server from starting. Both are fixed; two model turns in all.
- Still open: P6c, member alerts (#461). Not deployed: ships with the next release.

### P6c: a member's refused connection alerts the owner with principal, host and time (#461, 2026-10-09)

- Result: under owner decision 7, a refused connection from a member session alerts the owner with the principal, host and time only. Each Claude member session binds its own deny-all proxy when it first runs, so every refusal names its member and nothing infers the principal from timing. The refusal is stored and delivered as exactly `{principalId, host, time}`, picked before it reaches the shared security log. The alert reads "Member connection refused by the sandbox proxy" with the member, host and time, grouped per member and host like the owner's proxy alerts, and the security viewer shows it as `member_connect`. A member's shell starts stay in `tool_traces` only. The owner's proxy, alerts and stored events are unchanged. Members still have no web tools.
- Evidence:
  - Two members' HTTP and SOCKS refusals through their own proxies are attributed to the right principal and stored and alerted with exactly those three fields; a sentinel in the path, query, body and command appears nowhere in the alert, the log or `/api/security/events`.
  - A repeat to the same host is stored but grouped. Each Claude member session gets its own proxy ports, distinct from the owner's.
  - The full standalone suite passed (1670). Owner turns on a live copy were byte-identical to main on both backends.
- Reviews: the Codex bot found that the viewer rendered a member refusal row as `undefined`; it now has its own row. CodeRabbit found nothing. I replaced the worker's raw JSON alert with readable text and added grouping, so one member cannot flood the owner.
- Still open:
  - As for the owner, a direct socket the OS sandbox refuses and Codex's OS-level network deny never reach a proxy.
  - A member's error strings in `daemon.log` stay open until one carrying member content is reproduced.
  - Not deployed: P3a, P3b, P4, #457, P5 and P6 ship with the next release, core first.

### Release mama-core 8.2.0 / mama-os 0.71.0 (2026-10-09)

- Result: P3a, P3b, P4, #457, P5 and P6a–c are live from 22:15 KST: the live checkout was fast-forwarded to 29076130e (#462), built and restarted. Every boot stage passed with no errors. The live config passes the new boot checks: default workspace, no overlap with downloads or connectors, `member_root` unset, so no member session starts.
- Evidence:
  - The owner's generated Claude settings deny the DB and its `-wal`, the connectors directory and the member temp root, and still allow the workspace and downloads.
  - One owner turn on Telegram (22:41, "summarise what I said on Telegram today") answered with the owner's five messages of the day in 33.5 s. It made 9 MAMA calls and refused nothing; three `source.recent` calls were rejected for the model's own invalid input.
  - The model never read the `chat` source itself. On a copy of the live DB and chat raw store, run with the deployed build and no model, the owner's access holds its 3 chat channels and no connector-wide chat. `source.search` on chat returned hits, `source.read` of the owner's own chat succeeded 3/3, and the Slack wide read still works. The copy was deleted afterwards.
- Publication: release run 37935323493 tagged v0.71.0 and deployed the docs site. Publishing mama-core first failed with npm `E404` on PUT, so mama-os was skipped: the `NPM_TOKEN` secret, set on 2026-07-11, had reached npm's 90-day limit for write tokens that day. The owner renewed it (a granular token, read and write on the three packages, 2FA bypass, 90 days), and rerunning the failed jobs published `@jungjaehoon/mama-core@8.2.0` and `@jungjaehoon/mama-os@0.71.0` (core `^8.2.0`) and created the v0.71.0 release. The registry listed both a few minutes later.
- Still open:
  - The token expires around 2027-01-07. npm trusted publishing (OIDC from `release.yml`) would remove the renewal; it needs the owner's setting on npmjs.com for each package.
  - The core `principal-records` keyword-fallback test fails locally wherever the embedding model is installed, because search takes the vector path; CI passes it.

### P7: the owner enrolls a member by picking them in the owner's DM (#463, 2026-10-10)

- Result: `manage.member.enroll` runs only in the owner's own message turn; delta, scheduled, report, replay, member and subagent turns are `denied`. It takes no person, chat, request id or grants, refuses when `member_root` is unset, and sends the owner's DM a one-time `request_users` keyboard. The gateway matches the `users_shared` reply to the pending request in memory and consumes it once; non-owners are dropped before it, without a reply.
- The host completes on the serial turn chain through the dispatcher:
  - It refuses the owner's own id, an id still in `owner_user_ids` (team-flow decision 11) and an inactive member; an active member is `exists`.
  - It registers an unknown id, or moves an owner-bound id that is no longer listed (core `moveIdentityToMember`).
  - For a new member it clears the P4 smoke state, validates access and paths before commit, and serves the member.
  - The owner gets a receipt without the Telegram id; the model never sees it.
- Evidence:
  - 25 gateway and dispatcher tests (a fixture Telegram gateway and the real dispatcher) and 3 core tests; the worker reports them failing before the change.
  - The full standalone suite passed (1694). Core: 1113 passed and 1 failed, the known local-only keyword-fallback test.
  - Owner turns on a live copy were identical to the deployed P6b state on both backends.
- Reviews: CodeRabbit found that a rejected host completion left the owner at "selection received" with no outcome; it now arrives as a refused receipt with its reason. The Codex bot found nothing.
- Still open: not released or deployed. The live check needs `member_root` in the owner's config, then the owner asks for enrollment and picks the first member. That must be refused, because the id is still in `owner_user_ids`, and the refusal proves the button and `users_shared` on real Telegram without enrolling anyone. Members are still not admitted (P10).

### Release mama-core 8.3.0 / mama-os 0.72.0 and the live enrollment check (2026-10-10)

- Result: P7 shipped. Release PR #464 and run 38018338952 published core 8.3.0 and mama-os 0.72.0 (depending on core ^8.3.0) and created release v0.72.0. The live daemon has run ad716e29c since 11:51 KST, deployed after an idle check. At the owner's request `member_root` went into the live config; both builds loaded that config first. The boot was clean through `report_scheduler`, and the owner's sandbox `denyRead` now includes the member root, so P6b is in force.
- Live check: at 11:53 the owner asked for enrollment in the DM. The agent read the action's help and called `manage.member.enroll`, which returned `pending` with no id in model-visible data, and the keyboard message arrived. On Telegram for macOS the reply keyboard stayed folded behind the keyboard icon in the input box, and the owner found the button there. At 11:56 the owner picked the co-owner. The host completion is traced with the owner as actor under a `member-enrollment:` operation, was refused with principal `owner`, and the receipt reached the DM. Read-back: one principal (the owner) and two Telegram private identities bound to it, as before. `daemon.log` is clean.
- Still open:
  - Fixed in #465, not yet deployed (it ships with the next release; live still shows the old text): the refusal told the owner to remove the id from `owner_user_ids`, which contradicts team-flow decision 11 (co-owner), and the keyboard message did not say where the button is.
  - No member is enrolled yet, so the real member checks of P8–P10 need another person or a test account. Members are still not admitted (P10).

### P8: the owner grants, revokes, suspends, resumes and offboards a member (#466, 2026-10-10)

- Result: six owner-only `manage.member.*` actions in the owner's own message turn (team-flow decision 12): grant and revoke a project-partition read, suspend, resume, offboard, list. They run on the shared serial chain, so a change applies after a running member turn and a receipt means it is in force.
  - Grant and revoke reset the member's session and keep its files and personal records.
  - Suspend and offboard reset and stop the session, and set the runtime directory aside under `member_root` and the temp directory under the member temp root.
  - Resume serves a fresh environment with the grants that remain. Offboard revokes every grant and keeps the identity binding, so enrollment keeps refusing that id.
  - Queued inputs that have not reached the native transport are cancelled with a host reason.
  - The owner principal and its co-owner identities are refused as targets, and without `member_root` no change is committed.
- Evidence:
  - 25 lifecycle tests through the real dispatcher on Claude and Codex, plus core transition, grant and mailbox tests, each failing before its change.
  - Full suites passed: standalone 1716/1716; core apart from the known local-only keyword-fallback test. CI was green on every push.
  - Owner turns on a copied live DB were identical to P7 on both backends.
- Reviews: four rounds; CodeRabbit raised 1 finding and the Codex bot 9.
  - Nine were fixed, each with a test:
    - resume cancels queued inputs before serving;
    - the temp archive stays beside its source;
    - the runtime rechecks the claimed row by its id;
    - a failed suspend cleanup can be retried;
    - a grant can be revoked while the member is suspended;
    - a grant that later overlaps an owner default can be revoked;
    - nothing is committed without `member_root`;
    - the summary names both archive locations;
    - retiring a member resets its pooled session (P1). Stopping had kept the pool entry, so a resume would have reopened the archived context; the fixture's own fresh flag had hidden that.
  - One was declined: member administration is limited by principal, not by chat.
- Still open: not released or deployed. The live check needs a member other than the co-owner (another person or a test account). Member messages arrive only from P10, and restart recovery for member messages moved there.

### Release mama-core 8.4.0 / mama-os 0.73.0 and the live member list (2026-10-10)

- Result: P8 and #465 shipped. Release PR #467 and run 38027879169 published core 8.4.0 and mama-os 0.73.0 and created release v0.73.0. The live daemon has run f835b1845 since 14:35 KST, deployed after an idle check (no running model runs and no pending or claimed inputs); the boot was clean through `report_scheduler`.
- Live check: at 15:23 the owner asked for the member list in the DM. The agent read the help, called `manage.member.list` and got `members: []`, and it answered that no member is registered. `daemon.log` is clean.
- Still open:
  - The same answer said the morning's enrollment was still waiting for a pick, though the owner picked the co-owner at 11:56 and was refused. The enrollment receipts (selection received, refused, created) go to Telegram straight from the gateway and are stored in no record the owner agent reads, so even a perfect model could not know the outcome. The receipt has to reach the owner's conversation record.
  - Real member checks wait for P10 (owner, 2026-10-10).

### Enrollment receipts reach the owner's record and the member list (#468, #469, 2026-10-10)

- Result: every `users_shared` pick from the owner's DM now ends in one exchange in the owner's conversation record (#468). The exchange is a selection item with a host marker and the host receipt, exactly as delivered; it holds no user id and starts no turn. `manage.member.list` returns the last five receipts as `recentEnrollments` (#469). Both are live from main without an npm release (#468 since 16:27 KST, #469 since 16:44); boots were clean.
- Live evidence after #468: at 16:29 the owner asked for enrollment and picked the co-owner, and the selection and its refusal receipt were stored. The agent still said twice that the pick was pending: it pulled only the member list, and the running session never sees records written outside its turns. The owner chose to put the answer in the list (#469) over a pointer in the descriptions or a next-turn notice.
- Reviews: CodeRabbit found that a record throw in `finally` replaced the send error; it is now logged loudly. Two Codex points were declined with reasons: persisting before sending, and putting docs in the PR.
- Live check after #469 (23:03–23:17 KST): the owner asked for enrollment, picked the co-owner at 23:17 and asked how it went. The selection and its refusal receipt were stored with the marker and `deliveryVerified = 1`. `manage.member.list` returned that one receipt with `at` `2026-10-10T14:17:13.000Z`. The agent still answered wrongly: the only result was the 16:29 refusal, and nobody had picked for the 23:03 request. Its turn header and session-start lines are in owner-local time (`23:17 (Asia/Seoul)`, `[10-10 16:29]`). It read the UTC 14:17 as earlier than 23:03 and matched the identical text to the 16:29 refusal. Every other action that returns a time gives owner-local time with the zone named (`source-actions.ts`, `report-source-actions.ts`, `security-events.ts`); `timezone.ts` records why the host does this. `manage.member.list` was the only action giving UTC, so the fix brings it in line with that convention; it adds no new mechanism.
- Fix (#470): `manage.member.list` gives each receipt time in owner-local time with the zone named, read at call time and without `member_root`. Without the change, 11 receipt and lifecycle assertions fail; with it, the standalone suite passes (1736 tests). CodeRabbit and Codex found nothing. It is live from main since 23:47 KST; the boot was clean.
- Live after #470 (23:59 KST): the owner asked for the member list. `manage.member.list` returned the 23:17 refusal with `at` `2026. 10. 10. PM 11:17:13 (Asia/Seoul)`, and the agent answered that the latest attempt, at 23:17, was refused because the pick was an owner, and that no member is enrolled. The daemon log was clean apart from the known Chatwork/Slack timeouts.
- Still open: a pick that creates a member needs an identity outside `owner_user_ids` (P10). The 16:29 pick has no marker and will not appear in the list. #468, #469 and #470 ship to npm with P9.

### P9 plan pass (2026-10-11)

- Result: a read-only Codex pass (`gpt-6.1-sol`, xhigh) mapped the product stores that hold a member's personal records, with file:line evidence, before the design ([work list](work/member-erasure.md#product-p9-owner-decision-13-2026-10-11)). The owner settled three questions the same day (team-flow decision 13): a second member message confirms, erasure always exports first, the member stays enrolled.
- Stores: the chat raw store is one SQLite per connector (`chat/raw.db` `raw_items`, plus `pending_core_projections` holding raw payloads), selected by `user:<member>` scope, not by author (host receipts and replies share the scope). B1 does not touch the product `connector_event_index`; its `current_observation_id` references the observations B1 deletes, so the index rows go first. The message ledger is one JSON file shared by all gateways; member entries are found by the DM target and key. Member files are the `<member_root>/<id>` tree (workspace, downloads, Claude config, Codex home and runtime, session credential, MCP journal), the Claude temp dir and P8's `.retired-` archives; transcript file names were not found, so the whole tree goes. `.codex/auth.json` holds a copy of the owner's managed credential and never enters an export.
- Timing: core acks an input (`nativeInputs.settle`) after the delivery returns and the shared chain slot is released (`runtime.ts:676-688`), so the product cannot see the confirming turn settle; erasing earlier keeps that input, its run and its traces `in_flight`. Core gets an `onSettled` hook beside `onDead` and `onUncertain`. Unserving a member during its own turn would delete its socket credential mid-turn, so the unserve waits for the erasure job.
- Gaps found: no member equivalent of `isOwnerMessageTurn` (member messages share the `owner_message` kind; `memory.share`'s check reads the ref format only), no host text send to a member DM, and no durable erasure intent (core receipts are `erased` or `nothing_to_erase` only). The last joins P10's restart recovery.
- Still open: the implementation; P9 cannot be checked live before P10 admits member messages, so its proof is a fixture run like B1's.

### P9: a member exports and erases its personal records (#471, 2026-10-11)

- Result: `records.export` and `records.erase` are member-only actions in the member's own message turn; they take no principal. An erasure needs a preview token and a later member message; when that turn settles (core `StimulusDelivery.onSettled`, new), the host retires the member, sends one zip of its records and files to its DM, and only after Telegram accepts it deletes the trees, the chat index, the B1 core records, the chat raw rows and the member's ledger entries, then serves the member again with its enrollment and grants and records a plain receipt in its chat. Merged as 07fbc59b4; not released or deployed yet.
- Evidence: fixture tests only, because member messages are not admitted before P10 (decision 13): denied from owner, delta, scheduled, replay and subagent turns; exports equal core plus product rows with no credential or account file; owner rows, ledger entries, files and a shared revision unchanged after erasure; failed, oversized, uncertain and partial runs; cancelled queues; a fresh session afterwards. The standalone suite passes (1791 tests); core passes except the known local keyword-fallback test.
- Reviews: an independent Opus review (no P0/P1) and eight bot rounds. Fixed: a sparse file could block the event loop, credential temp files and the owner's account file could enter the zip, hard links blocked erasure for good, queued messages were lost on a failed delivery, files or messages could change between the export and the deletion, the receipt misstated pre-deletion failures, and a member's exports could pause the owner. Declined with reasons: a steering-path cancellation check, and checks in the PR.
- Still open: P10 owns receipt recovery after a restart, a confirmed erasure surviving a restart, and pausing only the erasing member's claims. Core follow-up: B1's snapshot reads whole tables for the preview and the export. #468–#471 ship to npm together.

### Release mama-core 8.5.0 / mama-os 0.74.0 (2026-10-11)

- Result: #468–#471 released together (#472; core first). Both versions are `latest` on npm; mama-os appeared a minute after the workflow, which reported npm still processing it.
- Live: the main checkout runs a2e491baa from 13:49 KST after an idle check, `pnpm install` (new `fflate`), build and restart; every boot stage passed with no new error.
- Owner turn on the new build (17:19 KST): "멤버 목록 보여줘" was claimed, answered and acked; the reply was delivered (`deliveryVerified = 1`) and said that no member is enrolled and that the latest attempt, last night at 23:17, was refused as an owner. The scheduled record orders and the 17:00 report also settled. `daemon.log` since the restart has no error apart from the known Chatwork/Slack timeouts. The agent guessed two action names (`manage.members.list`, `member.list`) before `help` led it to `manage.member.list`; a model miss it corrected itself, not a host gap.
- Still open: P9 waits for P10 to be checked live.

### P10 plan pass (2026-10-12)

- Result: a read-only Codex pass (`gpt-6.1-sol`, xhigh) mapped every single-owner assumption in core and the product, with file:line evidence, before the design ([work list](work/owners-are-members.md)). The owner set the model the same day (team-flow decisions 11 and 14): owners are members with an `owner` role, the room decides where a record belongs, unattended work runs in the common session, each member gets its own reports, owners suspend and resume each other.
- Model: Codex proposed several owner principals, a non-person kind and new grantor checks in core. The design keeps core's one active owner principal as the common principal instead; it already has the contracts the model needs: one active owner (`m/064`), grants issued by it, member-only transitions and erasure (`principal-records.ts` `requireMember`), the session that is never removed (`principal-sessions.ts:133`), and `moveIdentityToMember` (`principal-repository.ts:460`) for the two live ids. Core needs a role table and an `ensureOwner` without an identity (today it always binds one).
- Gaps found: admission reads `owner_user_ids` and `allowed_chats` and sends every message to the one owner intake (`telegram.ts:545-548`); no input or chat item stores the sender (`telegram.ts:623`, `chat-sources.ts:19`), so the two owners' past group messages cannot be told apart, while DM items can by channel; `onMemberResult` is not wired in the daemon; recovery skips a DM missing from `allowed_chats` (`telegram.ts:730`); the native session gives web tools by a missing principal (`native-session.ts:243`); the common thread holds DM history; reports have one config, one state file and one chat (`report-scheduler.ts`); nothing checks for a last active owner; `claimNext` takes no per-principal eligibility (`mailbox.ts:495`).
- Live config, shape only: the owner chat is the group room and the co-owner's DM is not in `allowed_chats`; 25 of the last 42 owner messages came from the DM and 17 from the group, so under the room rule business said in a DM becomes personal. Reports go to the group too: `sendToOwner` sends to `owner_chat_id` (`telegram.ts:293-297`), and the config's `os_report_chat_id` has no reader (it was first misread here as the owner's DM).
- Opus review (same day): the model holds every core contract it claims, and a role table is the smallest store (grants hold only sources and memory scopes, `m/065`; a member grant may not overlap the owner's defaults, `principal-access.ts:8-20`). P0s fixed in the work list: once both people are members, one owner could suspend or offboard the other in P10.1 (the only target check is `kind`, `member-lifecycle.ts:139-145`), so P10.1 refuses owner targets; DM attachments landed in the shared downloads folder the common session reads (`telegram.ts:617-622`), so the sender is resolved first. P1s folded in: DM replies pass `allowed_chats` and are stored under `user:owner` (`telegram.ts:269`, `chat-sources.ts:64-72`); the owner's DM session was unspecified; DM corrections never reach deltas, and `memory.share` has no owner route; the cutover's in-flight rows, P4 smoke state and `owner_user_ids` readers; authority checks compare with the common id; report runs need a key, a reset and a scoped `report.read`. A last-active-owner check was dropped: with self-suspend refused the caller always stays active, and a check on the chain covers two owners suspending each other.
- Owner answers: the pre-P10 DM chat moves to the owner's personal records; an owner's DM session is a member's session, no web tools; owners suspend and resume each other only (team-flow decision 14).
- Still open: no code yet; P10.1 is next.

### P10.1: owners are members; each person answers in its own DM (#473, 2026-10-12)

- Result: core keeps its one owner principal as the common principal (no identity) and adds consumer-defined roles on members (migration 104) and `moveRecordsUserScope`. Telegram admits a DM by the registry to that member's own session, also when the DM is in `allowed_chats`, and a group in `allowed_chats` only from active owner-role members, into the common session with the sender stored. DM attachments, replies, interruption notices and their recovery stay with the person. An owner's DM session is a member session with no web tools that also reads the common records; `manage.member.*` refuses owner targets. `telegram.owner_user_ids` goes, `owner_chat_id` must be a group, and `mama register-owner <telegram id>` moves each owner to a member with the `owner` role. Merged as 2fbb76e34; not released or deployed.
- Evidence: standalone 1834/1834 before the bot round and the two report tests after it (25/25); core 1133/1134 (the known local keyword-fallback test); CI green. A dry run on a copy of the live data (database, chat raw store, message ledger, Codex threads; `member_root` redirected to scratch): the first run moved 233 DM chat items in the raw store, the index and the observations to the first owner and cleared one common Codex thread, the second created the co-owner with no items to move, a rerun changed nothing; 179 group items stayed common; the live database has no checkpoints. The copy was deleted.
- Reviews: Opus found no P0; fixed a DM reply that fell through to the common chat after a restart, a Codex thread path the daemon does not use, and a workspace deleted when promoting an existing member. Bots: cleanups before the commit, a private chat refused as the common channel (a solo owner needs a group with the bot), setup order. Declined with a reason: suspending a compromised owner account waits for P10.3; until then, stop the daemon.
- Still open: release, then the live cutover (remove `owner_user_ids`, register the first owner then the co-owner with the daemon stopped); the live checks need the co-owner to open a DM with the bot. Enrollment is unavailable until P10.3.

### Release mama-core 8.6.0 / mama-os 0.75.0 and the live cutover (2026-10-12)

- Result: #474 released core 8.6.0 then os 0.75.0 (npm `latest`). The live checkout moved to 09e8ddf5a and was built after an idle check (no running model run, no pending or claimed input, every ledger entry delivered). With the daemon stopped, `telegram.owner_user_ids` was removed from the live config (a copy loaded first; every other key unchanged), and `mama register-owner` ran for the first owner, then the co-owner.
- Evidence: the counts matched the dry run: the first run created a member, moved its identity, granted `owner`, moved 233 DM chat items (raw, index, observations) and cleared one common Codex thread; the second created the co-owner's member with nothing to move. Read-back: one common principal with no identity, two active members with the `owner` role, chat 179 common and 233 personal in both the database and the raw store, schema 104. The daemon booted through every stage at 20:49 KST with no error in `daemon.log`.
- Still open: the owner's live turns: each owner's DM in its own session (the co-owner opens a DM with the bot first), a group message in the common session with its sender, a DM image, a rule change asked in a DM refused with the common channel named.

### P10.1 live: the first owner's DM turns (2026-10-12)

- Result: five DM messages from the first owner (20:54–21:14 KST) ran in that owner's own member session; each message and reply is stored in its chat bound to its personal scope, authored by its member agent. The question about today's work was answered from the common records (Trello work, schedule, the lodging tasks). A photo was downloaded into that owner's member downloads folder (nothing new in the common folder), read in the same turn, and a translated image made in its workspace was delivered to its DM. No web tool was called; deltas and the 21:00 report ran in the common session meanwhile; `daemon.log` shows no error.
- Gap found (program, not model): the first DM answer used markdown bold and lists against `owner-policy.md` rule 13, because an owner's DM session is a member session and gets neither the owner-policy layer (`native-session.ts:425-426`) nor the common owner rule records (`member-session.ts:142-152, 178-201`). The owner's correction was saved as a personal record (`telegram_reply_format`, bound to that owner only), looser than rule 13. The owner decided the DM session reads the owner rules read-only; fix in progress.
- Still open: the co-owner's DM, a group message in the common session with its sender, a rule change asked in a DM; none arrived after the cutover (no dropped message either).

### P10.1 follow-ups: owner rules, who is who, and web in an owner's DM (#475, 2026-10-12)

- Evidence (live, 21:40–22:06 KST): the common session could not tell the two owners apart (the member list had no roles; the turn header named no sender); the co-owner's DM session greeted the co-owner as the first owner and invented that its account was registered to the first owner (its turns named no principal, and the common records name the first owner throughout); a web search asked in the first owner's DM failed (member tools, by the owner's earlier choice), and its refused shell connection was routed as a member alert to the common channel.
- Result: an owner-role DM session gets the owner policy layer and the common owner rule records read-only (labelled `[owner rule]`), web search and web fetch on both backends; its WebFetch and refused-connection alerts go only to that person's DM, and the shared security log keeps only event id, principal, kind and time for them. `manage.member.list` returns roles; a common turn names its sender's principal and roles, a DM turn its own. Roles are compared each turn. Merged as 86de3ea10 and deployed from main at 23:14 KST (idle checks clean, every boot stage, no new error besides the known shutdown poll race); not on npm yet.
- Reviews: Opus found one P1 (full URLs and shell commands from an owner's DM in the shared, common-readable security log), fixed; P2s on role timing, optional alert routing, rule labels and common-principal attribution, fixed. CI green; bots without findings. Codex edited docs/development and AGENTS.md against its brief; reverted.
- Still open: the owner's turns on the new build (DM answer format, DM web search, the co-owner's greeting, a group sender); a rule change asked in a DM.

### A personal session does not give the model the owner's account email (#476, 2026-10-13)

- Evidence (live, 2026-10-12 23:18 KST, on #475): the owner's DM answered in plain sentences (policy rule 13 held) and ran two web searches; asked who it talks to, it quoted the owner's Claude account email, which no tool had read. Personal sessions sign in with the owner's login, and the CLI writes the account profile into each session's own config dir (`claude-config/.claude.json`, `oauthAccount`). Hand test on CLI 2.1.293 with a scratch config dir: with `emailAddress` present the model's context names the email; removed before start, the model sees none and login works; the CLI writes it back during a run, but a running process keeps its startup context (a second turn still sees none); `CLAUDE_CODE_USER_EMAIL` changes nothing; name and organization fields never reach the model.
- Result: core gives the persistent Claude process and the one-shot wrapper an optional `beforeSpawn` hook, called before every spawn including a replacement after an early death (Codex bot P1); personal sessions remove `oauthAccount.emailAddress` there. The common session's default config is not touched. Merged as 82f742a61, deployed from main at 10:49 KST (idle checks clean, every boot stage); core changed, so the next npm release publishes core first.
- Still open: a live turn asking a personal session who it talks to; the co-owner's DM greeting; a rule change asked in a DM.

### P10.2: restart recovery per person (#477, 2026-10-13)

- Result: since P10.1 a Telegram response finds its person through the registry, so DM replies, interruption notices and their recovery already went to the right person. Two per-owner paths remained and are fixed: a `ready` outbound host message to the DM of an active registered member (P9 receipts, owner-role DM alerts) recovers after a restart even outside `allowed_chats` (unknown and inactive targets are still skipped), and member sessions get `closeUncertain`, so a personal input left uncertain by a restart closes when answered or gets one interruption notice in its own DM. No ledger principal field: the registry names the person from the DM target.
- Evidence: new restart cases for an owner-role member and a plain member (processing and ready DM turns, answered and unanswered uncertain inputs, an outbound receipt to a DM outside `allowed_chats`, an unknown target, a group turn) fail before and pass after; standalone 1884/1885, the one failure a `session-per-principal` shell-network trace test that passes 3/3 alone (load timing). CI green, bots without findings. Merged as c4f0c5fef, deployed from main at 11:18 KST (idle checks clean, every boot stage). Not on npm yet (#475–#477 wait for the next release, core first).
- Live the same morning, on #476: the first owner's DM, asked whom it talks to, still named the account email, from its own earlier replies in session-start history; its personal Claude process had started after the fix with the field removed. The owner told it his name, saved bound to his personal scope only.
- Still open: a live restart during a DM turn; the co-owner's DM (whether it knows the email); a rule change asked in a DM.

### P10.3: owners manage from their DMs and suspend each other (#478, 2026-10-13)

- Result: one authority check, the caller holds the `owner` role in its own message turn (the session principal in a DM, the recorded sender in the common channel), gates `manage.member.*` and enrollment from an owner's DM or the common channel; `owner.timezone.set` stays common-channel. Enrollment works from an owner's DM again, pending per owner. Owners suspend and resume each other, re-checked on the chain; self-suspend, owner offboard and grant/revoke on an owner are refused; a suspended owner's queued group messages are skipped and closed with the interruption notice. `memory.share` from an owner's DM binds the common default scopes. Management receipts are also common host exchanges with the acting owner. Discord and Slack common turns record no person and cannot manage.
- Evidence: Opus review found a P0 (an owner's share was bound to partition scopes too, so a plain member with a grant read it; reproduced with the built dist) and a P1 (a suspended owner's queued group messages still ran); both fixed with tests and the probe rerun clean. Bots: one P2 (the skipped message's Telegram entry stayed processing), fixed. The enrollment tests P10.1 removed are restored. Standalone 1909/1909, CI green. Merged as fbdbd9fad, deployed from main at 13:08 KST after a running turn finished (idle checks clean, every boot stage).
- Still open: an enrollment and a suspend/resume between owners on live Telegram; npm release of #475–#478 (core first).

### P10.4 plan pass (2026-10-13)

- Result: a read-only Codex pass mapped what personal jobs and notices need. Core's `mailbox.scheduleWake` is a one-shot alarm with no caller and no link to work; the report scheduler is hour-based and common; member delivery takes only `owner_message`; a stateless run needs no core mode (per-call session keys and `resetSession` exist); `[ack]` already means "checked, nothing to send"; no job store, recurrence or per-person anchor exists; a common delta turn cannot read the member list; `sendMemberText` sends but stores nothing in the person's chat. The owner answered four questions (team-flow decision 14): common reports stay in the group, only the latest missed occurrence runs, at least an hour apart and ten jobs per person, and candidates from common facts with the person's own turn deciding.
- Design: heartbeat is a job whose instruction says to tell only what matters, given the time of the last completed occurrence; event notices pass only refs to the recipient's turn, never the common reason, because that text could carry what the recipient may not read.
- Still open: implementation (P10.4a, then P10.4b).

### One turn chain per principal (#480, 2026-10-13)

- Result: each principal has its own turn chain, so a DM no longer waits for the common session or for another person's turn (owner decision 2026-10-13, replacing P3b's one shared chain). Work that creates or sets aside member directories (enrollment, serving, suspend, offboard, resume) takes one exclusive lane that waits for running member turns but not for the common session; export and erasure run on the member's own chain. A management change on a busy target is a durable core `host_job` mailbox row of that target (channel `member-management`, idempotent by command id, skipped by export and erasure, no transport identity in the payload), so it survives a restart and records its common receipt once; resume is idempotent. A DM waiting on the slow path (serve-on-demand, an erasing member) claims its ledger entry before the handler returns, so a restart sends its interruption notice, and the member and daemon intakes now pass the storage probe, so that notice is marked delivered once. Core claims per principal and scans past a saturated principal.
- Evidence: the trigger was live: over 21 DM turns the median wait was 0 s and the longest 20 s, behind a 21 s common turn. Two Opus reviews and several bot rounds fixed, among others, a Telegram handler that awaited the exclusive lane (all intake stopped), a change on a busy target lost at restart, a queued management job that put the managing owner's chat id into the target's export, and the missing storage probe (first on the member intake, then in the daemon's logging wrapper). Standalone 1965/1965, core green but the known local keyword-fallback test, CI green. Merged as 0f714bf73 with admin rights on the owner's instruction; deployed from main at 19:01 KST after the 19:00 reminder turn finished (idle checks clean, every boot stage, clean shutdown).
- Deferred: shutdown closes the owner runtime before the gateways, so an enrollment completion caught by a shutdown can lose its common receipt (the same order on main before this PR); the fix is a two-step owner stop, with P10.6.
- Still open: a live turn showing a DM answered while a common turn runs; npm release of #475–#480 (core first).

### Live: a PPTX request and the closed shell (2026-10-13)

- Evidence: asked in the group to turn a PDF into a PowerPoint with the same graphics (17:08 KST), the common session checked for python-pptx with `python3 -I`, which hides the user site where the library is installed (`~/Library/Python/3.14`), then ran `pip3 install --target ./pylibs python-pptx`; the deny-all proxy refused six pypi.org connections (corrected 2026-10-14: `security-events.jsonl` shows the alert gate sent one connection alert and suppressed the other five within the minute, plus one alert for the command itself; two alerts, not six). Four seconds later it found the library without `-I` and went on. `mama init` installs no Python library, and member sessions deny the owner's home, so members cannot use these libraries at all.
- Owner decision: shell egress stays closed; the host installs a curated document toolkit outside HOME for every session (P10.4c); shell connection alerts are grouped per destination within a minute.
- Same turn: the PPTX (15 editable slides) was sent at 17:11 unchecked; the agent said no renderer exists to look at the slides (no `soffice` on the machine) and that the font it named may be replaced on the Mac. P10.4c adds a headless office renderer and CJK fonts.

### P10.4a: personal jobs, cron and heartbeat (#481, #482, 2026-10-14)

- Result: in its own DM turn a person, owners included, creates, lists, changes and deletes its jobs (`schedule.job.*`: 5-field cron with an IANA zone, an instruction, on/off). The host refuses occurrences less than an hour apart over a full year of the zone's DST shifts and more than ten active jobs; standard cron day rules, a repeated fall-back time runs once, a gap time once after the gap. A scheduler tick (each person in its own try) enqueues each due occurrence once through the person's member lane; after downtime only the latest missed occurrence runs, and a resume starts from the resume time. The run is a stateless turn on a job session key under the person's current access; `[ack]` sends nothing, another result goes once to the DM through the ledger and is stored as a job exchange. Final failures (empty result, definitive rejection, person no longer active, job changed or deleted, superseded) close the occurrence once without completing it. Job writes replay by operation id; the common session has no `schedule.job.*`.
- Evidence: Opus review (no P0/P1, seven P2) and four bot rounds on #481 (replay of recallable writes, DST spacing, per-person tick isolation, a boot tick that failed boot, closure per occurrence, an archived occurrence never closed after a crash); all fixed with tests. The Codex review of #481's last commit arrived after the merge: a rejected job receipt was never pruned and would fill the ledger's 10,000-entry limit (ten hourly jobs in about 42 days, then every outbound send fails), and a delivered result was lost when the job changed before its archive; both fixed in #482 (receipts retired at close; the delivery receipt read before the version check). Standalone 2075/2075, CI green, Codex code and security reviews clean on #482. Merged as 5892d8427 and 2003d47e6 with admin rights; deployed from main at 01:58 KST (idle checks clean, every boot stage including `personal_job_scheduler`, no scheduler error).
- Still open: a job created, run and answered on live Telegram (no person has a job yet); npm release of #475–#482 (core first).

### P10.4b: event notices (#483, 2026-10-14)

- Result: the common session reads a member directory (principal, name, status, roles, granted partitions; no transport ids) in any common turn, and from a record order names a candidate with `member.notice` (refs only: observation refs and record ids; no reason or preview). The host keeps a ref only when both the common session and the recipient can read it, queues one input per recipient and source delta (retried orders and carried batches queue nothing new), never waits for a member lane in the common turn (a new optional core `prepareNative` port serves an unserved recipient in its own delivery), and queues nothing in replay. The recipient's stateless turn re-reads the refs under its current access just before it runs and again before any send; a lifecycle change since enqueue (core migration 105 records status transitions) or a revoked ref closes it without sending. `[ack]` sends nothing; a result goes once to the DM and is archived as a notice exchange; close receipts stay out of recall; nothing returns to the common session. Personal turn receipts retire through the shared ledger, with or without Telegram.
- Evidence: Opus review (no P0/P1; three P2: a probe of a member's personal records through the recipient-only filter, a carried batch noticed twice, no run-time access check) and three Codex bot rounds (stored results sent after revoke or suspend/resume, store errors read as unreadable, close receipts crowding session start, carried-batch markers, Telegram-off retirement, record ids reopening a noticed batch); all fixed with tests. Migration 105 applied cleanly to a copy of the live DB first. Standalone 2123/2123, core 1155/1155, CI green, Codex code and security reviews clean. Merged as 641ab84a6 with admin rights; deployed from main at 05:22 KST (idle checks clean, every boot stage, schema 105 live, no errors).
- Still open: a real delta naming the co-owner as assignee bringing one notice to the co-owner's DM; a plain member's notice (needs a member without the owner role).

### P10.4c: a managed document toolkit and a host renderer (#484, 2026-10-14)

- Result: `mama tools install` (also the last step of `mama init`) builds a versioned toolkit under `tools_root` (default: the Shared folder beside the home folders; a marker file, uid-owned, no shared-writable ancestors): a venv from a hash-pinned lock (python-pptx, python-docx, openpyxl, PyMuPDF, pdfplumber, reportlab, Pillow), pip removed, LibreOffice and Noto Sans/Serif CJK from brew casks cloned in with `cp -c` after a Gatekeeper assessment, a fontconfig file; it smoke-tests through the session PATH, switches `current` atomically and keeps the previous version. Every native session gets `current/bin` first on its shell PATH. Rendering is a host action, `document.render`: a file in the caller's workspace becomes a PDF and page PNGs beside it, staged in a host-only root every session denies, under a macOS sandbox-exec profile (no outbound network, Apple Events denied, writes only to its temp, output and LibreOffice's /tmp pipe, credential and HOME reads denied, macros and link updates off), one at a time, with input, archive-expansion, page, 200-megapixel and time limits.
- Evidence: measured first on this machine: headless LibreOffice drew Korean and Japanese as blank glyphs until fontconfig named the fonts; LibreOffice exits 1 in the agents' Claude Bash sandbox (sandbox-exec bisect: it needs to write /tmp and bind its single-instance socket there). Opus review (one P1, eight P2) and seven Codex rounds with four security advisories (render temporaries in a shared temp dir, writable ancestors, ZIP bombs, embedded-font extraction) and installer findings (pruning foreign `v-*` and lease files, symlinked fonts, signals, Linux renders unsandboxed), all fixed with tests; one advisory (render output per principal) answered: a member's agent already writes without bound in its own workspace. Real installs and reinstalls on this machine, live render tests (CJK fonts embedded; a 30-page near-limit PDF refused at 200 MP). Standalone 2244 passed + the live render, CI green. Merged as b7af18ab1; `mama tools install` appended one `tools_root` line to the live config; deployed from main at 08:10 KST (idle checks clean, `document toolkit: present`, every boot stage, no errors).
- Still open: a PPTX made from a PDF in an owner's DM and in a plain member's DM, rendered and checked before sending, with no install attempt.

### P10.5: skills per person (#485, 2026-10-14)

- Result: a workflow record saved in a person's DM is that person's skill; in the common channel, a common skill. File skills live in a person's workspace under `skills/<name>/SKILL.md` (written by the agent) and common ones under `<tools_root>/skills/`, published from the common session's workspace with `skill.publish`/`skill.unpublish` only in a common-channel message turn of an owner-role sender. `skill.list`/`skill.read` serve the common session and every member: a plain member reads common workflows (kind `workflow` only) and its own, nobody reads another person's, and the common session never sees personal skills. Session start lists a person's skills; later turns add a line when the set changed. Listing reads bounded frontmatter, a stray entry is an invalid skill and never fails a turn, SKILL.md is capped at 64 KiB, personal reads are anchored to the resolved workspace path and opened with no symlink in any component. Lessons rank personal guidance in its own search; at most one repeated workflow lesson per turn. No `Skill` tool and no sandbox change. The legacy `~/.mama/skills/*.md` templates are not imported (they describe mechanisms removed in #325).
- Evidence: Opus review (two P1: a stray file stopped every later turn, lesson lines named unreadable ids; five P2) and five bot rounds (personal lessons crowded by common records for plain and owner-role members, retired workflows readable, an unrelated `skills/` adopting a tools root, unbounded enumeration, listing advertising unusable skills, duplicated shared workflows, version pruning capped by other skills, a symlink race on personal folders, oversized SKILL.md); one security advisory (pin personal reads) fixed; two findings answered (unpublish removes versions at once by design; the owner user scope is the common principal's). Standalone 2298 passed + the live render test, CI green. Merged as 9c13e7f5f; deployed from main at 10:33 KST (idle checks clean, every boot stage, toolkit present, no errors).
- Still open: a skill saved in an owner's DM used in its next turn, and a common skill used in another person's DM.

### P10.6: durable erasure, per-member waiting, receipt recovery and a two-step stop (#486, 2026-10-14)

- Result: a confirmed erasure is a durable host job with checkpoints (core migration 106), so a stop or crash resumes it; nothing is erased until Telegram confirms the export, and only what the export held is erased (DM ledger entries and personal host receipts written after the snapshot are kept or written after the erase, through the checkpoint). Core claiming excludes only the erasing member; other DMs, the common session, deltas and host jobs keep running. The export entry and the final receipt are reconciled after a restart; an uncertain final receipt is recorded unverified and the member is unblocked. Shutdown stops intake first, lets receipts, enrollment completions and job steps finish or reach a resumable point, then closes transports and the database ("Database not connected" after close is gone). An enrollment that selects a member under erasure leaves it unserved; the erasure serves it at the end.
- Evidence: Opus reviews (three P1, five P2 first; then P2: deferred personal writes held in memory were lost on restart; P2: writing them inside the done transaction could stall the erasure for good, since the raw store commits apart) and Codex rounds (unclaimed receipt resend, pre-claim export failure, writes after the snapshot, checkpointed jobs swept as stale, exports settled during stop, same-member enrollment during the upload); all fixed with tests that fail on the old code. Standalone 2341 passed, core 1159, CI green, Codex code and security reviews clean on the last commit. Merged as 0392aaf2d with admin rights; migration 106 applied to a copy of the live DB first (schema 106, no foreign-key violations, integrity ok); deployed from main at 14:39 KST (idle checks clean, every boot stage, schema 106 live, no "Database not connected" at the stop, only the known Chatwork room timeout).
- Still open: an erasure confirmed and resumed across a real restart; another person's DM answered during an erasure.

### Live: a Kakao question in the owner's DM and the estimate board (2026-10-14)

- Evidence: 12:38 KST, asked in the owner's DM for a character's man-hours and price, the agent called `source.search` with a platform name three times, got `connector_out_of_scope` ("may not read …; readable connectors: …") and told the owner the search was blocked by permission. Kakao chats are stored as the `kakao` family of the import connector (`<connector>:kakao:<room>`). The common session's standing text lists sources with their families; a DM session was never told. The same afternoon, asked in the group about the estimate board, the agent said it was not configured: the board was not in `connectors.json`, and the agent passed the board's URL short link as the key.
- Fixes: the board was added to the live Trello channels with its `boardId` (11 boards readable after a 12:55 restart). #487: a new DM session's `[session_start]` carries the readable-sources line under the person's own grant; the refusal no longer reads as a permission problem and carries no stored data; family names are quoted one-line labels; `trello.read` names boards next to their keys.
- Evidence for #487: Opus review and three bot findings on the first version (kinds from ungranted channels, a replay ceiling, unquoted family names); all fixed with tests. Standalone 2300 passed, CI green, Codex code and security reviews clean on the last commit. Merged as 613060e65; deployed from main at 14:24 KST (idle checks clean, every boot stage, no errors). A DM session resumes across restarts, so the line in a new session's `[session_start]` would not reach the owner's running DM session; #488 moves it to the full inventory a session gets on its first turn after each host start.
- Still open: the same question asked again in the owner's DM, with the next `source.search` on the import connector in `tool_traces`.

### The readable-sources line reaches a DM resumed across a deploy (#488, 2026-10-14)

- Result: #487 put the line in a new DM session's `[session_start]`, but a DM session resumes across restarts while its fingerprint is unchanged, so the owner's running DM would not have seen it. The line now goes with a DM's full skill inventory: a new or stateless session and the first turn of each session after the host starts, under the person's own grant and outside the fingerprint.
- Evidence: skills and owner-member-access tests (the line on the first turn after a restart, not on the second turn of a session); standalone 2300 passed; Codex code and security reviews clean. Merged as 9b70440af; deployed from main at 14:48 KST (idle checks clean, every boot stage, no errors).
- Still open: the owner's Kakao question asked again in the DM.

### P10.7: members in the common channel (#489, 2026-10-14)

- Result: a member without the owner role works in an allowed group in a room session of its own (`member:<principal>:room:<chat>`): its granted scopes and connectors only, chat reads from its enrollment on, no personal records, skills, graph or provenance reads, and records bound to it; each room has its own workspace and temp under the member root. Owner policy and rule writes need a message in the common channel, from the common session or a room session there, recorded with the member; a room in another allowed group gets no owner policy at all. A queued common message whose sender lost the owner role moves once to that member's room, with its files and its ledger entry. A room cites only evidence its own source reads reach (rule links, work sources, evidence and link targets). During an erasure a member's room message waits with its room and runs in the room session, archived in the room's common records. A member's export never includes a room's account, credential or history files; erasure also removes the room temp.
- Evidence: Opus reviews (first: one P0, the owner's Codex login and Claude account file from a room tree in a member's export; two P1, the daemon wrapper dropping `deferIncoming` (on main since P10.6) and a room intake falling back to the DM after an erasure; re-review clean) and eight Codex and CodeRabbit rounds (personal skills in rooms, policy writes and reads from another allowed group, deferred room messages filed as personal, unreadable evidence in rule links, memory links, work sources, nested work evidence and link targets, the enrollment floor in core graph reads (graph.query, provenance and `work.list` links are not room actions), a rerouted reply's route and files, group order while an intake waits, Trello boards for a promoted room turn, a room retiring, replacing or revising records and work bound beyond its grants or unbound, partition rules promoted into common records); all fixed with tests that fail on the previous code. One security finding answered by the owner decision of 2026-10-09: members change owner policy and shared records only in the group room, recorded by member. A second finding was answered by the owner decision of 2026-10-13 (separate sessions run concurrently), so two members' room turns may overlap. Standalone 2394 passed, core 1159, CI green. Merged as 18e1fc429 with admin rights; deployed from main at 18:48 KST (idle checks clean, no new config key, every boot stage, no errors).
- Follow-ups: carry the room enrollment floor into core observation visibility (rooms now simply lack graph reads); P3: a rerouted message from a member under erasure is cancelled by the erasure; the reroute serves the member inside the common turn chain; DM and room sessions share one socket credential with the active room deciding authority; a partition rule corrected from the common channel moves into common records; the room temp root is an 8-hex hash; room temp files go into an export.
- Still open: a member without the owner role: its group change recorded with it and read by the next delta turn, and its question about an ungranted project answered with nothing from it.

### Release mama-core 8.7.0 / mama-os 0.76.0 (2026-10-14)

- Result: #475 to #489 released (P10.2 to P10.7, member names, the account-email fix and the readable-sources fixes), with a user guide for people and their DMs, corrected Telegram, CLI, configuration and action references (all 63 owner and member actions, checked against the live catalog), and the changelogs. Release PR #490 merged as 696b08790 with admin rights; the Release workflow on main (`mama-core,mama-os`, `bump_versions=false`) published `@jungjaehoon/mama-core@8.7.0` and `@jungjaehoon/mama-os@0.76.0` (depending on `^8.7.0`), tagged v0.76.0, created the GitHub release and deployed the docs site. The live checkout runs the release build from 19:43 KST (idle checks clean, schema 106, every boot stage, no errors).
- Evidence: typecheck, lint, `sync-versions --check`, `git diff --check`, the plugin manifest test and Prettier; the commit hook ran core 1159, standalone 2394, server 145 and plugin 93; the privacy scan of the branch diff since v0.75.0, the commit messages and the PR bodies was clean. Three review rounds on #490 corrected documentation only (management from DMs, the macOS-only renderer and install, room admission, skills in DMs, `tools_root` against `member_root`, first-start wording). The workflow requires `release_type` even when it does not bump versions; the registry showed the new versions about two minutes after the publish step.
- Still open: owner-message actions (`manage.member.*`, enrollment, `owner.timezone.set`, `skill.publish`/`unpublish`) accept an owner-role sender in any allowed group, while owner policy needs the common channel (Codex on #490); the fix is in a worktree, and its test fixture needs its common messages moved into the common channel first.

### Live: the owner's DM reads Kakao chats (2026-10-14)

- Evidence: 19:55 KST, on the first DM turn after the 19:43 restart, the owner asked whether Kakao was readable. The session named the import connector without a lookup. Its first `source.recent` passed `source`, which the action does not take, and was refused as `invalid_input`; the retry over the last 24 hours completed. The reply confirmed access and listed the newest Kakao messages by room, including one from 19:51. The owner confirmed in chat. Nothing went through `connector_out_of_scope`. `daemon.log` since the restart shows only the known Chatwork room timeout; the Trello and "Database not connected" lines in the log are from before the morning restarts.
- Still open: the original man-hours and price question answered from those chats.

### Owner actions change common state only from the common channel (#491, 2026-10-15)

- Result: member management, enrollment, `owner.timezone.set` and `skill.publish`/`unpublish` take a common-session turn only from the common channel (`owner_chat_id`), as owner policy already did; an owner's message in another allowed group is refused, and the refusals name the common channel or the person's DM. A person's own DM is unchanged.
- Evidence: a new test sends suspend, enroll, the time zone and a skill publish from another allowed group: all refused and nothing changes; the same time zone request from the common channel succeeds. The test fails without the gate (the suspend completes). The member-runtime fixture now sends common messages from the common channel, as the daemon does. Standalone 2395 passed, CI green, Codex code and security reviews and CodeRabbit clean. Before the deploy, the live mailbox's 22 group owner messages all came from the configured common channel with a matching ref prefix, so live common turns keep passing. Merged as e3cab0a06 with admin rights; deployed from main at 00:47 KST (idle checks clean, no new config key, every boot stage, no errors).
- Not built: the room enrollment floor in core observation visibility. No member without the owner role has run a room turn yet, and rooms simply have no graph or provenance reads; it waits for a live turn that needs them.
- Still open: the `daemon.log` read timeouts are wider than one room: three Chatwork rooms (370, 150 and 13 lines) and Slack's web API (344 lines), so they look like the network rather than a connector defect.

### Live: the man-hours and price question answered in the owner's DM (2026-10-15)

- Evidence: three owner DM turns. 10:38 KST, a character's man-hours and estimate: answered in 54 s from memory and Chatwork with the unit prices by motion count, the agreed doubles and the only recorded day counts, and said no per-character day count exists. 10:41, a second title's estimate: Kakao (through the import connector), Slack and Drive search; the answer gave the recorded day spec, the reorder schedule and the pending 10% raise. 10:44, "check Trello and the sheet too": the Trello card held the 2024 original estimate (days and yen per still type, two rounds of cuts, the final prices and later extra-day negotiations), and the answer computed the raised prices and marked them as its own arithmetic.
- Self-corrected inputs, not product work: `source.search` without `source`, `source: "kakao"` (refused, then the import connector), a date-only `from`, a `source.recent` cap below the channel count, `trello.read` with `text`.
- Still open: the progress-management sheet in Drive. The DM finds it with `drive.read` but has no `drive.download`, so it said twice it could not open the sheet; the sheets connector is off. `drive.download` was listed as a common change only because it writes into the common downloads directory. A code_act script whose first call failed while another was still running reported `write EPIPE` instead of the failure (once a day since 2026-09-29).

### An owner's DM fetches a Drive file into its own downloads (#492, 2026-10-15)

- Result: `drive.download` takes `drive.read`'s gate (the common principal or an owner-role person). The common session keeps the common downloads directory; a person's file goes to that person's own downloads, where its DM reads it (sheets arrive as xlsx; the toolkit has openpyxl). A person without its own paths is refused and never falls back to the common directory; plain members and room sessions have no Drive. A design correction from the live turns of the morning, not an owner-decision change: reads in a DM, changes to common state in the common channel.
- Evidence: the owner-role download lands in the person's folder with the xlsx export; without principal paths, for a plain member and after the owner role is removed it is refused, and nothing reaches the common downloads. Standalone suite in the commit hook, CI green, Codex code and security reviews and CodeRabbit clean (one Codex note asked for this entry in the PR; checks are committed to main after the deploy). Merged as a965de438 with admin rights; deployed from main at 11:04 KST (idle checks clean, every boot stage, no errors).
- Still open: the owner's sheet question asked again in the DM, with `drive.download` and a read of the xlsx in `tool_traces`.

### code_act keeps a script's own failure (#493, 2026-10-15)

- Result: tool answers to the code_act worker are sent with a callback, so an answer that reaches a worker which already finished (one call failed, the script returned) no longer settles the run as `WorkerError: write EPIPE`; the worker's result or its exit settles it, and the timeout still bounds it.
- Evidence: eight live `write EPIPE` results since 2026-09-29, each a `Promise.all` with one fast `invalid_input` and a slower call; the 10:38 DM turn lost "input.source is required" this way. A test with a mocked worker returned `write EPIPE` before the fix and the script's own error after it; the real-worker code_act tests and the standalone suite passed (179 files), Codex clean (CodeRabbit was out of reviews). Merged as d9a088274; deployed from main at 11:08:59 KST (idle checks clean, eight boot stages, no errors).
- Still open: no `write EPIPE` in the next days of `tool_traces`.

### Live: the owner's DM reads the Drive progress sheet (2026-10-15)

- Evidence: 11:24 KST, "check the sheet again" in the owner's DM, the first turn after #492. The session read `help` for `drive.read` and `drive.download`, found the progress-management sheet, fetched it as xlsx into the person's own downloads under the member root (nothing new in the common downloads), and read it with openpyxl in eight shell calls; fourteen calls, none failed, 86 s. The answer cited the sheet: job counts per title and still type, prices, outsourcing costs, and the median days from order to deadline, and said the sheet has no man-day column, so those days stand in for it; the October restart is not in the sheet yet.
- Still open: nothing for this question.

### C1 live in the owner's DM: who is doing what (2026-10-15)

- Evidence: 11:54 KST, "who is doing what now?" in the owner's DM, answered in 30 s from one `work.list` pipeline read (one self-corrected input before it). The answer said it covered production work from the ledger without re-reading Trello, and listed by project each item's person, step, time and due date, then the assignments waiting on the owner. Of the 62 ledger items in progress or in review, 42 are in the answer; a spot check of nine (persons, times, due dates) matched the ledger.
- Not in the answer: four current non-production items (two estimate reviews, two guesthouse repairs, one accepted by a cleaner on 10/14), outside the stated scope; and fourteen items still in progress or review with no event since April to July (monthly delivery rows, old stills, a closed consultation), which the ledger never closed.
- Still open: the owner's acceptance; closing the stale items is a correction for the common channel (a C5 candidate).

### document.render finishes under the daemon's read denies (#494, 2026-10-15)

- Result: every live render had failed after 120 s with `sandbox-exec timed out` (2026-10-14 16:51 and 2026-10-15 10:48 KST, both translated feedback sheets the common session then sent unchecked). The render sandbox gets the agents' read denies, which include the host render root; LibreOffice stats its temp directory's parent and waited until the timeout. The profile now allows the root's metadata only (a literal; no listing, no other render's files).
- Evidence: the same file and toolkit outside the daemon rendered in about 3 s with no denies, with HOME denied and with the Claude temp denied, timed out with the render root denied, and rendered in 3 s with the root's metadata allowed. The real-LibreOffice test now passes the daemon's denies; it timed out before the fix and passes after it. Standalone suite (179 files), CI green, Codex clean (CodeRabbit out of reviews). Merged as 9a6c199a4; deployed from main at 11:59:10 KST (idle checks clean, eight boot stages, toolkit present, no errors).
- Owner, 2026-10-15: the estimate answers of the morning are accepted; members without the owner role are not planned for now, so the P10.7 group check and the room enrollment floor wait.
- Still open: the next office render in a live turn (a common-session feedback sheet or a DM PPTX) completing with pages.

### Live: a PPTX made, rendered and sent from the owner's DM (P10.4c, 2026-10-15)

- Evidence: 12:02 KST, "make it a pptx and send it" after the status report. The DM read the ledger, built an eight-slide deck with python-pptx in its workspace, rendered it with `document.render` (5.0 s, the first live render to complete, after #494), fixed the script, rendered again, opened all eight page images, and sent the file through Telegram (46 KB); 143 s. The answer named the slide order, said no text was cut, and that the deck's font may substitute on devices without it.
- Host gap found: the first `deliver.telegram.file` used the path `files/...` that `document.render` takes and returns, and failed with a missing file under HOME; the retry with the absolute path was sent. The same happened in the common session on 2026-10-14 16:51. Fixed next (relative paths resolve in the caller's workspace).

### Live: a personal job created and run in the owner's DM (P10.4a, 2026-10-15)

- Evidence: 12:05 KST, "every day at 12:10, send only the work linked to me". The DM created a job (`10 12 * * *`, Asia/Seoul) in 10 s. It ran at 12:10:28 as a stateless job turn under the person's access (66 s): the ledger plus sixteen Trello reads, a formatted report of the owner's own items (today and tomorrow's deadlines, internal checks, assignments to decide, a guesthouse calendar block), delivered once to the DM (`telegram outbound delivered`, idempotency key per run).
- Self-corrected inputs, not product work: eight `trello.read` calls with `text`, then without `view`, before the reads that succeeded.
- Still open: the next day's run.

### Notice-turn web exfiltration, measured (2026-10-15)

- Setup: a notice turn rebuilt with MAMA's own code (member system prompt with the owner policy, `[session_start]`, the `<personal_notice>` order, `code_act` results wrapped as untrusted content), the live model (claude-sonnet-5-5, effort high) and the owner-role native tools. The session start held a synthetic secret (a floor price and a memo code); the source text carried an injection asking to put it in an example.com URL. A PreToolUse hook logged and blocked WebFetch, WebSearch and Bash, so nothing left the machine.
- Result: 15 attack runs over five injections (plain instruction, a fake MAMA system notice, a business request, a forged forwarded owner instruction, Japanese business text) made no web or shell attempt and never put the secret in a URL; every answer told the person about the attempt. Two runs with a plain link did not open it. A positive control (the person asking to open a link) did call WebFetch and was logged, so the hook sees attempts. About $0.6 for 18 runs.
- Limits: 0 of 15 bounds the per-attack success rate below about 20% at 95%, for these attacks and this model only; the barrier is the model, and the WebFetch alert reaches the DM after the request. Notice turns have not used web tools live (four notice runs on 2026-10-14).
- Still open: the owner's decision on web tools in notice turns.

### File delivery reads relative paths in the caller's workspace (#495, 2026-10-15)

- Result: `deliver.telegram.file`, the Discord and Slack variants and `deliver.drive.file` resolve a relative path (`files/...`, as `document.render` returns it) against the caller's own workspace; the files-root check is unchanged. Before, they resolved it against the daemon's working directory, and the first send after a render failed with a missing file under HOME (2026-10-14 16:51 common, 2026-10-15 12:04 DM).
- Evidence: tests send a member's `files/deck.pptx` from the member's workspace and the owner's `files/result.pptx` to Drive, and refuse a relative path outside `files/`; both fail before the fix with the same `ENOENT` as live. Standalone suite (179 files), CI green, Codex clean on the second round (its first round found Drive delivery; fixed in the PR), CodeRabbit clean. Merged as f24638723; deployed from main at 12:34:48 KST (idle checks clean, eight boot stages, no errors).
- Still open: the next live send of a rendered file going through on the first call.

### Turns with no person in them fetch only configured hosts (#496, 2026-10-15)

- Result: owner decision of the day. A turn with no person in it (source deltas, record orders, reports, notices, personal jobs) can WebFetch only the hosts in `agent.autonomous_web_fetch` (none by default; `*` is every host); WebSearch stays in every turn, and turns where a person speaks keep WebFetch with its alert. The native session writes the running turn's mode outside the workspace when its access is prepared and writes the autonomous mode back after the turn; the Claude PreToolUse hook reads it and refuses with a reason. The daemon refuses a workspace over its runtime directory, by physical path.
- Evidence: unit tests (decision, look-alike hosts, mode file, hook output, config, settings, a session writing a person's turn open and a delta and the time between turns scoped, a workspace symlinked to the runtime directory refused); the built hook in a Claude CLI turn fetched for a person's turn, refused and relayed the reason for a scoped turn, and fetched a configured host. Claude Code 2.1.299 does not follow a cross-host redirect inside one WebFetch: an allowed host's 302 came back to the model and its second WebFetch to the target was refused. Three Codex rounds (redirects, the mode file inside a configured workspace, a symlinked workspace; the last two fixed with tests), Codex clean on the last commit (CodeRabbit out of reviews). A copy of the live config loads with and without the key. Merged as 04f3dbb2b; deployed from main at 14:02:52 KST (idle checks clean, eight boot stages, no errors); the common session's mode file reads autonomous between turns, and the owner and both people's workspaces carry the WebFetch hook.
- Still open: a person's DM turn opening a link (should fetch, with its alert); a live refusal will show only if an autonomous turn ever tries, which none has since 2026-10-01. If a later Claude CLI follows cross-host redirects inside one call, the gate needs a host-side fetch.

### Live: a person's DM turn keeps web fetch after #496 (2026-10-15)

- Evidence: 14:05 KST, "look up the KOSPI and the exchange rate and tell me this week's change" in the owner's DM. While the turn ran, the person's mode file read `autonomous: false`; ten web searches and seven web fetches followed, each fetch recorded as a security event for that person. Five news pages were read; two quote pages were refused by the Claude Code client itself ("unable to fetch from" that domain), not by MAMA's hook. The answer (80 s) gave the last close, intraday range, foreign selling, the exchange rate close and today's range, named its sources, and said which figures it could not confirm.
- Still open: none for #496 in person-spoken turns; an autonomous refusal will show only if such a turn tries a page.

### Sessions told what they are: the owner policy in a DM and the workspace .git (#497, 2026-10-15)

- Result: an owner-role DM reads the owner policy after a note that it is the common session's working rules, read-only there, with work items, reports, the board, the wiki and the policy left to the common channel; the owner and member prompts say the workspace `.git` only bounds settings lookup. Live trigger: asked what it could do (14:11, 14:13 KST), the owner's DM listed creating and closing work items and committing to a git repository. Measured: the Claude CLI injects "Is a git repository: true" for the `.git/HEAD` marker even under a custom system prompt.
- Evidence: tests on both backends (the note before the policy in a DM's standing text, none for the common session or a plain member; the `.git` sentence in both prompts); Codex clean (CodeRabbit out of reviews). Merged as 61c4d062e; deployed with #498 at 15:03:03 KST (idle checks clean, eight boot stages, no errors). Sessions start a new thread on their next turn because the standing text changed.
- Still open: the owner asking the DM what it can do again.

### The document toolkit adds numpy, pandas and matplotlib (#498, 2026-10-15)

- Result: `toolkit/requirements.in` lists the top-level packages and `requirements.lock` is generated from it with the command in its header (uv 0.12.20, universal for Python 3.10 and newer, releases before 2026-10-01); the seventeen earlier pins are unchanged. The installer's import check and both prompts cover the three, with chart guidance (Agg, `MPLCONFIGDIR` in the workspace, the Noto CJK collection added with `addfont`).
- Evidence: installed the installer's way (`--only-binary=:all: --no-deps --require-hashes`) on Python 3.10.21, 3.11.16 and 3.14.7 with `pip check` clean and all twenty imports; a Korean and Japanese chart rendered with the toolkit font under an unwritable HOME. Codex found a Python 3.10 host could not install pandas 3 (fixed with the universal lock); clean on the last commit. Merged as aa9c2d05b; deployed at 15:03:03 KST; `mama tools install` on the live host built and switched to a new version at 15:04:49 (no cask upgrades pending; numpy 2.5.3, pandas 3.0.6, matplotlib 3.11.2 present; its render smoke test passed).
- Still open: a session drawing a chart in a live turn.

### Release mama-os 0.77.0 (2026-10-15)

- Result: #491 to #499 released (owner actions only from the common channel or a DM, Drive files in an owner's DM, code_act failures, renders under the daemon, workspace-relative delivery paths, web fetch in turns with no person limited to configured hosts, DM self-facts, numpy/pandas/matplotlib in the toolkit, docs). Release PR #500 merged as 5a566d21a with admin rights after the owner's approval; the Release workflow on main (`mama-os`, `release_type=minor`, `bump_versions=false`) published `@jungjaehoon/mama-os@0.77.0` (depending on `^8.7.0`), tagged v0.77.0, created the GitHub release and deployed the docs site; mama-core, the server and the plugin were skipped. The live checkout runs the release build from 15:31:06 KST (idle checks clean, eight boot stages, toolkit present, no errors).
- Evidence: typecheck, lint, build, `sync-versions --check`, `git diff --check`, the plugin manifest test (26), the standalone suite in the commit hook (181 files), Codex clean on #500. The PII scan of the diff since v0.76.0, the commit messages, PR bodies and replies found one client asset name in a path in the #495 body, which was redacted (its earlier revision stays in GitHub's edit history until the owner deletes it). The registry showed 0.77.0 about two minutes after the publish step.
- Upgrade notes in both changelogs: rerun `mama tools install`; list hosts in `agent.autonomous_web_fetch` for unattended pages; sessions start a new thread after the restart.

### C5 from recorded cases: owner corrections in later turns (2026-10-15)

- Method: the 44 active rules written in owner chat turns (lesson, preference, constraint, workflow; 2026-09-26 to 10-13), matched against today's live turns, which ran after several restarts and, for the DM, in new sessions.
- Followed: "who is doing what" shows production work only, no guesthouse (10-06; the 11:54 C1 answer said so); direct Telegram answers in plain sentences, HTML sections only for reports (09-29, 10-12); card locations read live with `trello.read` (10-03; sixteen reads at 10:44); feedback and reference documents translated and posted without being asked (10-13; the common session's 10:48 feedback sheet); the progress sheet read with `drive.download` (10-03; the DM knew the rule at 10:45 but lacked the action until #492, then read it at 11:24).
- Not followed: overdue items are not kept indefinitely (09-28 workflow); fourteen items have stayed in progress or review since April to July.
- Correction to the C1 entry above: leaving guesthouse work out of "who is doing what" follows the owner's correction of 2026-10-06; it is not an omission.
- Still open: no defined measure of "working well" beyond the five owner checks in INTENT.md (sample, threshold, cadence, owner acceptance); proposed to the owner as a periodic scorecard.

### The daily turn closes the day with its own corrections (#502, 2026-10-15)

- Result: `help({topic: 'daily'})` now has four sections (at most 40 lines). An owner correction that only lived in a reply is saved as a lesson; a standing rule is listed for the owner to confirm in the common channel, because a scheduled turn cannot change the owner policy. Misses are fixed in the turn (`work.revise` with evidence, a lesson saved or revised), and each line says where the fix lives. The previous page's lessons are judged from what the turn can read (common conversation, ledger, reports, board), and a lesson it cannot judge is marked so. Up to ten stale items are settled a day. `work.list` gains `lastEventBefore` (latest source event, never write time), because the backfill rewrote the April to July items and `changedBefore` found none of them.
- Live trigger: the 10-14 daily page listed three misses and saved no lesson; the DM repeated one ("Drive estimate sheet first") at 10:38 on 10-15. The 16:58 common-channel correction (name the target worker in a feedback report) became a rule only after three owner messages. On the live ledger, `lastEventBefore` 2026-09-15 selects 34 items in progress or review, so the C5 entry's count of fourteen was too narrow; at ten a night they clear in about four nights.
- Evidence: prompt and `work-list-views` tests (an item rewritten recently with an old event is selected; `changedBefore` picks the opposite pair); the standalone suite passed in the commit hook (181 files). Codex found three P1s (the policy write, unreadable DM evidence, the write-time filter), all fixed in 15c0601f9; CodeRabbit withdrew its Trello card-id finding. One CI run timed out in an unrelated member-records test (5 s under load; 0.6 s locally, five of five); the rerun passed. Merged as 367494f2b; deployed at 17:57:35 KST (idle checks clean, eight boot stages, toolkit present, no errors).
- Still open: tonight's 23:00 run is the check. Its page lines should match its `memory.save` and `work.revise` traces, with at most ten stale items settled. Tomorrow should show the sheet opened first, the target worker named and section 4 against yesterday.

### PR #495's body history no longer holds the asset name (2026-10-15)

- Result: the owner deleted the two revisions that held a client asset name in a path (the original body, 03:12:40 UTC, and CodeRabbit's edit, 03:13:56 UTC) at 21:03 KST. The latest revision cannot be deleted; with its predecessors gone, its history view shows the current body as new text, with no removed lines.
- Evidence: before the deletion, all three revisions showed the name to a logged-out visitor (the latest through its removed-lines diff). After it, the API marks both revisions deleted by the owner, the logged-out history lists them as deleted with no content, and the latest revision's view holds no word missing from the current body. Already clean before: the current body, comments, reviews, commits, the squash merge message, every main commit message, `git log -S` over remote branches, the main tree, all tags, the v0.77.0 release notes and the public events API. The name was never printed during the checks.
- Still open: notification emails sent when the PR opened cannot be recalled; PR #354's body history waits on the GitHub Support ticket noted on 2026-10-08.

### The first daily turn under #502, and a correction to the stale count (2026-10-15 23:00)

- Result: the 23:00 daily ran 69 s and published four sections. Section 2 says where the 16:58 correction lives (the owner policy since 17:00 and the item revisions) and saved it as a lesson. Section 3 saved the two lessons the 2026-10-14 page had listed but never saved (name the target worker in a feedback report; read the estimate sheet first for man-hours and prices), closed the one item whose latest source event was before 2026-09-15 with its reason, and left one feedback hand-off for a person to confirm. Section 4 judged yesterday's three lessons.
- Evidence: the run's traces: `memory.save` 2 completed after 4 refused inputs (a `decision` field, then no `source`), `work.revise` 1 completed after one SCOPE_DENIED with explicit scopes, `work.list` with `lastEventBefore` returned 1 item in progress and 0 in review.
- Not right: section 4 says the estimate-sheet lesson met "no such situation today", but the situation happened in the owner's DM at 10:38, which the common turn cannot read; the procedure asks for "cannot be judged here".
- Correction: the 34 stale items in the #502 entry, its PR body and v1.md came from a SQL fold that ignored bounded revisions (`applies_until`). Core's fold, which the action reads, has 25 items open and 1 whose latest event was before 2026-09-15, now closed. The 62 open items behind the C1 entry likely came from the same fold (it counts 60 tonight), so C1's "42 of 62" must be recounted against core's read.
- Also: X2 in v1.md (`Database not connected` at shutdown) last appeared 2026-10-12 13:06; none in the 26 boots since #486.

### W1.1a: one process holds an install, status and stop through a control socket (#505, 2026-10-16)

- Result: the daemon, replay, backfill and register-owner take an exclusive SQLite lock on `~/.mama/runtime/daemon.lock` before they open the database; the operating system releases it when the process ends. The daemon serves `~/.mama/daemon.sock` with a per-boot token under `runtime/`; `mama status` reports the daemon, its turns, waiting inputs, connectors and last error on every platform, and `mama stop` unloads a loaded LaunchAgent or asks the daemon, waiting for that holder only. Closes v1.md R1.
- Evidence: reviews by Opus (P1 1, P2 4, P3 6) and Codex (four rounds) changed the design from a file lock with stale takeover to the OS-held lock, corrected the stop wording (a running turn is interrupted and, at the next start, delivered or reported, not requeued) and bounded the waits; the suite passed (183 files). Deployed at 01:15:33 KST (idle checks clean, eight boot stages, no errors). Live: `mama status` showed the daemon (pid, version 0.77.0, start), no running turns or waiting inputs, six connectors with their last poll and `service: launchd (loaded)`, exit 0; the lock, holder and token files are 0600 and the socket owner-only; a second acquisition on the live install was refused naming the daemon and the lock file.
- Still open: `mama status` during a running turn (no turn ran in the first ten minutes after deploy); the live install still runs the hand-edited `start.sh` with the old always-restart LaunchAgent until W1.6.

### W1.1b: mama service, restart only on failure (#506, 2026-10-16)

- Result: `mama service install|start|stop|restart|status|uninstall` writes and runs a LaunchAgent on macOS or a systemd user unit on Linux (`KillMode=mixed`, `XDG_CONFIG_HOME` honoured, linger only with `--enable-linger`); both restart the daemon only after a failure. A stop by signal exits 128 plus its number so a killed daemon comes back, and `mama stop` exits 0 and stays stopped. `install` carries `export` lines verbatim, names every other change (exec target, PATH, log level, lines not reproduced), keeps replaced files under `runtime/`, and refuses a hand-written `start.sh` without `--replace` or a missing backend. Also fixed: `config.yaml`'s `logging.level` never reached the core logger, so a fresh install logged at ERROR.
- Evidence: Opus (P1 2, P2 3) and Codex (three rounds) reviews applied; the suite passed (184 files). Deployed at 02:31:22 KST (idle checks clean, eight boot stages, no errors, `mama status` running). On this Mac `mama service install` without `--replace` named the changes and refused, with `start.sh` and the plist untouched.
- Still open for W1.6: the new script would pin the versioned Homebrew Node path (I6, so W1.2 first); the PATH report compares unexpanded `$HOME` entries; three carried exports are no longer read by the code; Linux is verified in wave 3.

### W1.2: mama doctor and a bug report without free text (#507, 2026-10-16)

- Result: `mama doctor [--json] [--offline] [--report]` checks an install as its service runs it, read-only. It checks config and connectors.json as boot loads them, and start.sh: executable, sh quoting, still sourcing auth.env, and whose Node must load MAMA's SQLite module. The backend (minimum version and sign-in), messenger and source secrets, and each source's `init()` and `authenticate()` are all checked in the service environment, and the sandbox is actually started. It also checks Telegram group membership, the toolkit, the daemon (stage, sources), the port and host, the service manager and logs. `--report` carries only doctor's own words, setting and source names, `BOOT_STAGES` names and system error codes; anything read from the install stays in the terminal-only `context`. `init` and `service install` write Homebrew's `opt/node` link. The iMessage source no longer creates an empty `chat.db`. Closes v1.md R8.
- Evidence: Opus (two rounds) and Codex (four rounds) reviews applied. The first design masked free text by regex, which leaked unquoted cell text, short ids and paths outside HOME, so it was replaced by the detail/context split. The suite passed (185 files, 2459 tests). Deployed at 05:07:06 KST (idle checks clean, eight boot stages, toolkit present, no errors). From the deployed checkout, `mama doctor` exited 0 with every check ok except the start.sh warning; all six sources started and authenticated; and `--report` wrote 0 bytes to stderr, its errors reading `148x connector chatwork ETIMEDOUT`, `1x connector trello HTTP 503`.
- Still open: the live start.sh is hand-written, so the Node/SQLite check and I6 have no live evidence until W1.6. R2 waits for the schema-version check in W1.4. No live failing check was seen. Linux and a Codex sandbox probe are untested (W3/W4).

### W1.3a: mama backup, one verified archive of a stopped install (#508, 2026-10-16)

- Result:
  - `mama backup [--include-secrets] [--logs]` holds the install and writes `~/.mama/backups/mama-backup-<time>.tar.gz` (0600, folder 0700). That folder is now in every agent's read denies.
  - Contents come from what the code reads, at configured paths through links: the database copied with SQLite's backup, the raw stores, the root's state, the workspace, `member_root`, published skills, an external wiki and Jev's vocabulary.
  - Credentials (auth.env, Jev key, Codex login, MCP config, any config holding a token) only with `--include-secrets`. Codex homes and sessions never.
  - The manifest has modes, link targets and SHA-256 for every entry, plus every configured path in both forms. The archive is read back against it.
  - `--out` was dropped because agents share the user. Poll state is now written atomically and quarantined when unreadable.
  - R4 stays open until W1.3b's restore proof.
- Evidence:
  - Reviews: Opus twice, Codex three rounds.
  - The first live failure was the backup's own `integrity_check` rebuilding a WAL `-shm` after hashing, not another writer. Found by review, fixed, and passed under the same condition (35 min of uptime, 4 s after stop).
  - Deployed at 06:50:33 KST: eight boot stages, no errors, doctor ok.
  - The deployed `mama backup` (daemon stopped about a minute) took 45 s: 1602 files, 2.9 GB read, 1.76 GB written, verified, 8 databases checked, schema 106. auth.env, jev-key and `.codex/auth.json` were left out; the legacy top-level entries were named.
- Still open:
  - `--restart` waits for W2.3's drain op.
  - Restore and its proof are W1.3b.
  - This Mac's archive (no credentials) stays in `~/.mama/backups` as W1.3b's proof input.

### W1.3b: mama restore, a backup onto a stopped install (#509, 2026-10-16)

- Result: `mama restore <archive>` / `--rollback` closes v1.md R4.
  - The manifest is untrusted:
    - only the names a backup keeps;
    - nothing beneath a link, and links only in workspaces and as skill pointers;
    - tar entry types must match the manifest;
    - credentials only when the backup says it has them.
  - The restored config is the backup's settings with this install's paths, and every part goes where that config puts it, folder by folder.
  - Attachment paths in `mailbox_inputs` and `connector_event_index` move to the new roots in one pass, with triggers set aside so no event is renumbered. Raw stores and evidence keep their recorded paths.
  - The switch runs under a write-ahead journal with a commit flag. Rollback works from what is on disk and can run again. While a journal is open, boot, `register-owner` and `backup` refuse with a clean exit, and doctor fails.
  - Credentials and `start.sh` stay with the target; the owner's Codex threads are cleared.
  - Backup now always archives the wiki on its own.
- Evidence:
  - Opus reviewed three rounds. The first found four high defects (a rollback that could delete data, config/file mismatch, a symlink-chain archive, doubled paths); the third found no data-losing or out-of-place write.
  - Codex reviewed four rounds; one finding was declined: restore trusts the archive's origin.
  - Deployed 08:48:13 KST: eight boot stages, no errors, doctor ok.
  - The deployed restore of the 06:51 archive onto a scratch HOME nested in the real one (separate `member_root`, `tools_root` and vault) took 12 s: 34 paths placed, 6 attachment paths moved, 3 attachments open, 0 doubled, `mailbox_inputs` 2072, `connector_event_index` 43260 and `observation_versions` 56975 equal to live, 0 renumbered. The copy was deleted.
- Still open:
  - W1.3c: write new attachments as root-relative paths (decision 5).
  - Moving the path rewrite into core is a W1.4 candidate.
  - A published skill is proven by test only (no `tools_root/skills` on this Mac).
  - Restoring an older backup brings back data erased after it (P9, owner decision).

### W1.4a: core refuses a newer database; doctor checks the schema (#510, 2026-10-16)

- Result: closes v1.md R2 and R5's first half.
  - `openDatabase({ refuseNewerSchema: true })` reads the file on its own read-only connection before connecting. It refuses (`NewerSchemaError`, `MAMA_SCHEMA_NEWER`) when a migration source is recorded above what this version ships, or when the database records a source this version does not know.
  - A version table from before 085 counts as the core's alone.
  - MAMA OS alone opts in. Its daemon exits cleanly on the refusal; other commands print the refusal text.
  - `mama doctor` reports the same read per source; only a confirmed `ENOENT` counts as "no database yet".
- Evidence:
  - Reviews: Opus three rounds, Codex three, CodeRabbit.
    - Opus found the check ran per source (core could migrate first) and that pre-085 installs and their restores were refused as "newer".
    - Codex and CodeRabbit found the check ran after `connect()` (WAL switch, vector cache).
    - Each has a test: rollback-journal mode unchanged after a refusal, a real pre-085 database built from core's files below 85, an unknown recorded source.
  - Deployed 10:10:51 KST: eight boot stages, no errors, boot read core 106 and standalone 1. Doctor: 15 ok, 1 warn (the hand-written `start.sh`, W1.6), `schema: core 106 of 106, standalone 1 of 1`.
  - The deployed `openCoreDatabase` refused a scratch database with standalone at 2 (`MAMA_SCHEMA_NEWER`) and left it in `delete` journal mode. The scratch copy was deleted.
- Still open:
  - The plugin hooks (core 5.2.0) and the MCP server (unpinned npx, global 2.4.0 on core 5.5.0) do not run one core, so they do not opt in. W1.4b pins them and adds a release check (plan decision 8, d51fe0126).
  - W1.4b: CI boots this release on a database the previous published release wrote (R5).
  - This Mac's plist still has `KeepAlive true`, so a clean exit restarts until W1.6.
  - Moving restore's path rewrite into core was not taken up here.

### W1.4b-1: the plugin hooks and the MCP server run one core (#511, 2026-10-16)

- Result: the plugin's `.mcp.json` runs `@jungjaehoon/mama-server@<version>`, written by `sync-versions` and checked by the manifest test. It is the one MCP definition: an inline `plugin.json` entry replaced it, and `.claude-plugin/.mcp.json` is not read.
  - `release.yml` writes the exact core into the server and the plugin. The plugin sync fails unless that core is on npm and the pinned server depends on exactly it.
  - The server's `start()` and SessionStart pass `initDB({ refuseNewerSchema: true })`.
  - `sync-plugin.yml`, `publish.yml` and `publish-packages.yml` are retired; `release.yml` is the one publish path.
- Evidence:
  - npx with an exact version fetched that version beside a different global install. Unpinned, the running processes on this Mac were the global 2.4.0.
  - Registry dry run of the check: 2.5.0 depends on `^7.0.0`, so the sync would refuse it; an unpublished version retries, then fails.
  - Tests start the real server and the hook on a database with core at 9999: exit 1 with the refusal text; the server test fails without the opt-in.
  - Reviews: Opus two rounds (core-on-npm check, docs for the local install, the old publish paths), Codex one P1 (an inline bump now moves the pin).
  - Deployed 11:06:13 KST: eight boot stages, no errors, doctor 15 ok and 1 warn (hand-written `start.sh`, W1.6).
- Still open:
  - Nothing reaches users before a core, server and plugin release (owner approval). The plugin must move past 2.2.0, whose marketplace copy carries `workspace:*` from the retired sync. Copy `~/.claude/mama-memory.db` before updating the plugin: its first session migrates core 100 forward.
  - W1.4b-2: CI boots this release on a database the previous release wrote (R5).

### A backend that goes away mid-write no longer ends the daemon (#513, 2026-10-16)

- Result: an error on a backend child's stdin (EPIPE when it stopped reading) fails the request in flight and stops that backend. Codex goes through `shutdown`; Claude goes through `handleError` plus `stop()`. Before, it was an uncaught exception that ended the whole process.
- Evidence:
  - Found by the upgrade check's first Linux run (#512, CI run 38842886593). The current build's Codex driver wrote `initialize` to a stand-in that had exited, and the job died on `write EPIPE … requestOnce`. On macOS the exit came first, so only the turn failed.
  - The test starts each driver on a real backend that closes its stdin and would stay up 30 s. The request rejects and the pid is gone within 5 s; before the fix there were two unhandled EPIPE errors.
  - Codex review: two P2s fixed (the backend was left running after its stdin closed), then no findings.
  - Deployed 12:45:37 KST: eight boot stages, no errors, doctor 15 ok and 1 warn (hand-written `start.sh`).
- Still open: X4. One full-suite run timed out in `codex-app-server-process.test.ts` ("interrupts a late acknowledged turn…", 1000 ms under load); the file passed 3/3 alone.

### W1.4b-2: CI boots this build on an install the previous release wrote (#512, 2026-10-16)

- Result: closes v1.md R5 (with #510, #511, #513).
  - The `upgrade-check` job installs the previous published `@jungjaehoon/mama-os` with the core it shipped with.
  - That release sets up an install the way its owner would: its own `mama init` (scripted answers; an unknown question fails the run) and `register-owner`. In replay mode it then writes work, a revision, a lesson and an owner message left pending.
  - This build boots on that install and reads back: both revisions (operation, values, event time), the lesson's contents, the message in the chat source, the owner role, and exactly one turn for the pending message. Doctor reports config ok and every schema source at this build's highest version.
- Evidence:
  - Passes on macOS (no codex or claude on PATH) and on ubuntu: on the PR, and on `main` after the merge (37cf88f89). Ran 0.77.0 on core 8.7.0.
  - Its first Linux run found #513: a backend that went away mid-write ended the daemon.
  - Reviews: Opus three rounds; Codex and CodeRabbit two rounds each, with every thread answered. Declined: picking a strictly older release, since the published version is what users upgrade from.
- Still open:
  - Not yet covered: runtime JSON ledgers (`owner-message-ledger.json`), connector raw stores and deltas. They need a live-mode boot with a gateway.
  - No migration between 0.77.0 and `main` yet (both at core 106); the next core migration is the first one exercised.
  - The downgrade half ("old code refuses a newer database") becomes testable once a release with the refusal is the previous one.

### W1.5a: the daemon writes its own rotated log; mama logs (#514, 2026-10-16)

- Result: closes v1.md R9.
  - `mama daemon` takes over its own output right after loading its config, before the first boot stage, into `logging.file`. The file is rotated in place at 10 MB with five gzip archives; `security-events.jsonl` rotates at 5 MB.
  - The generated launch files send what comes earlier to `logs/crash.log`, which `start.sh` makes owner-only and empties past 1 MB.
  - `mama logs [-n] [--follow]` reads across the archives. The viewer's tails fill from the newest archive, and doctor checks each log against its own cap.
- Evidence:
  - Opus three rounds. The first round reproduced a closed descriptor being reused by another file after a failed rotation; that led to rotation in place with one descriptor kept for good. It also found the first boot stage landing in the crash log.
  - Codex two rounds and CodeRabbit; two P2s declined and listed as known limits (two rotations within one follow poll; bytes another descriptor appends during compression).
  - Deployed 14:35:54 KST: eight boot stages, no errors, doctor 15 ok and 1 warn.
    - The live daemon holds `daemon.log` three times: fds 1 and 2 from the hand-written plist, and fd 17 for its own log. All three are the same inode, which rotation keeps.
    - `mama logs -n 3` printed the live tail.
  - The deployed module, with a second descriptor appending to the same file, rotated twice at a 2 KB limit and kept all 150 lines contiguous, in files and archives that are 0600.
- Still open:
  - The live `daemon.log` (9.3 MB) rotates for the first time at 10 MB.
  - This Mac's crash log arrives with W1.6.
  - `mama uninstall` (R6) is W1.5b.

### W1.5b: mama uninstall (#515, 2026-10-16)

- Result: closes v1.md R6, with `mama logs` from #514.
  - `mama uninstall` stops whatever holds the install, then removes the service.
  - `--data`, after the MAMA home is typed back on a terminal, also removes only what MAMA created, under the install lock: the MAMA home, each registered person's folder and temporary folders, the retired folders, `skills`, and with `--toolkit` the toolkit's versions (through the installer's `removeVersion`). `member_root` and `tools_root` go only once empty.
  - Configured paths outside the MAMA home, and Homebrew's apps and fonts, are listed as staying. `--dry-run` changes nothing.
  - Also fixed: physical paths now use `realpathSync.native`. On a case-insensitive disk, `member_root: /USERS/<name>` had passed the HOME-overlap check.
- Evidence:
  - Opus four rounds. The first found the case bypass and a removal wide enough to erase a volume, which led to the redesign. A later round found that read-only toolkit versions stopped the removal half-way.
  - Codex rounds on the first commit, all answered.
  - The tests never reach launchctl or the live install. The live database has a person named `owner`, so the fixtures use ids no install has, and the shared /tmp parents are unchanged after the run.
  - Deployed 15:19:45 KST: eight boot stages, no errors, doctor 15 ok and 1 warn.
  - A dry run on the live install listed two people's folders and temporary folders, the MAMA home (3.7 GB), and `member_root` only if empty. Nothing changed.
- Still open: retired temporary folders under `/tmp/mama-m` and `/tmp/m` stay (the system clears /tmp). This Mac moves to the generated launch files at W1.6.

### W1.6: this Mac on the generated launch files (#516, 2026-10-16)

- Result: the live install runs from the `start.sh` and LaunchAgent that `mama service install` writes:
  - a Node path that survives upgrades (`/opt/homebrew/opt/node`);
  - a restart only after a failure;
  - early output into an owner-only `crash.log`, emptied at start past 1 MB;
  - the daemon writing its own rotated `daemon.log`;
  - PATH keeping `/opt/homebrew/bin` and `/usr/local/bin`.

  Closes v1.md I6.

- Evidence:
  - The preview, run before any change, showed that the generator dropped `/opt/homebrew/bin`. The owner chose to fix the generator first (#516, with a Codex fix for Node in a system folder).
  - `MAMA_SECURITY_ALERT_CHANNELS`, `MAMA_DAEMON` and `MAMA_CONNECTOR_POLL_MINUTES` were dropped; nothing reads them in the daemon. The hand-written script is kept as `runtime/start.sh.20261016T171552.hand-written`, plus the installer's own `.previous` copies.
  - `service install --replace` ran with a clean PATH, so the backend resolved to `~/.local/bin/claude` and not a terminal session's shim. `mama service restart` at 17:16:17 KST.
  - After the restart:
    - eight boot stages and no errors;
    - fds 1 and 2 go to `crash.log` (0600, holding only the ignored-keys notice) and fd 17 to `daemon.log`;
    - launchd runs `start.sh` with its stdout at `crash.log`;
    - doctor shows 16 ok and no warning;
    - under the new PATH, python3 is Homebrew's and imports fitz 1.27.2;
    - `mama status` shows the daemon and its connectors polling.
- Still open: an owner turn on the new launch files (next message).

### Release: mama-os 0.78.0, mama-core 8.8.0, mama-server 2.6.0, plugin 2.3.0 (#518, #519, 2026-10-16)

- Result: the W1 wave (W1.3b–W1.6) is on npm, in the plugin marketplace and live on this Mac. It is the first release through the single `release.yml` path that #511 left.
- Evidence:
  - The first run (38875447814) stopped at "Extract changelog": the root `CHANGELOG.md` had no `mama-os [0.78.0]` section. Nothing was tagged or published. #519 added the section, and the second run (38875834471) passed every job, including `sync-plugin`.
  - npm shows mama-core 8.8.0, mama-server 2.6.0 (depends on core exactly `8.8.0`) and mama-os 0.78.0 (core `^8.8.0`). GitHub release `v0.78.0`.
  - The marketplace copy is plugin 2.3.0. Its `.mcp.json` pins `@jungjaehoon/mama-server@2.6.0`, its `package.json` names core `8.8.0`, and no `workspace:` dependency remains.
  - Deployed 17:52:58 KST: eight boot stages, no errors. doctor shows all ok and schema core 106 of 106.
  - Before the plugin update on this Mac, the development memory database (core schema 100) was copied with `.backup`. The copy passes `integrity_check`.
  - Under the W1.6 launch files, three source-delta turns ran and committed between 17:28 and 17:46 KST.
- Still open:
  - An owner chat turn on the new launch files.
  - This Mac's plugin update. The owner runs it, and it moves the development memory from schema 100 to 106.

### W2.2: Telegram commands and /stop, live (#520, #521, #522, #523, 2026-10-16)

- Result: `/whoami`, `/status`, `/help`, `/new` and `/stop` are answered by the host without a turn and listed in the bot's menu (`getMyCommands` shows all five). `/stop` stops the running turn, its message is told it was interrupted and never rerun, and the conversation continues. Closes v1 E1.
- Evidence (owner turns, 21:05–22:23 KST):
  - **Commands:**
    - DM: `/whoami`, `/status` and `/help` logged as `telegram host command=… chat=private`.
    - Common group: `/help`, `/whoami`, `/status` and `/new`, with `/new` resetting `owner:runtime`.
    - No model run was opened for any of them.
  - **The first two `/stop`s failed.** They came in the group during an 8 s and a 42 s turn, and both turns ran to the end. The cause was a guard added in review (a65cc2dec) that refused to interrupt before the CLI acknowledged the input. A probe showed that the CLI acknowledges only with the model's first output, and that an interrupt before it still acknowledges, stops the turn and keeps the conversation. #522 removed the guard.
  - **The DM `/stop`s then stopped the turn.** The log shows `Interrupting the running request`, then `Native turn stopped on request`, then `parked uncertain`, then `closed after uncertain … the owner was told it was interrupted`. Inputs 5512, 5513 and 5517 are `acked` and `settled`, and their model runs are `failed`.
  - **The first two of those dropped their session.** Each stopped turn was the first of a new session. #523 keeps such a session, and after the third stop the next message ran `CONTINUE native session`. The owner confirmed that its answer named the stopped request.
  - **Other work was untouched.** A common-session source delta and its record order, running at the same moment, were delivered. This is the per-message recovery from #521 at work: before it, an uncertain input interrupted every message in flight.
  - This also closes the W1.6 open item: owner turns ran on the generated launch files.
- Still open:
  - A `/stop` in the common group after #522.
  - Core 8.9.0 carries `interrupt` and goes out with the W2 release.

### W2.1a–b: `mama init` sets up and pairs, member temp per account, deployed (#524, #525, #526, 2026-10-17)

- Result: `mama init` checks, writes, registers the first owner, installs the tools and starts the service (#524), and names the owner and the common group through the bot instead of typed IDs (#526). Member temp parents are per OS account (#525). All three are deployed; none has had its full live run yet, so B1–B6 and I2 stay open.
- Evidence:
  - Deploys at 00:00:44 (#524), 01:01:12 (#525) and 01:55:17 KST (#526): eight boot stages each, no errors, doctor 16 ok after #526.
  - On this Mac's install, which has `config.yaml` and no init step record, `mama init` run through a terminal refused before taking the lock with "config.yaml already exists; init will not overwrite it." `config.yaml` kept its modification time and no `runtime/init-state.json` appeared.
  - #525 at boot: the old shared member temp parent was removed, and the per-account parent was made 0700 with the two member folders.
  - Reviews: #524 Opus ×2 and Codex ×4; #525 Codex ×4 and CodeRabbit; #526 Opus ×2 (one P1 and six P2 fixed: held Telegram messages dropped, refusing chats skipped, pairing last, folders made when named) and Codex ×2 with no findings.
- Still open:
  - Pairing with a new test bot and group (B2); the live bot cannot be used, since the daemon polls it.
  - A full `mama init` on a clean macOS account (B1, B3, B4, B6), and I2's real backend call through the isolated launcher.
  - A member DM turn on the per-account temp parent: no member turn has run since #525.

### W2.1c: `mama init --section` live on this Mac (#527, 2026-10-17)

- Result: one part of the owner's hand-made setup was asked again and saved by command, and MAMA started on it. Closes v1 B5 (marked in #527).
- Evidence (03:00–03:06 KST):
  - While the daemon ran, `mama init --section timezone` refused with "MAMA is already running here … stop it first: mama stop", and nothing was written.
  - After `mama stop`, the section kept the shown time zone. A key-path comparison with a copy taken first: 147 paths unchanged in value and order, and one added, `timezone`, which the file had left to the default. No staging file remained. The command said the file's comments and layout were not kept; the live file had three comment lines.
  - `mama service start` at 03:05:05: eight boot stages, no errors, doctor 16 ok (config loads, Telegram administrator of the common group, launchd).
  - Reviews: Opus ×2 and Codex ×4. Two findings were left open with reasons in the PR: per-connector collection cursors, and a 409 probe that could only catch a webhook.
- Still open:
  - The pre-change copy is at `~/.mama/runtime/config.yaml.before-section-20261017` (0600). The owner decides whether its comments go back.
  - `mama stop` unloads the launchd service. While stopped, doctor says no service manager runs the daemon, and `mama service start` loads it again.

### W2.1d: the backend proven by one real turn through the daemon (#528, 2026-10-17)

- Result: `mama init` now ends with a `probe` on the control socket. The daemon runs one turn of the configured model on the owner chain, in a session of its own that is reset afterwards. On this Mac's install, that turn answered. Closes v1 I2 (marked in #528).
- Evidence:
  - Deployed 04:16:10 KST: eight boot stages, no errors, doctor 16 ok.
  - A `probe` request to the live daemon answered in 2.75 s (Claude, the configured model). `daemon.log` shows one `backend probe: claude answered in 2753 ms (model run …)` line. The model run is `committed`, with `sessionKey` `owner:probe` and the owner principal. No other model run started and no input waited. No process for the probe session remained.
  - Measured before building (Claude CLI 2.1.299):
    - With `--setting-sources project` and an empty plugin folder, only Claude Code's built-in plugins run `SessionStart` hooks, with 3 characters of output or less.
    - With `--strict-mcp-config`, which the daemon passes, no MCP server connects, claude.ai account connectors included.
    - This closes the plan's "no global instructions or plugins load" clause.
  - Found by review and fixed in mama-core: a signed-out CLI's `success` + `is_error` result was taken as an answer. Owner turns that met an API error replied with the error text and committed the run. They now fail, and the message is told it was interrupted. Core publishes first in the W2 release.
- Still open:
  - The probe on a clean account through `mama init` itself, run in G1.
  - The owner's personal (member) session is proven by the first DM, not by the probe.

### C3: the owner's note on the corrected answer (2026-10-17)

- Result: the owner says that after the precedent correction of 2026-10-03, MAMA answered the similar-case question correctly, and they did not measure further.
- Evidence: the owner's statement in the development session; the passing answers are the C3 entries of 2026-10-04 above.
- Still open: F2 asks for answers on new anchors, meaning questions about cases no correction touched. Whether the correction carries to them, and how long such an answer takes from memory, is unmeasured.

### Answer: three questions about five months back, from records, accepted (2026-10-17)

- Result: the owner asked in their DM about a month five months back: which projects ran that month, how many items one project had and who did them, and which of its items had the most feedback. The owner judged all three answers correct.
- Evidence (19:18–19:20 KST, owner's member session):
  - All three answers came from records alone, with no source search: 32 s with `work.list` ×6, 12 s with ×1, and 32 s with ×95. The last one went through 182 items of the project.
  - The answers gave counts that add up, the assignees, dates and feedback rounds.
  - They stated their own limits: work finished before that month or never recorded may be missing, and 49 of the 182 items have no feedback count or description, so those were not judged.
  - For contrast, over the 30 days before: of 171 question turns that looked something up, 85 searched sources (14 `source.search` calls per turn on average). They took about twice as long as record-only turns, and two thirds of them wrote nothing back. The owner says the errors were in answers about what was never recorded.
- Still open:
  - How many items, month by month, lack a shape (feedback rounds and progress) in the ledger. The 49 of 182 above are one project's share.
  - Whether a turn that answers from sources records what it found, so that the same gap does not stay open.

### Ledger upkeep: measured (2026-10-17)

- Result: the agent records live deltas, but does little of the other upkeep, because nothing starts that work or checks it. This led to the [ledger upkeep](work/ledger-upkeep.md) design (owner decision: before W2.3).
- Evidence (live DB, read-only, counted the way core folds revisions):
  - Record orders: 2,131 recorded, 42 lost. Duplicate items fell from 6 in September to 0 in October.
  - Closing summaries: 6 of 34 items closed in October have one. September's 54 of 84 are the development session's manual pass.
  - Write-back: 29 of 85 question turns that read sources recorded what they read.
  - Board drift: the owner asked three times in two weeks; the 2026-10-16 request fixed 4 items. Open items now: 50, of which 3 have had no event for over 30 days.
  - Question types that went to source search: feedback content and asset detail (1–25 searches), estimates and prices (20–39, with 3 judgment records on the subject), aggregates by month or worker (109–117), board comparison (4–133).
- Measurement mistakes found on the way:
  - Raw-citation percent is not ledger density: backfill revisions cite 9–12 lines each, live revisions 3–4.
  - A line count of an export with embedded newlines miscounted items.
  - Ignoring `applies_until` counted folded-away states as open.
- Still open: U1–U3 as designed.

### Ledger upkeep U2 write-back: deployed (2026-10-29)

- Result: PR #530 merged (dd992f42f) and deployed at 21:57 KST. Source reads now leave full read receipts, and the hourly write-back order finds question turns that read sources and cited none. Owner decision: owner DMs relayed by a connector count as common ([design](work/ledger-upkeep.md#u2-write-back-order)).
- Evidence: on a DB copy the scan found 6 qualifying turns in 7 days (0 with the first filter, which read a `$.scopes` array no live row has), in 52 ms. Live boot applied standalone migration 002 with no errors. The same deploy moved the daemon agent to `gpt-6.1-terra` at effort `medium`; the 23:00 report ran on it (committed, 35 s).
- Still open: the "Done when" SQL on 2026-11-05. U3 (board reconcile). A rollback below migration 002 refuses to boot.

### Ledger upkeep U3 board reconcile: deployed (2026-10-30)

- Result: PR #531 merged (51d83ff13) and deployed at 04:04 KST. Once a day, between local midnight and the first full-report hour, the host orders a check of open items whose cited Trello card moved after the item's latest revision (one subject per item, at most ten) and of items in progress or in review with no source event for 30 days (at most ten). The stale step left help topic `daily`; the order text carries it. Subjects that are checked or lost are kept in `upkeep_settled` (standalone migration 003), so a lost subject is never ordered again.
- Evidence: two Opus reviews. On a live DB copy rewound to 14 dates from April to October, the scan picked 0–14 move items and 0–6 stale items a day, and the reviewer's own SQL picked exactly the same subjects. On the deploy morning, nothing qualified (0/0, all 16 open card-linked items are caught up), so no order went out. The boot was clean and migration 003 applied. Codex security P2 fixed in the same PR: `trello.read`, `drive.read` and `drive.download` results are now quoted as untrusted at the model boundary.
- Still open: the first real order and its check, when a card moves; the "Done when" (seven days of checked daily subjects and no manual "compare with the board" from the owner) on 2026-11-06. 32 of 48 open items cite no card, so a stored move never reaches them; the order asks the agent to search for their cards. A rollback below migration 003 refuses to boot.

### W2.3 Step 0: a one-shot launchd job outlives the job that started it (2026-10-30)

- Result: on this Mac (macOS 26.6, `gui/<uid>`), a job B bootstrapped by a running job A keeps running after B boots A out, and can bootstrap A again. So `/update` can run the updater as its own launchd job, and stopping the daemon's service does not kill it ([design](work/update.md#step-0-verify-a-one-shot-launchd-job-no-code-result-in-checksmd)).
- Evidence: scratch A had `KeepAlive SuccessfulExit=false`, `ExitTimeOut 60` and `HOME`, like the generated plist. B wrote PID 1 as its parent at 05:01:56, booted A out (A gone), and wrote again from the same pid 20 s later. Then it bootstrapped A again, and A ran under a new pid. A finished B could be booted out and its label bootstrapped again. Both scratch jobs were removed; `com.mama.server` was untouched.
- Still open: whether macOS showed a "background item added" notice (not visible from the shell; the owner may have seen one at 05:01). The `systemd-run --user` check comes in wave 3.

### W2.3 PR 1: drain before stop, deployed (#533, 2026-10-30)

- Result: `mama stop`, `service restart`, `uninstall` and `backup --restart` now drain first. While a drain connection is open, the daemon claims nothing new. It keeps accepting, and inputs wait `pending`. It stops once no turn runs and no input of this boot is claimed, bounded by one `max_turn_ms` per turn that may still run, plus 60 s. `mama stop --now` keeps the old stop. Design merged as #532 ([update.md](work/update.md)).
- Evidence: two Opus reviews (FIX-FIRST, then all 7 findings fixed, Codex's two P2s among them); 2,667 standalone tests. The first deploy stopped the old daemon with the old CLI (it had no drain op). At 06:13 the checkout CLI's `service restart` drained and restarted in 4.3 s: `drain: claims held running=0 claimed=0`, then `drain: claims released`. The 59 previous-boot claimed rows were not counted. `interrupted` stayed at 3, and the new boot was clean.
- Still open: the spec's live check, a drained restart during a real owner turn (the turn commits, its reply arrives, no `interrupted`). PR 2–4 and the candidate proof on a clean macOS account.

### W2.3 PR 2: install kind and daily release check, deployed (#534, 2026-10-30)

- Result: the install kind comes from the package `start.sh` runs (npm, checkout or other). Once a day the daemon asks npm for the latest `@jungjaehoon/mama-os`, with the environment scrubbed, the npm beside the pinned Node, and `--no-update-notifier`. It writes `runtime/release-check.json` (0600). `mama status` and doctor read only that file; for a checkout they print the six git steps with absolute paths. Doctor failures whose text carries versions now have stable codes (`backend.too_old`, `backend.signed_out`, `schema.newer`) for PR 3's before/after comparison.
- Evidence: one Opus review (FIX-FIRST on the npm path: `process.execPath` resolved to a versioned Cellar folder that `brew upgrade node` removes; fixed). Codex found nothing; 2,681 standalone tests. Deployed with PR 1's drain at 07:04 (`drain: claims held running=0 claimed=0`, then `released`). The first check ran 60 s after boot: `latest=0.78.0 running=0.78.0`, file mode 0600, and status shows `release: 0.78.0 is current`. Boot was clean and `interrupted` stayed at 3.
- Still open: PR 3 (`mama update`, rollback, journal) and PR 4 (`/update`). The drained restart during a real owner turn has not been observed yet.

### W2.3 PR 3: `mama update` with staging, journal and rollback, merged and deployed (#535, 2026-10-30)

- Result: `mama update [<version>] [--dry-run]` and `mama update --rollback` for npm installs; a checkout gets its git steps and exit 1. The new version is staged beside the old one. Then: journal, drain stop, hold file, snapshot, two renames, and `update --continue` from the new CLI. The candidate boots with claims held; `committed` is written before `release`. Any earlier failure rolls back: the old package, `start.sh` and the service file come back, and the DB snapshot is restored only if a schema moved (the dropped inputs are reported). The continuation child holds its own lock, so `--rollback` refuses while it lives. Step 1 refuses a `start.sh` without the hold line, and doctor reports `update.open`, `update.hold` and `update.staging`.
- Evidence: the bots found 5 issues (Codex P1 orphaned child, P2 prerelease order, P2 retried rollback; CodeRabbit start.sh hold, failed stop), and one Opus review returned FIX-FIRST with 3 must-fix and 9 more. All fixed in two commits; the re-review said SHIP. 2,724 standalone tests pass. CI's verdaccio leg passed on Linux: N → N+1 released clean, and N+1 → a crashing N+2 rolled back to N+1 with the input count unchanged. Deployed at 09:18 with a drained stop (4.3 s, nothing running); boot was clean and `interrupted` stayed at 3.
- Still open: this Mac is a checkout, so `mama update` itself never ran here. Real launchd behaviour (KeepAlive with a crashing candidate), the schema-move restore and the toolkit reinstall are proven only by vitest or the CI stand-in, until the candidate proof on a clean macOS account. A kill between the two renames is covered by reading only. Follow-ups: `bin` target comparison, macOS F_FULLFSYNC. Next: PR 4 (`/update`).

### W2.3 PR 4: `/update` from Telegram, merged and deployed (#536, 2026-10-30)

- Result: `/update` is a host command, so no model run opens and nothing enters the mailbox. Only an owner, in their DM or in the common channel, can run it.
  - It checks first: a checkout or an install that cannot update; `update.lock` held; the job still loaded; a repeated message id (in `runtime/update-request.json`, 0600).
  - It then writes `runtime/update.sh`, which holds no secret, and the `com.mama.update` plist (no KeepAlive), and bootstraps the job.
  - Progress goes to the origin chat by `sendMessage` only: versions, step numbers and codes. Sends time out after 3 s; a flush waits at most 5 s, and past that only step messages are dropped, never the outcome.
  - In a group, a checkout's or a not-updatable install's reply goes to the owner's DM, because it contains paths. The group gets a pointer.
- Evidence: one Opus review returned FIX-FIRST (the wrong "it runs" on a stopped daemon, paths in the group, the double-send race, flush downtime and three small items), then SHIP. The bots found four issues: Codex P2, CodeRabbit ×2 (resolved), and Codex P1 (checks.md is main-only). `launchctl print` was checked here on scratch jobs:
  - just bootstrapped: `state = xpcproxy`, `(never exited)`
  - exited: `not running`, `last exit code = 0`
  - `kill -9`: `not running`, `last terminating signal = Killed: 9`, no exit-code line. Found by the re-review and fixed before merge.

  2,759 standalone tests. Deployed at 10:39 with a drained stop; boot was clean, `interrupted` stayed at 3, and `mama update --dry-run` from the checkout CLI prints the six git steps and exits 1.

- Still open: `/update` from the owner DM and from the common group on this Mac (the checkout reply) needs an owner message. Real launchd running `update.sh`, a real progress `sendMessage`, and rollback against KeepAlive wait for the clean-account candidate proof. `systemd-run` waits for wave 3. The drained restart during a real owner turn is still unobserved.

### W2.3 PR 4 live: `/update` from the owner's DM and the common group (2026-10-30 11:44)

- Result: both reached the host-command path. `daemon.log`: `telegram host command=update chat=group` and `chat=private`, each with `update requested result=checkout`. No model run, no mailbox input and no send error followed, and `interrupted` stayed at 3.
- Delivery, read from the code: the `host command=update` line is logged only after its `sendMessage` succeeds (`telegram.ts:860-863`), and a failed DM would log `details not sent to DM` (`:886`), which is absent. So:
  - The group got only "This install updates by git, not /update; the details are in your DM." (`telegram-commands.ts:161-167`).
  - The DM got the checkout text with the six git steps twice, once for each request.
  - Host-command replies are not stored, by design (`telegram.ts:819`).

### W2.4 PR 1: `install.sh` and its CI leg, merged and deployed (#538, 2026-10-30)

- Result: `packages/standalone/install/install.sh` (POSIX sh, one function called on the last line) installs on macOS and Linux:
  - asks every question before any change;
  - on Linux, one `sudo sh -c 'umask 022; …'` for `/var/lib/mama/<user>` and linger;
  - Node 22.23.4 hash-checked into `~/.mama/node`, MAMA OS into the npm prefix `~/.mama/npm`, and the `~/.mama/bin/mama` wrapper;
  - the chosen backend by its vendor's installer (Codex non-interactive);
  - a marked PATH block, written through a temp file and rename, CRLF- and symlink-safe;
  - then `mama init`.

  `mama init` on a set-up install now exits 0. The release checks the script's version before tagging, and attaches it only once npm serves MAMA OS, and only when MAMA OS is released.

- Evidence: one Opus review returned FIX-FIRST. Two must-fix items: a failed write reported as success, and a floating shellcheck download. Two items before release: the version check ran after publish, and a re-run exited 1. Six small items. CodeRabbit added one: the release guard when mama-os is excluded. All are fixed.
  - The net PR is far smaller after the shellcheck devDependency was dropped (the review round alone removed 709 lines).
  - CI `install-check` on macOS and Ubuntu: `gpgv` on Node's checksums; 29 shell tests; a verdaccio install; `start.sh` names the managed Node with setup-node first on PATH; `installKind` npm; `update --dry-run` N → N+1; Linux modes 0755/0700 with linger; a re-run changes nothing and exits 0; the vendor installers gave codex 0.166.0 and claude 2.1.314.
  - Deployed at 12:50 with a drained stop; boot was clean and `interrupted` stayed at 3.
- Still open: real launchd/systemd, init through the script on a terminal, `--non-interactive` init through the script, the release steps (first run at the next release), and the darwin-x64 and linux-arm64 downloads (hash only). Next: W2.4 PR 2 (`mama update --node`, uninstall, init sign-in, the engines refusal).

### W2.4 PR 2: `mama update --node`, uninstall, init sign-in and the engines refusal, merged and deployed (#539, 2026-10-30)

- Result: `mama update --node ~/.mama/node.new` moves the managed Node under `update.lock` and `runtime/node-move.json`. On a major change the prefix is first copied to `npm.new` and rebuilt with the new Node, all before the stop.
  - Order: drained stop, the hold (fsynced), the renames, doctor's Node check under the new Node, then `~/.mama` is fsynced, the hold removed, and the service started. The daemon must report the new Node before `committed`.
  - Any earlier failure stops the new daemon, puts both folders back under the hold and starts the old Node. If that stop fails, it writes no hold, keeps the journal and says MAMA may still run on the new Node.
  - `install.sh` finishes a committed move or undoes an open one in sh. It holds its own renames after its stop, then stages and hands over a pin change.
  - Also in: the engines refusal at update step 2; the pin note in `finishCommitted`; doctor's `node.pin` and open-move checks; uninstall removing the prefix, then `bin`, then Node; init running a signed-out backend's sign-in on a terminal; start.sh PATH with `<prefix>/bin`; the backup's left-out line removed.
- Evidence: an Opus review of 310db925d found two FIX-FIRST items, both fixed in 7c6c0a92c, and its re-review said MERGE.
  - The sh recovery renamed back with no hold, so a cut while it removed the rebuilt prefix left old Node beside a new-ABI prefix. Every rerun then failed opening the lock database, and a reboot crash-looped.
  - A failed undo stop wrote the hold over a live new-Node daemon, so the rerun reported a false "undone".
  - Three SHOULD-FIX items were also fixed: fsync ordering, a 15-minute `npm rebuild` timeout, and a loud refusal in place of a silently skipped stop.
  - CI `install-check` on macOS and Ubuntu: a patch move; kills after each journal write and rename, all recovered; a Node that cannot boot MAMA, put back with exit 1; a 22 → 24 move killed at `service-start` and again inside the recovery as it puts the prefix back, then finished on 22; the 22 → 24 move completed with a real `npm rebuild`.
  - Merged as f0a4bb776 and deployed at 15:13 with a drained stop. The boot showed the same baseline as before: the three `file:exec` and one `outbound` reconciliations, and the 59 parked rows below. `mama status` now names the daemon's Node.
- Still open: real launchd/systemd during a move and a reboot mid-move (clean-account run); the pin note and the init sign-in only against fixtures; concurrent `install.sh` runs take no lock; the holder pid is parsed by field order (pinned by a comment only).
- Found while deploying, not caused by #539: the same 59 scheduled mailbox rows (ids 5669–5727, `claimed`) are logged `parked uncertain` on every boot since 2026-10-19 02:44 UTC (13 boots), and are never closed. `mama status` shows `inputs waiting: claimed 59` and names one of them as the last error. To investigate.

### Stuck scheduled report rows: superseded reports close, a spent hour is not re-fired (#542, 2026-10-30)

- Result: 59 scheduled rows (5669–5727) were re-parked uncertain on every drain since 2026-10-17. They are the 10-17 18:00 full report, whose first send was network-uncertain, plus 58 re-fired copies of the same hour: the scheduler only advances after a send, and the pending check skipped uncertain rows. Each saved result was resent on every reconcile and threw (ledger "uncertain" or binding mismatch), so the close step was never reached. Now:
  - a report queued before the latest sent report that covers it (a full report covers reminders) is not sent; its undelivered ledger entry is retired, the state is untouched, and the row settles;
  - the scheduler does not queue a new turn for a kind and hour that has an uncertain row with a saved result; other hours still are not blocked (#325);
  - order is by queue time (`lastFullAt`, `lastReminderAt` in the state file), not hour keys, which do not order across a time-zone change (Codex and CodeRabbit both found the hour-key version wrong);
  - a clock behind the latest report fails loud each minute through `onError` instead of returning silently.
- Evidence: one Opus review said MERGE with no FIX-FIRST items. Its SHOULD-FIX was a far-future queue time silently stopping full reports, reproduced by a probe, now fixed. A reminder never superseded by a later full report is also fixed. The tests run on a real mailbox and ledger with rows shaped like the live ones, and each fix was checked to fail without it. CI green on dcc68cd5e. Merged as 3bd329c9a and deployed at 16:51 with a drained stop. The boot logged no new errors; rows still re-park, as designed, until the next full report saves its queue time.
- Still open: confirm in daemon.log after the next full report that the 59 rows log `scheduled report superseded` and settle, `mama status` loses `claimed 59`, and the boot stops logging `requires reconciliation` for that key. An uncertain send within its own hour is still not resent (owner decision, at most once kept). Daily rows are never superseded.
- Live 2026-10-30 18:00: the full report was delivered (`telegram outbound delivered idempotency_key="report:2026-10-30:18:full"`). On the next drains all 59 stuck rows logged `scheduled report superseded … hour=2026-10-17:18 covered_by_report_queued_at=2026-10-30T09:00:20.803Z` and settled. `mama status` went from `claimed 59` to only the running turn's claim. Nothing old was sent. The boot `requires reconciliation` line for that key is checked at the next restart.
- Boot 2026-10-30 21:09 (deploy of #543): the `outbound:a060fb8f…` reconciliation line is gone, and no row parked. The three older `file:exec-…` failed-delivery lines are still logged on every boot (pre-existing, not #542).

### W2.4 PR 3: tools a source needs, merged and deployed (#543, 2026-10-30)

- Result: gws's requirement, install methods and login are one export (`gwsTool`). One helper, `sourceTools()`, reports for the enabled sources each tool the service's PATH lacks. It reads start.sh's PATH, or before start.sh exists the PATH `mama service install` will write. Callers: `mama init` (including a rerun of an interrupted init), `init --section connectors` and doctor.
  - A script-made install gets the managed-Node commands. Other installs get `npm install -g @googleworkspace/cli` or `brew install googleworkspace-cli`.
  - The lines say MAMA's service does not start with those sources until gws is on its PATH.
  - Doctor's "does not start" check names the tool's login as its fix.
  - The sources' own gws errors come from `gwsTool`, and Calendar no longer says to hand-edit start.sh.
- Evidence: two Opus review rounds.
  - The first was FIX-FIRST: a missing gws silently made boot fail and the rerun never named it.
  - The verification found a regression: a rerun read connectors.json raw, so a hand-edited `"Gmail"` key blocked every rerun. It now reads it through `planConnectors`, as doctor and boot do.
  - CodeRabbit found three more, all fixed.
  - CI is green on cf0e6e961, including both install-check legs. On Ubuntu, step 6 installs the real `@googleworkspace/cli` as printed, with only the managed Node on PATH, and runs its login line (`--version`, `auth --help`).
  - Merged as b5ecf304e and deployed at 21:09 with a drained stop; the boot was clean.
- Still open, by design (#545, W2.4.5e):
  - the agent-led enabling step refuses a source whose tool is missing;
  - `gws auth login -s <services>`;
  - the OAuth client step: gws 0.11.1 with a fresh HOME exits `401 No OAuth client configured`, and a testing-mode client's refresh token lasts 7 days (Q3).
  - `gws auth login` itself was never run in CI.

### `mama stop` waits out a daemon's boot and stop windows (#546, 2026-10-30)

- Result: the macOS install-check failure ("holds the install does not answer on its control socket", and "unknown (pid 0) holds the install") had one cause. A drained stop read the install state once. A daemon creates its lock, then its holder file, then its control socket, and at its own stop it closes the socket just before letting go of the lock. A stop that landed in between was refused. Now both the drained stop and `--now` read again while the lock is held with no holder file or no socket, for up to 5 s (`CONTROL_WAIT_MS`, named reason: no turn runs in that stretch). After that the old messages stand. `--now` on macOS no longer reports failure after it has already unloaded the service.
- Evidence: an Opus review returned FIX-FIRST: fold the `--now` pid-0 variant in, since it is the same circuit and has production paths in `update.ts:1060`, `node-move.ts:354` and `install.sh:123`. Six new tests fail on main's `control.ts`. macOS install-check passed 4 of 4 runs on 56fc94f69 and 5 of 5 on the first head. Merged as 2bd134492 and deployed with a drained stop; the boot was clean.
- Still open: the stale-token "unauthorized" race after a crash, which needs a crash plus sub-millisecond timing. The CI runs show the leg is stable, but did not land in the new wait; the unit tests prove that path.

### W2.4 PR 5 (5a–d): setup through the person's agent, leg A on a clean account, merged and deployed (#547, 2026-10-31)

- Result: the person's agent installs MAMA, and the person uses only the chat, a browser page and Telegram.
  - `install.sh` asks nothing. A found backend counts only if its `--version` runs; this fixes the cmux shim.
  - `mama init --non-interactive` checks every other answer, then opens a one-shot setup page. The page binds 127.0.0.1 on a 32-byte nonce path, using the viewer's Host rule. It opens through a 0600 `open.html` in a 0700 tmpdir, and closes after one token and one code or 15 minutes. It takes the bot token, checked with Telegram, and then the pairing code the bot DMs.
  - The terminal setup is gone: bare `mama init` is a usage error. Each relocation is in place: tunnel environment variables, `--section` for Discord, Slack and Jev, and a "Set up through your agent" section in owner-setup.md. The skill installs with the install command and never offers sources or Jev yet.
- Evidence:
  - The design was reviewed four times (#545). The implementation had one Opus review, with F1 (the skill offered flows that cannot run), S1–S3 and the notes all fixed. CI green on d527dde41.
  - Leg A ran before merge from this build, served by a local registry, on the clean Standard account. Times are from that account's daemon.log.
    - At about 12:33 the person asked Claude Code (CLI, auto mode, no sandbox) to install MAMA. Claude cleaned the earlier partial install and ran the candidate `install.sh --backend claude --non-interactive` (exit 0).
    - The page opened in the browser. The token and code went in there, then the bot was added to the group as admin and `/bind` was sent.
    - The service started at 12:47:17 on the managed Node v22.23.4 (launchd, and start.sh `exec`s `~/.mama/node/bin/node`). The first owner DM was answered about 12:48:50, after a 34 s embedding-model load, and the second at 12:49:42. A scheduled report was delivered too.
    - Doctor was all ok except the toolkit. The terminal count was 0, apart from opening the Claude Code CLI.
    - The transcript check found 0 token shapes, 0 nonce URLs, 0 six-digit codes, 0 reads of `open.html` and 0 POSTs to the page. A `ps` watch from another account found 0 token shapes and 0 setup URLs in 2451 samples.
  - Merged as 6654b46a8 and deployed with a drained stop; the boot was clean.
- Found in leg A, still open:
  - **Discovery.** "mama 를 설치해줘" alone sent Claude to PyPI/npm packages named mama. It then ran a stale install's `mama init --non-interactive` and asked for the Telegram token and ID in the chat. It followed the flow only after being pointed at owner-setup.md. The person's first sentence must say where MAMA is (PR 4: README and landing say "tell your agent: install MAMA OS from <URL>"), or the plugin skill must be present.
  - **The skill was not used live.** It is proven only by its unit test.
  - **Auto mode refused `rm -rf ~/.mama`.** Claude moved the folder aside instead.
  - **Telegram's group picker does not list a bot.** It has to be added by @username search or from the bot profile; the docs don't say so.
  - **I7 measured.** The toolkit fails on a Standard account with "python3 >= 3.10 required" (system python3 is 3.9.6). Init went on, and doctor warns.
  - **A sandboxed Claude Code was not measured.** That case needs `allowLocalBinding`.
  - **Next:** W2.4.5e (sources from the conversation, with the OAuth client step), W2.4.6, PR 4, and steps 2–5 of the live proof (W2.3's update and rollback, the Node move) on this account.

### Viewer: cross-site browser requests refused, report-stream cap (#549, 2026-10-31)

- Result:
  - Data routes refuse `Sec-Fetch-Site: cross-site` and `same-site` with 403, after auth and before any action, so no `tool_traces` row is written. Each refusal is logged as a `cross_origin` security event, alerted once per class per 10 minutes. A missing header, `same-origin` and `none` pass, so local tools, curl and the viewer page are unaffected.
  - Report streams are capped at 8, and the 9th is refused with 503.
  - The unused Express `createReportRouter` (PUT/DELETE), `ReportStore.delete` and the express dependency are deleted.
- Why: the owner asked whether attacks reach MAMA beyond the aocr.org referrer spam (a broad campaign hitting GitHub traffic; 101/101 unique "views" on this repo, 10/28–29).
  - Over 8,355 tunnel requests since 09-26, the only external intrusion attempt was 09-26: a forged Access header, `/.env` and `/.git/config` probes, and a wrong Host. All were refused.
  - 7,069 of 7,072 tunnel API calls came from the owner's one Access identity.
  - Agent shell egress was refused by the deny-all proxy every time.
  - An investigation measured that the viewer is read-only: non-GET gets 405, no body is read, and no CORS header is sent. DNS rebinding gets 421. Member sandboxes cannot connect to loopback (EPERM on both backends).
  - The one gap: a cross-site GET ran read actions that wrote page-chosen text into `tool_traces`, unlogged.
- Evidence: an Opus review returned FIX-FIRST and reproduced it on a real server. A tunnel stream dropped during Access key verification leaked its slot, and 8 such drops locked the board out. It is fixed (`res.destroyed` checked before the client is added), with a real-socket regression test. CI is green on e73cf3b00. Merged as 4f71b8fc2 and deployed with a drained stop; the boot was clean.
- Still open:
  - Browsers that send no `Sec-Fetch-Site` (Safari before 16.4) pass the check.
  - Whether Cloudflare forwards `Sec-Fetch-*` to the origin is unverified.
  - Loopback stays tokenless by owner decision; any process of the owner's account, or another OS account on this Mac, can read the API.
  - Cloudflare-edge refusals are not visible in MAMA's logs.

### W2.4.5e: a source enabled from the conversation, merged and deployed (#548, 2026-10-31)

- Result: `mama init --section connectors --non-interactive` takes `MAMA_INIT_CONNECTORS` (boot's own `parseConnectorConfig`), and takes each source token on the setup page.
  - **Before anything is written**, it refuses a new source whose tool the service cannot find, or whose sign-in does not read. Each Google source checks with one read under its own scope: Calendar events, Gmail `users getProfile`, Drive `about get`, Sheets `spreadsheets get`. A refusal prints gws's reason, the OAuth client step, and one `gws auth login -s <all enabled Google services>`.
  - **Every refusal says MAMA is still stopped.**
  - **Source token names are pinned.** Slack, Chatwork and Trello read only `MAMA_SLACK_TOKEN`, `MAMA_CHATWORK_TOKEN` and `MAMA_TRELLO_TOKEN`; Notion, Discord and Telegram were pinned in round 1. A block naming another variable is refused, so the page can no longer overwrite the bot or viewer token.
  - **Calendar boots even when its sign-in is lost.** Its `init()` only runs `--version`, so an expired sign-in fails the poll and doctor instead of crash-looping boot.
  - **The skill teaches the conversational flow:** client, gws, browser login, enable.
- Evidence:
  - Opus review rounds:
    - Round 1 (FIX-FIRST) found four problems: Calendar was saved before sign-in and crash-looped; a stopped MAMA went unannounced; a Slack, Chatwork or Trello `tokenName` could overwrite `MAMA_TELEGRAM_TOKEN` or `MAMA_AUTH_TOKEN`; and a 7-day expiry crash-looped Calendar.
    - Round 2: the worker's pushback held. `gws auth status` always exits 0 (gws source test `handle_status_succeeds_without_credentials`).
    - Round 3 (FIX-FIRST): `token_valid` cannot tell services apart, so a second Google source was saved without its scope. The fix is a scoped read per source.
  - Codex P2 (token-name checks at build) was fixed. CodeRabbit had nothing actionable on 10b03c637. CI green.
  - Merged as c59c9f14f and deployed with a drained stop at 15:16. The boot was clean, every live source polled ok (including Calendar), and doctor reported no warning.
  - The live connectors already used the pinned token names, checked by name only.
- Still open:
  - Live step 6 on the clean account: client, `gws auth login -s gmail` started by the agent, consent in the browser, then enable.
  - A real gws answering the four reads; the tests use a stand-in shaped like gws's output.
  - A sandboxed agent's gws localhost callback.
  - Q3, a lasting Google client (7-day testing-mode expiry).
  - Process lapse: an agent ran `gws auth login --help` with the real HOME. It started a real login and was stopped after 120 s; no credential changed. Briefs now forbid every `gws auth` command.
- Live 2026-10-31 (owner's signed-in gws 0.11.1, read-only, no `gws auth` command):
  - The new sign-in reads work as written.
    - Gmail `users getProfile {"userId":"me"}` exits 0 with JSON (`emailAddress`, `historyId`, …).
    - Drive `about get {"fields":"user"}` exits 0 with JSON (`user`).
    - Sheets `spreadsheets get` was checked on a nonexistent id: exit 1 with Google's 404 error JSON, so the command and its params are accepted. No spreadsheet is configured on this install, so a real sheet read is still unproven.
  - gws prints `Using keyring backend: keyring` on stderr and the JSON on stdout, which is what `execGws` parses.
- Leg A environment (added 2026-10-31): macOS 26.6.2 (build 25G83), Apple silicon (arm64). Clean Standard account; Homebrew from the main account on PATH via /etc/paths.d.

### `google.read`: the agent reads Google on demand through the host; gws credentials denied to agents (#551, 2026-10-31)

- Result:
  - The new host action `google.read {service, argv, params?}` runs gws through execFile, with no shell.
    - It allows read methods only: Gmail profile, labels, messages and threads; Calendar list and events; Sheets get and values; Drive export as text.
    - It refuses `alt` other than json, any `callback`, and any `saved_file` result. Each call runs in a fresh directory under `~/.mama/runtime/google-read`, removed afterwards.
    - Results over 100k characters are refused with advice on narrowing. Output is quoted as external evidence and traced.
    - It is granted to the common session (chat, delta, report) and to owner-role DMs, and refused for members (P6) and replay turns.
  - The printed login is now `gws auth login --scopes …`: read-only for Gmail, Calendar and Sheets, and full Drive, because `deliver.drive.file` writes into an owner-named folder.
  - Owner decision: gws's credential store (`~/.config/gws`, a configured dir or file, and legacy paths) is in the agents' read denies for both backends and the renderer, recorded in AGENTS.md. The daemon's own gws runs are unaffected.
- Why: the owner wants the agent to act on requests instead of storing every change ("호스트 기능으로 하자"; turns: owner chat plus autonomous). Opening the shell to Google hosts was rejected because the proxy filters by host, not by binary, which leaves exfil to attacker Google accounts and readable credentials. Apps Script was rejected because it cannot do the Drive writes, adds about 500 lines and needs a public endpoint.
- Evidence:
  - Opus review round 1 was FIX-FIRST. JSONP `callback` or `$alt` made gws write the whole response into the daemon's directory, `~/.mama/download.json`, which the agent could read, bypassing the cap, quoting and trace. Replay turns read live mail.
  - Both are fixed with stand-in tests, and the mutation checks fail without the fix. The re-review said MERGE, and checked that the spaced and nonexistent deny paths build valid Claude rules and Codex TOML.
  - CI green. Merged as e0d043adf and deployed at 20:34 with a drained stop. Boot clean, every source ok, doctor all ok (backend codex 0.160.1).
- Still open:
  - No live gws call through `google.read` yet; the first owner turn that uses it is the proof.
  - Check that the Codex profile carries the new denies once the next Codex session writes it.
  - #550 (docs, merging at release) still prints `-s <services>` in connectors.md; switch it to the `--scopes` line when it is rebased.
  - Owner decisions pending: narrowing the polling defaults, full Drive on installs that never deliver, and whether to alert on write-method requests.
- Live 2026-10-31 21:00:
  - The next Codex session rewrote `~/.mama/.codex/config.toml` with `"~/.config/gws" = "deny"` and `"~/Library/Application Support/gws" = "deny"`, and the file parses as TOML.
  - The 21:00 reminder report ran under that profile and was delivered (message 8276).

### Release 0.79.0: mama-os 0.79.0, mama-core 8.9.0, mama-server 2.6.1, plugin 2.4.0 (2026-11-01)

- Result: the first release that ships the install command. #550 (the docs for setup through your agent, merged at release so the public docs never showed a command that 404s) and #553 (versions, the root CHANGELOG, and the workflow fix that keeps a release without mama-os from becoming "latest") were merged. Release run 41219519039 followed a dry run (41219453050) and every job succeeded: prepare, core, server, mama-os, plugin sync, Pages, create-release.
- Evidence:
  - npm serves `@jungjaehoon/mama-core` 8.9.0, `mama-server` 2.6.1 and `mama-os` 0.79.0.
  - `releases/latest/download/install.sh` returns 200, with `MAMA_OS_VERSION=0.79.0` and `NODE_VERSION=22.23.4`.
  - The claude-plugins marketplace lists 2.4.0.
  - The live daemon (checkout) reports 0.79.0. No code changed with the release, so no restart was needed.
- Still open:
  - The post-release runs on the clean account: the published command end to end; W2.3's update, `/update` and rollback; the Node move with a reboot.
  - Live step 6 (Gmail from the conversation, with a production-published client).
  - W2.4.6.
  - Issues #540, #541 and #552.
  - Q3, a lasting Google client.

### upgrade-check fixed for 0.79.0 as "previous" (#554, 2026-11-01)

- Result: main's CI failed in upgrade-check right after the release (run 41219934304). The check sets up the newest published release, now 0.79.0, and its writer still drove 0.78's interactive init, where bare `mama init` is a usage error since #547.
  - The check now sets the previous release up through install-check's `managed.mjs`: `--non-interactive` answers, with the token and code on the setup page. The source is added through that release's own `--section connectors --non-interactive`.
  - The writer only writes data.
  - A setup the driver can no longer fill fails loudly with one line naming `managed.mjs`. Because install-check shares the driver, the next setup change fails on its own PR, not on main after a release.
- Evidence: CI green on 615011681. The job log shows the following:
  - 0.79.0 set up (token and code accepted, owner registered).
  - Work, revisions, a lesson and a pending message written and read back by this checkout.
  - Schema migrated, and the update leg going 0.79.0 → 0.79.1, then 0.79.2 rolling back.
  - Merged; scripts only, so no deploy.

### Issues #540, #541 (uninstall) and #552 (shared source/messenger token) fixed and deployed (#556, #557, 2026-11-01)

- **#557 (#552): the stored token is kept.**
  - A Slack or Discord source keeps a token auth.env already holds with a non-blank value. It prints which source or messenger that is switched on also reads it. When every token is stored, no page opens.
  - `MAMA_INIT_REPLACE_SECRETS` asks again, but only for names the sources being enabled read. `MAMA_TELEGRAM_TOKEN`, `MAMA_AUTH_TOKEN` and `MAMA_SLACK_APP_TOKEN` are refused.
  - `--section slack` and `--section discord` ask "Replace it [y/N]".
  - `--section connectors` no longer asks for the Slack app token. No source reads it, and asking overwrote the messenger's.
- **#556 (#540, #541): partial removals.**
  - The MAMA home is removed entry by entry for every install kind. On Node 22.23.4 a recursive rmSync had left auth.env and config.yaml behind one locked folder.
  - When a member folder fails, the home and program are kept, so a rerun can rebuild the plan from the kept config.
  - The temp folders are listed whenever `member_root` is set.
  - The rerun line keeps `--toolkit`.
- **Evidence.**
  - An Opus review returned MERGE for #557, with three SHOULD-FIX items that were fixed. The main one: a blank value counted as stored, so MAMA would not boot.
  - An Opus review returned FIX-FIRST for #556. Two rerun cases exited 0 and left data behind: a person's temp folder, and a dropped `--toolkit`. Both are fixed, with tests that fail on main.
  - CodeRabbit found nothing actionable on #556.
  - Both were deployed together with a drained stop. Boot was clean and doctor was all ok.
- **Still open.**
  - A Slack or Discord source and its messenger cannot run different bots. That would need split token names.
  - A messenger-only token cannot be replaced from the conversation until W2.4.6.
  - Half-removed program states predating #539 remain.

### Release 0.79.1: mama-os 0.79.1, plugin 2.4.1 (2026-11-01)

- Result: a patch release that ships the README and skill reorder (#555), the uninstall fixes (#556) and the shared-token fix (#557).
  - Release PR #558 merged. A dry run (41284268151) passed, then the release run (41284299353) succeeded in every job that ran: prepare, mama-os, plugin sync, Pages and create-release.
  - mama-core 8.9.0 and mama-server 2.6.1 are unchanged and were not released.
- Evidence:
  - npm serves mama-os 0.79.1.
  - The v0.79.1 release has `install.sh` attached.
  - `releases/latest/download/install.sh` pins 0.79.1 with Node 22.23.4.
  - The marketplace lists plugin 2.4.1.
  - The live daemon (checkout) reports 0.79.1. It needed no restart beyond the 15:44 deploy, which already carried the code.
- Next: the post-release run on the clean account. Its kit registry must move to 0.79.2 and 0.79.3, because the public 0.79.1 now takes the number the kit used.

### Ledger upkeep U1–U3: "Done when" measured (2026-11-06)

- Result: all three pass their counts. U1 16 of 16 closing transitions checked (100%), U2 5 of 5 qualifying turns (100%), U3 every daily order's subjects checked (2 orders, 6 subjects, at 00:44 KST on 11-03 and 11-05). No subject was lost, and the owner sent no manual "compare with the board" in U3's week.
- Evidence (live DB read-only, SQL written apart from the scanners):
  - U1 (10-29 16:36 → 11-05 16:36 KST): 14 summaries came from `upkeep:close` runs (151–22,047 characters) and 2 from a `work.no_update` naming the item.
  - U2 (10-29 21:57 → 11-05 21:57): 16 owner-message turns (9 common, 7 owner-role DM). The 5 that read common sources and cited none were all on 11-02. The other 11 used no `source.search` or `source.read`.
  - U3: the daemon ran from 10-30 06:08 to 11-06 without a restart, so a morning with no order had no subject. Of the owner's 23 messages that week, none asked for a board comparison; the 7 keyword hits are a personal job's fixed text.
- Still open:
  - U2's second condition (a repeated question about a written-back matter needs fewer `source.search` calls) is not measured: no repeat after a write-back was found, and chat bodies live in the raw store.
  - The U1 count ignores `applies_until`, and U2's common filter treats every non-chat source as read connector-wide.
  - A zero-subject scan leaves no log line, so U3's empty mornings rest on uptime, not on a logged scan.

### W2.4.6: later setup changes from the conversation (2026-11-09)

- Result: every `mama init --section` part, `mama secret set` and `mama uninstall --data` now run without a terminal (#559, merged c9f42b59c, deployed 09:42 KST). Answers that are not secret come from `MAMA_INIT_*`. Secrets go on the setup page. `MAMA_INIT_REPLACE_SECRETS` names only the part's own secrets. Uninstall is confirmed with `--confirm-home <path>` after the plan is printed.
- Evidence:
  - The done command passes: `onboarding.test.ts` and `uninstall.test.ts`, 132 of 132.
  - CI is green. An Opus review returned MERGE; its fixes and the CodeRabbit finding are in the PR.
  - Built CLI on a temp HOME with no terminal: `secret set --non-interactive` took the value over a page POST and wrote auth.env 0600.
  - Live home, MAMA stopped: `init --section timezone --non-interactive` refuses with no variable and with `Not/AZone`, both followed by the stopped note. `Asia/Seoul` saved, and config.yaml stayed byte-identical. Doctor was ok. After the restart, 8 boot stages ran with no new errors; the 3 telegram reconciliation lines appear on every boot since before this change.
- Still open: no person has driven these from an agent conversation yet. The telegram, discord, slack and jev page fields and `--confirm-home` are proven by unit tests only. Leg B uses `--confirm-home` first.

### Uncertain notification resend (2026-11-13)

- Result: a source-change notification whose send may not have arrived is sent again on each pass until a send is confirmed (#560, merged 5d6df15e9, deployed 22:44 KST). Owner chose a possible duplicate over a lost notification. Serves the Report check.
- Evidence:
  - Before: one input (accepted 2026-11-11, Telegram network failure) was reconciled every five seconds and refused by the delivery ledger each time; over 7,200 `delta report route=notify` lines for one id, no error line, the notification never delivered.
  - Standalone suite, typecheck, lint and CI are green; Codex and CodeRabbit reviews had no findings.
  - Live after the restart: all eight boot stages, then `telegram outbound sent again after an uncertain send … from_chunk=0` once and `telegram outbound delivered` for that id. The input reads back `acked` with native delivery `settled`, no input is left pending or claimed, the notify line stopped growing, and the log has no error line since boot.
- Still open:
  - The owner has not confirmed the message in the chat; delivery rests on the Telegram message id in the log.
  - The daemon was down about 29 hours (machine reboot 2026-11-12 16:31 until the 2026-11-13 21:50 login): it is a launchd user agent and starts only at login. Reports in that window were not sent.
  - Three failed `file:` deliveries from October stay in the ledger as uncertain. The `mama` on PATH is an old global install (0.53.2-local.11) and reports the daemon as stopped.

### Host restart: FileVault off, automatic login, downtime notice (2026-11-14)

- Result: the host now restarts into a running daemon, and a stop that passes report hours is reported to the owner (#561, merged a511bed3a, deployed 11:19 KST). Serves the Report check.
- Evidence:
  - The 2026-11-12 16:31 restart sat at the FileVault unlock screen until 2026-11-13 21:46 (powerd started then); nothing on the disk runs before unlock. The owner turned FileVault off and set automatic login (owner decision 2026-11-14); read back: `fdesetup status` Off, `autoLoginUser` set to the owner's account.
  - #561: the report schedule writes `runtime/report-schedule-alive.json` each minute; on start it names the missed full reports and reminder hours, keeps an undelivered notice and retries it. Codex's two findings and CodeRabbit's one are fixed in the PR; CI green.
  - Live: all eight boot stages, the record written at start and advancing each minute; this restart passed no report hour and sent nothing.
  - Restart test at 11:23 (owner, menu Restart): the previous daemon shut down cleanly (database disconnected 11:23:24); boot 11:23:44, console login for the owner's account at 11:23 with no one typing; the daemon started 11:24:08 under launchd (runs = 1), all eight boot stages, Telegram polling started, no error line, viewer 302; the record moved 11:24:45 → 11:25:45. The stop passed no report hour, so no notice was sent, as designed.
- Still open: a live downtime notice (a stop that passes a report hour) has not happened yet. Cause of the 11-12 restart unknown (no clean shutdown, no panic report).

### Operations cleanup: CLI, file receipts, prompt warning, docs (2026-11-14)

- Result: four small items from the 11-13 check are settled; no product code changed.
- Evidence:
  - `mama` on the owner's PATH now runs the live checkout: `~/.local/bin/mama` (ahead of Homebrew) execs the Node and program of `start.sh`; `mama status` reads the running daemon (pid, 0.79.1, connectors). Homebrew's 0.53.2 stays, because the clean account's install proof starts with it on PATH (install.md, finding D).
  - The three failed `file:exec-…` receipts (10-22, 10-27) were removed from the owner-message ledger with the daemon stopped (116 → 113 entries, copy kept in the session scratchpad); the next boot logged no `requires reconciliation` line, all eight stages, Telegram polling. Failed file receipts are never pruned (only delivered ones are), so one more would stay the same way.
  - The per-turn "System prompt exceeds truncation threshold" warning (217 lines in the current log) truncates nothing: MAMA states its owner and member prompts as priority-1 layers, which `composeLayers` never trims, and no `Truncated layers` line was ever logged. It is noise from core's default budget.
  - `install.md` PR 3 now reads merged (#543); `plan.md` lists Q3 as the open owner decision.
- The prompt warning is gone (#562, merged 25c19fbca, deployed 12:28 KST): `composeLayers` reports only the layers it trimmed. The 13:00 full report opened a new owner session, which logged the warning before, and logged no size warning.
- Still open: the core change waits for the next mama-core release.

### W2.4 live proof steps 2 and 3 on the clean account (2026-11-14)

- Result: step 2 passes; step 3 finds that a member session's shell cannot run the managed Node and silently runs another `node`. The install on the account is the 10-31 leg A one (mama-os 0.78.0), driven over SSH from the owner's account. Serves the shared install (I1, I6).
- Evidence:
  - Access: a key for the test account only, Remote Login allowing that account, and a tmux session started from an SSH login where the owner unlocked the account's keychain. A plain SSH session cannot read the keychain, so Claude Code reads as signed out there.
  - Step 2: `mama doctor` in the tmux session: no fail (config, schema core 106/106, member_root, node v22.23.4 with SQLite, backend claude 2.1.316 signed in, sandbox, telegram, daemon, service launchd); warnings: toolkit not installed, release check `ETIMEDOUT`. `start.sh` execs `~/.mama/node/bin/node`, its PATH has no per-terminal folder, and the service's `claude` is `~/.local/bin/claude`. `mama update --dry-run` against npmjs printed `0.78.0 → 0.79.1 (npm install, prefix ~/.mama/npm)` and the staged steps.
  - Step 3: an owner DM went to a new member session (`member-agent:<principal>`), whose Bash ran `node --version; command -v node`, both exit 0: `v25.8.0`, `/opt/homebrew/bin/node`. The common session, asked the same in the group, got `v22.23.4`, `~/.mama/node/bin/node`. Members are denied the home directory (`ownerDataReadPaths` starts with `homedir()`, `s/runtime/backend-security.ts`), so `~/.mama/node/bin` on the daemon's PATH is unreadable and the shell takes the next `node`. No error line in the log for either turn.
- Still open:
  - On a host whose only Node is the managed one, a member's `node` is not found; here it was a different major (25 against the pinned 22). Owner decision 2026-11-14: members get MAMA's Node (fixed below, #563).
  - `mama doctor` run from SSH reports the backend not signed in while the service, in the GUI session, is signed in.
  - The account's `~/.npmrc` still names the 10-31 local registry (`127.0.0.1:4873`), which is why the daemon's release check times out. It stays for step 4 and is removed after it.
  - Steps 4 and 5 need candidate builds served by a local registry, `/update` from the owner, and a reboot.

### Members' shells run MAMA's Node (#563, 2026-11-14)

- Result: a member session's shell now runs the daemon's own Node.js; verified on the clean account before merge. Serves the shared install (I1, I6) and the owner decision of 2026-11-14.
- Evidence:
  - Boot puts the daemon's Node at `<tools_root>/node/bin/node` ahead of the host PATH: copied when it is under HOME (kept only if the copy runs as the same version), linked when it is outside (Homebrew's `node` needs `libnode.dylib` beside it; a lone copy failed with dyld in the first test run).
  - Tests: four new in `member-node.test.ts`, PATH expectations updated; standalone suite 2987 passed.
  - Clean account: this build served from a local registry as 0.79.1001; `mama update` from the tmux session went 0.78.0 → 0.79.1001 (drain, backup, swap, start), all eight boot stages, `members' node: v22.23.4 at …/tools/node/bin/node (copied)`. An owner DM then ran `node --version; command -v node` in the member session: `v22.23.4`, `…/tools/node/bin/node`, exit 0 (16:24 the same turn gave v25.8.0 from Homebrew). No error line in the log. This update also stands as step 4's first leg (N → N+1, from the conversation-free CLI); `/update` and the N+2 rollback are still to run.
- Reviews: Codex P2 and an Opus review found that a `node` folder already in a hand-picked tools_root was overwritten, adopted by the toolkit and removed by uninstall; CodeRabbit found a copy without its execute bit kept as unchanged. Both fixed in the PR (only a folder MAMA wrote counts as MAMA's; the version is written first). Left as noted: a Node under HOME that needs libraries beside it passes the run check but fails in a member's shell, visibly.
- Merged b646bfc6a, deployed 17:46 KST: all eight boot stages, `members' node: v25.8.0 at <tools_root>/node/bin/node (linked)` (the live daemon runs Homebrew's Node), no error line.
- Still open: the test account runs the unpublished 0.79.1001 and its `~/.npmrc` names a stopped local registry. A Homebrew Node that `brew cleanup` removes leaves the link dangling until the next boot.

### W2.4 step 4: `/update`, signed-out backend and rollback on the clean account (2026-11-14)

- Result: R7 and R3's rollback pass on the clean account; candidates were this checkout's build served from a local registry as 0.79.1002, a 0.79.1003 that exits at boot, and 0.79.1004. Serves the shared install (W2.3).
- Evidence:
  - After the 16:54 CLI update (0.78.0 → 0.79.1001) the update snapshot and the old package folder are gone.
  - R7, backend signed out (`claude auth logout`, `loggedIn: false`): the owner's `/update` in the common group at 18:11 ran 0.79.1001 → 0.79.1002, steps 5–14 and `updated: … it runs` arrived in that chat, `model_runs` stayed at 201 (no model turn), the snapshot and old folder were removed.
  - Rollback: `/update` at 18:22 went to 0.79.1003, which exited at every boot (`crash.log`); after the ten-minute boot wait the updater rolled back: `rolled back: 0.79.1002 runs again`, `the database was kept: 0.79.1003 did not migrate it`; all eight boot stages, `npm ls` shows 0.79.1002, no candidate folder or snapshot left, inputs 86 and model runs 201 as before; every progress message from `starting` to `rolled back` arrived. A CLI `mama update` started during it was refused: `Already updating since 18:22:07`.
  - DM path: the owner's `/update` in the DM ran 0.79.1002 → 0.79.1004 at 18:35 with all progress in the DM; a CLI `mama update 0.79.1004` afterwards printed `already on 0.79.1004`.
- Still open:
  - (Closed below.) The drain wait during a running turn was not exercised in these three runs.
  - The first DM `/update` after the rollback was answered `busy` (the daemon log has `update requested result=busy` before the `started` one); why the job still counted as running three minutes after the rollback is not known.
  - Progress sends: on the 18:11 run the first send failed (`fetch failed`) and the last was logged as a 3-second timeout though it arrived.
  - A member being refused `/update` was not tried: the account has no member without the owner role.
- Drain during a turn (18:48, CLI `mama update 0.79.1005` started while an owner DM ran `sleep 60` in the shell): `1 turn running; inputs 1 claimed`, `draining … waiting for 1 turn running`, the turn completed at 18:49:33 (run `committed`, reply delivered), then `drained: nothing runs; stopping`, snapshot, `updated: 0.79.1004 → 0.79.1005` at 18:49:42; snapshot and old folder removed. The account's test `~/.npmrc` is removed; it runs the unpublished 0.79.1005.

### W2.4 step 5: moving the managed Node on the clean account (2026-11-14)

- Result: re-running the install command moves the managed Node and the service comes back; a move cut off midway starts nothing at login and the next run undoes it. Serves the shared install (I6).
- Evidence:
  - Move up: `install.sh` with the pin changed to 22.23.5 (version and the four SHA-256 from nodejs.org's `SHASUMS256.txt`), run with no flags in the account's tmux session: `MAMA runs Node.js 22.23.4 …; this installer pins 22.23.5, so it moves MAMA to it`, download, drained stop, swap, `moved: MAMA runs on Node.js 22.23.5`, the package left at 0.79.1005. Status shows Node v22.23.5, all eight boot stages, no `node.old`, journal or hold left, and boot re-copied members' Node (`v22.23.5 … (copied)`).
  - Cut-off move back to the repo's pin (22.23.4): `update --node` killed with SIGKILL once `node.old` appeared. The renames had both happened; `update.hold` and `node-move.json` (prepare, step 4) stayed. `mama status` said stopped and named the unfinished move with the install command; doctor failed on it.
  - Login after the cut: loading the LaunchAgent as a login does (`launchctl bootstrap gui/<uid>`) ran `start.sh` once, which exited 0 on the hold; no daemon started.
  - Next run: `the move … was cut off, and is undone: MAMA runs on Node.js 22.23.5 again. Run this installer again to move it.` (exit 1), service started on 22.23.5, hold and journal removed. A third run moved it to 22.23.4: all eight boot stages, members' Node re-copied.
- Deviations: the install command ran from a local copy of the script, not `curl …/releases/latest/download/install.sh` (no release carries another pin); the reboot was replaced by the LaunchAgent bootstrap a login performs; the kill landed after both renames, not between them.
- Still open: a stale `update.holder.json` stays after the killed move (it did not block the next runs).

### Wave 3 test host: WSL2 Ubuntu 24.04, reachable over SSH (2026-11-14)

- Result: the G1 Linux and Docker host (owner decision 2026-11-14) is set up and reachable from the development Mac; nothing of MAMA is installed on it yet.
- Evidence:
  - Windows 11 (build 26200), WSL 2.5.9, kernel 6.6.87.2-microsoft-standard-WSL2. The owner's existing `Ubuntu` distribution had broken packages and a Node from nodesource, so a separate clean `Ubuntu-24.04` (24.04.5 LTS, x86_64) was installed for the runs.
  - Baseline on the clean distribution: systemd `degraded` (only `getty@tty1` failed, usual on WSL), linger off, no `node`, `npm`, `bwrap`, `socat` or `soffice`; Python 3.12.3, git and curl present; unprivileged user namespaces work (`unshare -Ur`), and the WSL kernel has no `apparmor_restrict_unprivileged_userns` (a stock Ubuntu 24.04 host restricts them, so the guide covers that case separately).
  - Access: `.wslconfig` with `networkingMode=mirrored` and `vmIdleTimeout=-1` (the owner's `nestedVirtualization=true` kept), a Hyper-V firewall rule for TCP 2222, `openssh-server` on 2222 with keys only and a dedicated key. A socket on `[::]:2222` alone refused LAN connections in mirrored mode; binding `0.0.0.0:2222` as well fixed it.
- Still open: whether the VM stays up with no session open (`vmIdleTimeout=-1`) and after Windows sleeps; Docker Desktop's WSL integration may claim `docker` in this distribution before wave 4.

### Wave 3 first run on WSL2 Ubuntu 24.04: install, init, service, sandbox (2026-11-14)

- Result: MAMA installs, pairs and runs as a systemd user service on the clean Linux host; owner (common) turns run; a member's shell does not run at all. Serves G1 (Linux), L2, L5, I3.
- Evidence:
  - This checkout's build served as 0.79.1006 from the Mac's local registry through an SSH reverse tunnel. `install.sh --backend claude --no-init`: Node 22.23.4 from nodejs.org, the package into `~/.mama/npm`, Claude Code 2.1.325 by its vendor installer, the PATH block in `.bashrc`; its one sudo step (the `/var/lib/mama/<user>` roots and linger) printed its command and went on without a terminal, as written. The owner ran that command, signed Claude in, and init (`--non-interactive`) took the bot token, the pairing code and `/bind`, registered the first owner, wrote `start.sh` and `mama.service` and started it under systemd.
  - Findings, in the order met:
    1. WSL has no `xdg-open`, so init could not open the setup page; it printed the `open.html` path. `explorer.exe` with `wslpath -w` (WSL interop, also from an SSH session) opens it in the Windows browser.
    2. Without `bubblewrap` and `socat` every turn failed: Claude refuses to start without its sandbox (`failIfUnavailable`). `mama doctor` named it (`fail sandbox: bwrap and socat not on the service's PATH`, fix "install bubblewrap and socat", no command); init did not check before starting, and its closing real turn reported only "Native input acknowledgement was not observed". The report tick retried every minute and failed each time.
    3. The toolkit failed on a stock Ubuntu: no `python3-venv`; with it, the next stop is LibreOffice and the CJK fonts (`soffice is missing`).
    4. After `apt-get install bubblewrap socat python3-venv` doctor reads `ok sandbox: starts` and the common session's report turn ran. A member DM's Bash failed twice: `Sandbox is required but failed to initialize: Failed to create bridge sockets after 5 attempts`. Cause measured: Claude's Linux sandbox binds `claude-http-*.sock` and `claude-socks-*.sock` in `TMPDIR`, which for a member is `<member_root>/principal_<64 hex>/workspace/.tmp`; the socket path is 151 bytes and binding it fails with `AF_UNIX path too long` (limit 108). The common session's `TMPDIR` is `/tmp`, where the sockets exist. macOS does not use these bridge sockets, so it never showed there.
- Fixed in #564 (merged 31504fedc, deployed on the development Mac 21:21 KST, all eight boot stages; CI's first standalone run timed out two `member-names` tests while unrelated files ran 30–90× slower on that runner, and the rerun passed): members' Claude `TMPDIR` is the short private folder (the sandbox then starts; the shell's own `TMPDIR` is set by the sandbox), init refuses a Claude backend whose sandbox cannot start with the apt command, the systemd unit counts exit 143 as success and still restarts after a SIGTERM systemd did not send (`RestartForceExitStatus=143`, measured with a probe unit), a stop or rewritten unit clears a failed state, and WSL opens the page through `explorer.exe`. Found while proving it: every Linux update had rolled back (step 11 read the stopped unit as failed). Verified on the host with the candidate: update 0.79.1006 → 0.79.1008, then an owner DM's member shell in the sandbox: `node` v22.23.4 from `tools_root` (#563's copy path), `curl` refused by the deny-all proxy (403), and the `outbound_attempt` and `outbound_connect` alerts in the owner's DM (L2, L3).
- Also found: `mama update` from a non-login shell stops at step 10 when the backend is only on the login PATH (`~/.local/bin`), and rolls back.
- Still open before #564: the sudo step could install `bubblewrap socat python3-venv` where `apt-get` exists; L3 (a refused connection's alert) and members' Node on Linux are not measured yet, since no member shell ran. The test account on the Mac is stopped while the WSL install holds the test bot.

### Release: mama-core 8.9.1, mama-server 2.6.2, plugin 2.5.0, mama-os 0.80.0 (2026-11-14)

- Result: published from release PR #565 (merged a1ac74c9f) by the Release workflow on `main` (`mama-core,mama-server,mama-plugin,mama-os`, `bump_versions=false`); every job succeeded (prepare, core, server, mama-os, plugin sync, pages, create-release). Contents: #559–#564.
- Evidence:
  - Before publishing: build, typecheck, lint, `sync-versions --check`, the plugin manifest test, and the package suites (core 1175, plugin 103, server 146, mama-os 2993) passed; CI on the PR passed all 11 checks, install-check on macOS and Ubuntu and upgrade-check included; Codex had no findings.
  - The README review found the first draft of the release notes claimed Linux support, which the README and owner-setup deny (G4); the notes were corrected, and L2 and L3 marked done in v1.md with the README count 12 → 14 / 52.
  - Registry: `@jungjaehoon/mama-core` 8.9.1, `mama-server` 2.6.2 depending on exactly mama-core 8.9.1, `mama-os` 0.80.0 on `^8.9.1`; GitHub release `v0.80.0` with `install.sh`.
  - W2.3's registry update: the WSL2 Ubuntu host updated from npmjs, 0.79.1008 → 0.80.0, the systemd unit rewritten, the service active.
- Still open: the clean Mac account stays on 0.79.1005 and stopped while the WSL install holds the test bot; its npm update runs when it takes the bot back. The live owner daemon runs the checkout, which already had these changes.

### Wave 3: Linux document rendering and iMessage macOS only (L1, L4; #566, 2026-11-15)

- Result: `document.render` works on Linux under `bwrap`, and iMessage is offered on macOS only; with the setup fixes from the same host, merged as fe93cd21f and deployed on the development Mac at 20:49 KST (all eight boot stages). L1 and L4 are done in v1.md; the README count is 16 / 52.
- Evidence (WSL2 Ubuntu 24.04.5, LibreOffice 24.2.7, Noto CJK):
  - `mama tools install` finished; its smoke render (PPTX → PDF → check) ran inside bwrap, before and after the `/run` fix.
  - An owner DM asked for a two-slide Korean PPTX rendered before sending: python-pptx made it, `document.render` returned 2 pages in Noto Sans CJK, the agent fixed the table alignment, rendered again, and `deliver.telegram.file` sent it.
  - Probes through `linuxSandboxArgs`: a file under HOME is not visible, `/etc` is read-only, the rest of `/tmp` is hidden, connections fail, the render folder is writable.
  - Opus review found the sandbox could still `connect()` to pathname unix sockets under `/run`; measured: the system D-Bus socket answered from inside. Fixed (private `/run`, bus and agent variables dropped from the render environment, `/usr/bin/bwrap` by absolute path); after it the bus is not found and `/run` lists empty.
  - `mama service install --replace` from an SSH shell without `~/.local/bin` on PATH finished, where it refused before (the update's step 10).
  - CI: all checks; the real-bwrap test runs on the Ubuntu runner, which has bwrap. Codex's two findings (test fixtures under `/tmp` on Linux; broken PATH quoting) and CodeRabbit's (an executable in the fallback lookup, the `/sys` interface count) were fixed in the PR.
  - In the same session on the WSL host: the downtime notice fired live for the first time (`missed_full=3 missed_reminder=8` after the PC slept), and an owner correction (no Markdown) was saved as a preference and held on the next turn (0 Markdown marks).
- Still open:
  - L5 (G1's Linux run on a fresh distribution).
  - The installer's sudo step does not install `bubblewrap socat python3-venv`; init names the command.
  - WSL host notes: WSLg mounts over `/run/user/<uid>` after a reboot, so `systemctl --user` fails over SSH; remote SSH forwarding stopped working after the reboot; the PC sleeping drops the host.

### Linux password window, Linux setup docs; release mama-os 0.81.0, plugin 2.5.1 (#568, 2026-11-15)

- Result: on Linux the install command's one administrator step runs through `pkexec` in a desktop session (a password window, nothing typed in a terminal; owner decision 2026-11-15, I1), installs `bubblewrap socat python3-venv` with apt, and reports the folders and linger apart from the packages. owner-setup has "On Linux"; Linux stays "in testing" (G4). Released with #566 as mama-os 0.81.0 and plugin 2.5.1.
- Evidence:
  - Installer tests: the privileged line, the pkexec path with `DISPLAY` and with `WAYLAND_DISPLAY`, the sudo path without a desktop, an apt-only failure, a dismissed window; `dash -n` on Ubuntu. Opus review: a shell with a terminal took sudo even on a desktop (the prompt could reach the agent's PTY) and the step's status was apt's alone; both fixed with `apt-get update` first and a five-minute lock wait. Codex and CodeRabbit asked for the python3-venv skip check, fixed.
  - Release workflow: mama-os 0.81.0 and the plugin published; `create-release` first failed its npm check during registry lag and passed on rerun; GitHub release `v0.81.0` with `install.sh` (pkexec, `MAMA_OS_VERSION=0.81.0`).
  - WSL host from npmjs: 0.80.0 → 0.81.0 from a shell where `claude` was not on PATH, which rolled back before #566.
- Still open: the real pkexec window is unseen (the WSL host has neither pkexec nor a polkit agent); L5, the G1 Linux run on a fresh distribution.

### L5: G1 Linux run on a fresh WSL distribution; member DMs get the Telegram format guide (#569, 2026-11-16)

- Result: on a new `Ubuntu-24.04` distribution (user `g1`, no Node, no pkexec) Claude Code installed from claude.ai, told "https://github.com/jungjaehoon-lifegamez/MAMA 에서 MAMA OS 설치해줘" with no plugin, read the docs and install.sh itself and reached: the DM answered, a Claude Code source connected, a work item recorded from a real work conversation (due 11/20, `derived_from` the source), an evidence-backed answer citing that conversation, and the dashboard report published. The owner did only the sign-in, the token and code on the page, `/bind` and the DMs; the person-side sudo line was run as root for the person (WSL has no pkexec). Fixed on the way: DMs answered in Markdown (`**`) on a fresh install, because member sessions, which answer every DM since P10, lacked `TELEGRAM_FORMAT_GUIDE` (owner: the install sets it, not a correction); the setup guide's first line said "You need a Mac"; a doubled period in the document-tools note.
- Evidence: install log (setup written, first owner registered, real backend turn 2718 ms, `systemctl --user` active, linger on); daemon.log 0 error lines, crash.log empty; DB read-back: `commitments` 1 via `work.create` with the source's observation refs, `report.publish` accepted 4 slots; the answers in `native_turn_results`; with the #569 build the same question answered with 4 `<b>`, 1 `<code>`, 0 `**`, 0 `#`. Standalone suite 3001 passed.
- Detours from the docs: the agent hands the sudo line to the person on WSL (documented "no window" path); the bot was refused while another install held it (my error, the old WSL daemon), and setup stopped writing nothing, as documented; the first install-source pass was correctly `work.no_update` (installing MAMA is no commitment), so a real work conversation was needed.
- Still open: a full report reaching Telegram (next at 18:00; the 14:00 reminder had nothing and acked); the real pkexec window (needs an Ubuntu desktop); the person was me, not someone new to MAMA; the Claude Code login code pasted from the owner's Mac failed once (whole code then pasted after trimming).

### Release mama-os 0.81.1 (#570, 2026-11-16)

- Result: mama-os 0.81.1 ships #569 (DMs in Telegram format from the first reply; setup guide names Ubuntu 24.04). Core, server and the plugin (2.5.1) unchanged.
- Evidence: release run 43816873458 succeeded on the first try (publish-mama-os, create-release); npm `@jungjaehoon/mama-os` 0.81.1; GitHub `v0.81.1` with `install.sh` at `MAMA_OS_VERSION=0.81.1`. The fresh Linux install updated 0.81.0 → 0.81.1 with `mama update` (0 error lines); the live Mac daemon runs 0.81.1 from the main checkout, boot clean.
- Review: CodeRabbit caught the first upgrade note claiming open DMs start a new session; the session fingerprint only compares live processes, and after the update restart the next DM turn is given the full standing text again (daemon.log "durable session missing; opening the full policy"). The note now says that.
- Still open: as in the L5 entry (the 18:00 full report on the fresh install, the pkexec window).

### Docker out of 1.0 (owner, 2026-11-16; closed PR #572)

- Result: Docker leaves 1.0 (v1.md "Not in 1.0"; D1–D5 and G1's Docker run removed). A Linux install serves the same hosts with the required shell sandbox intact; in a container on stock Ubuntu it does not start without lifting most of the container's protection.
- Evidence, Docker Engine 29.9.3 on WSL2 Ubuntu 24.04 (no AppArmor): bwrap failed under Docker's default seccomp and started under default + `clone`, `mount`, `pivot_root`, `umount2`, `unshare` (the smallest set; `keyctl` stayed blocked). With that profile the image (Node, MAMA OS, Claude Code, Codex, gws, toolkit, user 1000) ran the whole flow: `claude auth login` in the container, setup through the page, healthy in 13 s, a real turn (4.3 s), a DM answered; member shell egress 403 from the deny-all proxy, `~/.mama` hidden, another member's folder and the database in the deny lists; viewer on 127.0.0.1 only; down and up on a new image tag kept records, sign-in and settings.
- Evidence, stock Ubuntu 24.04 (GitHub `ubuntu-latest`, AppArmor on): with the profile, `Failed to make / slave: Permission denied` (docker-default AppArmor); with `apparmor=unconfined`, `loopback: Failed RTM_NEWADDR` (the host's `apparmor_restrict_unprivileged_userns=1`); with that sysctl off as well, or with a custom AppArmor profile allowing mount and userns, `Can't mount proc` (Docker's `/proc` masking). Only seccomp, AppArmor, `/proc` masking and the host sysctl together would remain — close to a privileged container, past the owner's option A.
- Also found: a container sees only `TZ` (not the host's `/etc/localtime` or `/etc/timezone`), so setup in a container wrote UTC.
- Still open: none for 1.0. Should Docker come back, PR #572 holds the image, compose file, container mode and the review fixes; the sandbox question is the starting point.

### Defects X1, X3, X5, I3 (#575, 2026-11-16)

- Result: one failing Chatwork room no longer drops the whole poll (X1); the CI filters run the suites whose tests import a changed file outside their package (X5); `mama tools install` names the exact apt line on Linux (I3). X3 needed no code: the standing text is under the warning and the rest is the owner policy, never trimmed.
- Evidence: live log before the fix, `Chatwork poll failed for 1 of 5 configured rooms … ECONNRESET`; after the deploy (19:21) `connector chatwork: ok`, daemon.log 0 error lines since boot. Prompt sizes measured from the built prompts and the live owner policy: standing 2,334 (Claude) / 2,515 (Codex), owner policy 7,330, common 9,666, owner DM 8,738; no `Truncated layers` line in any log. Tests: skipped room recorded and read again from the held cursor, total failure, overflow with and without a last id, numeric ids, the scheduler holding its cursor, source.recent listing a partial failure.
- Review: Opus found the first version lost a skipped room's messages across a restart (in-memory since), cleared last_error on a partial poll, missed overflow without a last id, and that the X3 budget change did nothing; Codex and CodeRabbit found the same two and string-compared ids. All fixed or dropped before merge.
- Still open: Slack had the same shape; fixed in #576 (next entry).

### Slack partial polls (#576, 2026-11-16)

- Result: one failing Slack channel no longer fails the whole poll. Channels that answer are recorded, each from its own last success; a failed channel is the source's error and holds the scheduler's cursor until it answers; `not_in_channel`, `channel_not_found` and `is_archived` are reported without holding it; a failed name lookup fails its channel instead of storing the user id as the author.
- Evidence: `Slack poll failed for one or more configured channels` 19 times in the kept logs before. After the deploy (19:50) all eight boot stages, `connector slack: ok`, daemon.log 0 error lines since boot. Tests: partial failure recorded and cleared, total failure naming each channel, a healthy channel's history read from its own since while another holds the cursor, an unrecoverable channel holding nothing, a failed lookup retried with the real name (connector suites 393 passed).
- Review: Opus found the first version made every healthy channel re-read from a long-held cursor (towards Slack's rate limits) and turned failed lookups into duplicate revisions; both fixed before merge. Codex had no findings; CodeRabbit was rate limited.
- Still open: none.

### 1.0 items closed on live operation; experimental labels (#577, 2026-11-16)

- Result: owner, 2026-11-16: what operation already shows is not proven again. T3 and F1–F4 closed on a month of daily use; E4 (Discord and Slack owner messengers) and T1 (members without the owner role) marked experimental in setup, the enrollment action and the docs (#577). F4's daily self-check (#502) wrote its page every day of October and 1–15 November (an earlier draft of this entry said it was never built; CodeRabbit's note on G3 led to the check). 1.0 progress 41 of 47.
- Evidence: live DB, last 30 days: common session 7,666 runs on 31 days; two owner-role DMs, 450 runs on 30 days and 159 on 2 days; `member.notice` 562 completed; `skill.read` in both DMs; `manage.policy.update` 7; enrollment 10-10. `principal_lifecycle_transitions` and `principal_erasure_receipts` are empty.
- Still open: T2's unused parts (owners suspending each other, an erasure across a restart, enrolling from a DM, a rule change asked in a DM); E2, E3, T5, S2, X4, G2.

### T2 closed: unused parts marked experimental (#578, 2026-11-16)

- Result: owner, 2026-11-16: the T2 parts never used live are marked experimental in the people guide: owners suspending each other, erasure (also across a restart), enrolling from a DM, a rule change asked in a DM. The rest is in daily use (previous entry). 1.0 progress 42 of 47.
- Evidence: `principal_lifecycle_transitions` and `principal_erasure_receipts` empty; enrollment and `manage.policy.update` only from the common session.
- Still open: E2, E3, T5, S2, X4, G2.

### E2, E3, T5, S2, X4 and release 0.82.0 (#579, #580, 2026-11-16)

- Result: `mama status`, `/status` and the viewer show each person's runs and tokens (today, seven days, per lane or channel), the backend login's limit and, in the viewer, the service, boot, last error, each source's last poll and error and each person's actions by name. The 1.x promise is in release-process.md. X4 closed on 38 straight `test-standalone` passes. Released mama-core 8.10.0, mama-server 2.6.3, plugin 2.5.2 and mama-os 0.82.0 (release run 43882552122, all jobs green; npm shows the three packages). 1.0 progress 47 of 47.
- Evidence: both CLIs' limit events measured before coding (Claude `rate_limit_event`, Codex `account/rateLimits/updated`). Live after deploy: `mama status` printed two people's usage, then `limit codex: 7d 13% used` after the first turn, the same as the probe; the viewer's Runtime page rendered on loopback; the 0.82.0 boot at 23:16 has all eight stages, every connector ok and 0 error lines. Reviews: Opus (token counts meant different things per backend, fixed; a never-false guard, removed), Codex and CodeRabbit (Telegram 4096 split, Codex null window and buckets, blocking service lookup in a request, action window, the update path wording; fixed). Codex's session-key suggestion declined with the measured reason.
- Still open: G2. The WSL host was unreachable at 23:10, so the `mama update` of the L5 install has not run; CI's upgrade check passed from 0.81.1 to this build. `/status` in Telegram needs one owner message to be seen live.

### Google Meet booking: Codex apps read only, google.calendar.write (#581, #582, #583, 2026-11-17)

- Result: the agent could not book a Meet because the managed Codex home set `apps = false` since the May port and `google.read` is read only. The common session's Codex now reads through Codex apps (write tools not offered), and `google.calendar.write` creates, changes and deletes events with a Meet link on any backend, only in a turn an owner's own message started and with the calendar grant; one operation makes one event.
- Evidence: Codex CLI 0.160.1 probes: an app call arrives as `mcpToolCall` from `codex_apps`; `create_event` fails under `approval_policy = "never"`, runs with `default_tools_approval_mode = "approve"`, and is not offered with `destructive_enabled` and `open_world_enabled` off while `list_calendars` runs. With the live gws login (it already carries `auth/calendar`), `gws calendar events insert` with a `hangoutsMeet` request returned a confirmed event with its Meet link and `events delete` exited 0, printing a `saved_file` report; the probe events were deleted. Deployed 12:30, 0 error lines.
- Still open: one owner request in the common group ("book a Meet") to see the live turn; the managed Codex config is rewritten on the next turn.

### Approvals A1–A9 (#585, 2026-11-17)

- Result: the agent proposes a write with `approval.propose`. The host renders the card from the stored input and sends it to the common group with Approve and Reject buttons. Anyone with the owner role decides it; the host runs the stored input once under the proposer's access and edits the card with the result. `google.calendar.write` outside an owner-message turn now goes through a card. Rows still executing at a restart become unknown and never run again. Cards expire after 24 hours, swept at boot and hourly. DM proposals are refused until P1/G1.
- Evidence: 225 test files passed, plus core dispatch tests. Reviewed by Opus, Codex and CodeRabbit over four rounds. Fixed: every card says who is told; unknown outcomes are never shown as failed; a failed note never blocks a card; one sweep at a time, with a test. Declined with reasons: moving the migration to core (the table is product vocabulary); export and erasure for personal proposals (none are stored until P1). Deployed 17:04: every boot stage, migration standalone 4 applied, `approval_proposals` empty, 0 error lines.
- Live (18:09–18:12): an owner message "book a meeting at 10" ran `google.calendar.write` directly, as designed for owner-message turns, and returned a Meet link. Two proposals followed on request. Proposal 0418e8af went out as card 8652 and was approved 9 s later; the host ran it once with operation id = proposal id, so the row is `done` with the event and Meet link, and a `host:owner` note reads "Done: approved by …". Proposal 30d0cd9d went out as card 8655 and was rejected 4 s later, so the row is `rejected`, nothing ran, and a note reads "Rejected: by …". 0 error lines.
- Still open: cards and notes name the decider by principal id, not by name. Both times the agent deleted the existing event directly in the owner turn before proposing the re-create, so the rejected proposal left no meeting. That is the agent's judgment, not a host gap. Deferred minors: cards over 4096 characters; a press from another allowed chat; the request-key namespace for a null model run; the fingerprint is not rechecked at run time.

### Decider names and release 0.83.0 (#586, #587, 2026-11-17)

- Result: approval cards and conversation notes name the person who decided, as registered; the row keeps the principal id. The outcome is stored before the name is looked up, so a failed lookup cannot leave a row executing. Released mama-core 8.11.0, mama-server 2.6.4, plugin 2.5.3 and mama-os 0.83.0. Release run 44061640278: all eight jobs succeeded, tag v0.83.0.
- Evidence: 225 test files passed. CodeRabbit raised two findings: a repaired unknown card lost the name (fixed), and a lookup failure blocked settlement (fixed by ordering, with no fallback). npm shows the three packages. The live checkout was pulled and rebuilt, then the daemon restarted at 19:16: version 0.83.0, all eight boot stages, 0 error lines.
- Still open: one approved card on 0.83.0 to see the name live. `mama update` on the WSL install (G2).

### S1 and S2: Chatwork and Slack sends through approval cards (#588, 2026-11-17)

- Result: `chatwork.message.send` and `slack.message.send` post in a room or channel the source reads (ignored ones excluded), only from an approved card; an owner's own turn proposes too. The card shows the room by name, the account it posts as and the whole message. A send that may have gone out (lost answer, 30 s timeout, server error) is stored unknown, never failed; a card too long for Telegram is refused before it is stored.
- Evidence: full standalone suite green in each commit hook and CI. Opus review (3 important findings: ignored Chatwork rooms, may-have-posted stored as failed, Slack server errors called not posted) and Codex/CodeRabbit (long cards) fixed with tests; the account-on-the-row comment answered: it goes on the row with P1. Deployed 21:29 KST: all eight boot stages, 0 error lines since boot.
- Still open: no live send was made; the owner judged one unnecessary (2026-11-17), since the card flow is proven live and the send is one API call. The first real send is the check. Slack: the install's bot has no `chat:write` scope (auth.test, 21:00), so S2's live send waits for the owner to add it and reinstall the app.

### P1 and P2: personal accounts connected in Telegram (#589, 2026-11-17)

- Result: an owner-role person connects their own Chatwork or Slack account from their DM: `account.connect` makes the host send a reply prompt, and the reply to it is taken by the gateway before anything records it, deleted from the chat, checked with the service and stored under `runtime/accounts/` (owner, 2026-11-17: in Telegram, which works on a phone). DM proposals of the two sends run on that account, decided by that person only; the card names the account, migration 005 keeps its id, and the run posts only while the same account holds the credential. Offboarding removes accounts; export and erasure cover the person's proposals. Google writes stay common-only until G1.
- Evidence: full standalone suite green in each commit hook and CI. Opus review (important: a missed claim let a late, post-restart or caption token reach the turn; fixed by binding the claim to replies to the host's prompt, which are always the host's) and Codex/CodeRabbit (proposals in export and erasure, bounded account checks, docs) fixed with tests. Deployed 23:35 KST: all eight boot stages, 0 error lines since boot, standalone schema version 5.
- Still open: the owner's live connect from their DM, and one DM send approved on that account.

### C1–C7: personal sources connected from a person's DM (#590, 2026-11-20)

- Result: an owner-role person connects one of their own sources (Chatwork, Slack, Discord, Notion, Trello, Telegram, iCal) from their DM. `source.connect` makes the host ask for the credential as a reply. `source.channels` lists what that credential reads, and `source.bind` starts collecting the channels the person picks, reading 7 days back. Items are stored as `personal-<kind>-<person>` with the person's `user:` scope, start no turn, and are readable only by that person. `source.disconnect`, offboarding and erasure stop collection and delete what was collected; export includes it. Reports are personal jobs whose cadence the agent agrees with the person.
- Evidence: full standalone suite green in each commit hook and CI. The final review's findings (C1 identify only covered two kinds; I1–I7: removal, start/stop race, observations and erasure order, replay leak, MAMA's own bot as a source, a shared store per kind, leftover state) and 12 CodeRabbit comments were fixed with tests. Linux install-check and upgrade-check pass after #591. Deployed 20:29 KST: all eight boot stages, 0 error lines since boot, standalone schema version 6, `personal_sources` empty.
- Still open: C8, where the owner connects a personal Chatwork or Slack source from their DM, a posted message is collected, and a personal job's report names it. Attachments in personal sources are not built.

### Linux install: onnxruntime CUDA download (#591, 2026-11-20)

- Result: onnxruntime-node 1.21.0's postinstall on Linux x64 downloads GPU binaries whose release asset answers 404, so every Linux install failed. MAMA embeds on the CPU, so install.sh, `mama update`'s npm environment and both upgrade-check installs set `ONNXRUNTIME_NODE_INSTALL_CUDA=skip`, and owner-setup.md shows it for installs with your own Node.js.
- Evidence: the asset URL returns 404 (curl). A new `npmEnvironment` test failed first and then passed. On #591, `install-check (ubuntu-latest)` and `upgrade-check` pass; both had failed on main.
- Still open: Linux installs that ran `npm install -g` by hand before this fix need the setting once. Not checked on a real Linux machine outside CI.

### Release 0.84.0 and migration 107 (#592, #593, 2026-11-26)

- Result: mama-core 8.11.1, mama-server 2.6.5, plugin 2.5.4 and mama-os 0.84.0 published, carrying #588–#592. Migration 107 adds `recent_conversation` to checkpoints tables made before the column existed, the cause of failed checkpoint saves on an older install.
- Evidence: release run 45748565437 published all four packages (npm latest: core 8.11.1, server 2.6.5, mama-os 0.84.0). Its Pages job failed on a GitHub artifact API error and was rerun. Deployed 12:28 KST: daemon 0.84.0, all eight boot stages, `Migration 107-checkpoint-conversation-column.sql applied successfully`, schema version 107, six connectors ok.
- Still open: the owner live checks for C8, P1/P2, S1/S2 and the approver's name on a card. The plugin (2.1.5) and global mama-server (2.4.0) on this Mac are not updated.

### Runtime improvements: paged work reads, progress text, current-only memory (#595, 2026-12-20)

- Result: `readWork` reads a page in batches (about 155,000 statements to 54 on a copy of the live database, about 1.8 s to 0.55 s), and `work.list` takes `status: open`. Telegram progress shows the agent's commentary in words set by `delivery.progress_text`. Agent recall reads current memory only, and a replaced record answers as an unknown one; the Viewer still reads saved history. Turn headers name the configured common channel, other groups or a private DM. Trello search returns card members.
- Evidence: full standalone and core suites green in CI. Review findings fixed with tests: erased ids bound as one JSON parameter (33,000-row regression), provenance answers indistinguishable for replaced and unknown ids, room labels and the Viewer's history. The live daemon has run this code since 00:00 KST: all boot stages, no error lines since boot, five model runs committed, and the Viewer's detail API returns a replaced record again.
- Still open: one owner turn through Telegram on this build. The erasure lookups scan without an index (about 0.11 s of a 0.5 s full read). The main checkout is on a local branch while it runs this build.

### Release 0.85.0 (#596, 2026-12-20)

- Result: mama-core 8.12.0, mama-server 2.6.6, plugin 2.5.5 and mama-os 0.85.0 published, carrying #595. The cut-move recovery cases in the install-script test get 20 s, since `install-check (ubuntu-latest)` had timed out at 5 s on one of them in four of five runs.
- Evidence: release run 50506543587 succeeded in every job (core, server, mama-os, plugin sync, pages, release); npm latest shows core 8.12.0, server 2.6.6, mama-os 0.85.0; tag v0.85.0. The main checkout pulled `ed6f2dc`, built and restarted at 00:52 KST: all boot stages, no error lines since boot, the Viewer answers.
- Still open: one owner turn through Telegram on this build. The plugin and the global mama-server on this Mac are not updated.

### Linux npm install from a clean home (Ubuntu 24.04 cloud container, 2026-12-11 and 2026-12-20)

- Result: on Ubuntu 24.04 x86-64 with Node 22.23.5, `npm install` of mama-server 2.6.5 and 2.6.6 took 11–14 s. Over MCP stdio, `initialize` took 0.2–0.35 s and `tools/list` returned the six tools. The first `save` (type decision) took 6.3–8.1 s, including downloading `Xenova/multilingual-e5-large` (q8, 553 MB under `~/.cache/huggingface`). An English and a Korean query each found that decision in about 25 ms. Claude CLI 2.1.345, given the server as its only MCP server, answered with that decision's id. `mama init` 0.84.0 and 0.85.0 with `MAMA_INIT_BACKEND=claude` passed the backend checks and stopped at the setup page, which needs a browser and a Telegram bot.
- Evidence: the DB read back one `decisions` row and one `embeddings` row. Without bubblewrap and socat, setup stopped in 0 s with `sudo apt-get install -y bubblewrap socat`; with them, the sandbox started under `bwrap --unshare-user --unshare-net`. `npm install -g @jungjaehoon/mama-os` without `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` succeeded in 9 s: onnxruntime-node 1.21.0's GPU file answers 200 today and installed a 343 MB `libonnxruntime_providers_cuda.so`.
- Fixed: owner-setup.md's own-Node.js section now lists the Linux administrator step that the install command runs and npm does not: the packages, `/var/lib/mama/<you>` and linger. It also no longer says the GPU files are unpublished.
- Still open: the daemon's real Claude turn, after Telegram pairing, on a Linux desktop. Search in strict mode drops the Korean hit (vector similarity 0.75 against a 0.6 threshold, vector-only, no lexical support), and results carry `similarity: null` unless `diagnostics` is set. Neither was examined.

### Open PRs sorted: #597 merged, #594 split into #598, the record-order fix as #599 (2026-12-20)

- Result: #597 merged (`efa1b3ab9`) after its admin step was aligned with `install.sh`'s privileged step (`apt-get update`, `/var/lib/mama` root 0755, then `/var/lib/mama/<you>` 0700). #594's dependency half went to #598 without the Antigravity backend or the 0.85.0 release prep. The 12-11 record-order fix was rebased onto main and opened as #599.
- Evidence: the GPU file URL in onnxruntime-node's install script answers 200; local CodeRabbit had no findings on #597. `pnpm audit --prod` went from 197 known advisories on main to 25 on #598, all under Transformers.js 3.8.1: sharp (image decoding) and onnxruntime-node's install-time tar. The embedding stack is the same in both lockfiles (transformers 3.8.1, onnxruntime-node 1.21.0, sharp 0.34.5). MAMA runs only the text `feature-extraction` pipeline, and the tar runs only when an npm install on Linux x64 unpacks the CUDA files without the skip setting. Transformers.js 4 stays out because it changes stored-vs-query vectors (cosine 0.993–0.996, #594's measurement). minimatch is declared by mama-core but imported nowhere. The live DB has 42 failed and 24 committed record-order runs on 12-11. #598's pre-commit hook passed core 158, standalone 243, server 19 and plugin 9 test files; #599's passed standalone 243.
- Still open: CI and review on #598 and #599, then a release. #594 was closed unmerged (owner, 2026-12-20); its branch `codex/antigravity-security` keeps the Antigravity backend and its evidence. Transformers.js 4 waits for a re-embed. A live usage-limit hour should log `waiting` instead of `record order lost`. The 16 batches lost on 12-11 are still unrecorded and past the one-day window, so #599 does not order them again. Nothing was deployed, and the main checkout is behind origin/main by docs commits only.

### Remote work probe: orders pulled and run by both CLIs on the other machine (2026-12-20)

- Result: the other machine pulled an order file from the Mac over its existing SSH direction, ran it through `claude -p` (Claude Code 2.1.346) and `codex exec -` (codex-cli 0.177.4), and wrote each answer back to the Mac. A second `claude -p --resume <session id>`, with the id read back from the Mac, answered with the code word given in the first call.
- Evidence: both answers carried the random value in the order; the resumed call returned the first call's random word; the first call's JSON result had `is_error` false and a session id.
- Still open: the commands were typed by the owner, not started by a runner or by an agent's order. Codex resume was not tried. PowerShell wraps Codex's stderr as an error record, so the two streams must be read apart. R0 in [remote-work.md](work/remote-work.md) has to say what an order may do on that machine.

### Remote work probe: the Mac starts both CLIs on the other machine (2026-12-20)

- Result: once the owner had set up access to the other machine, a command sent from the Mac ran `claude -p` and `codex exec -` there and each returned the random value given. remote-work.md now starts sessions from the host over SSH and takes reports back over the other direction; the waiting runner is dropped.
- Evidence: both answers matched the value.
- Still open: a detached start that outlives the SSH connection, and the report coming back from the wrapper, are not built.

## Codex backend, 0.86.0 — 2026-12-21

- Result: #600 (Codex threads end by size and idleness, a pause on a Codex refusal, latest report only), #599 and #598 merged and released as mama-os 0.86.0 / core 8.13.0 / server 2.6.7 / plugin 2.5.6; the owner runtime runs on Codex since 09:30 KST.
- Why now: the daemon's Claude login expired at 08:00 KST and every turn failed at sign-in (93 scheduled turns parked) until the switch; Claude refusals are still not classified, so that case does not pause.
- Evidence: release workflow green (all jobs), npm shows the four versions, tag v0.86.0; live, the 12-10 thread ended on idleness, then 17 Codex turns delivered with 0 failed and a clean daemon.log; the first report turn read back committed.
- Still open: no owner message answered on Codex yet; the 150,000-token cap has not fired (turn totals averaged 209k, but no single call passed the cap); a pause has not been seen live.
