# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- A Claude turn the provider refused before anything in it ran is a `NativeTurnRefusedError`, as on
  Codex, instead of an uncertain delivery that never ran again. The driver reads the CLI's `error`
  field, never the message text: `authentication_failed` is a sign-in refusal, `rate_limit` a
  usage limit with the reset of the exhausted window from `rate_limit_event`. A turn that used a
  tool, continued one, or left a child agent running keeps today's path.
- The latest outcome of a decision wins. An amendment's id was a hash of the outcome alone, so
  SUCCESS, FAILED, SUCCESS replayed the first and left FAILED. The same update sent twice is still
  one record.

### Changed

- `currentMemoryOnly` covers all five memory reads: `memory.read:record`, `memory.read:provenance`
  and `graph.query` as well as `memory.search` and `memory.read:timeline`. One rule says what is
  current (an active or unset status, and nothing that replaced it). Links, edges and `replaces` ids
  to other records are left out, and such a record asked for by id answers as a missing one. The
  host can state `memoryHistory` in an action's context for a read of history; callers cannot.
  Without the option nothing changes.

### Removed

- The `./connectors`, `./connectors/event-index` and `./connectors/raw-query` exports. Their files do
  not exist, so importing them failed.

## [8.13.0] - 2026-12-21

### Fixed

- minimatch moves to 11.0.10 to clear its advisories; no MAMA code calls it today. better-sqlite3 is
  pinned at 12.8.0: a newer driver removed the WAL when a separate reader closed, hiding later
  writes from other readers. Transformers.js stays on 3.8.1, so stored embeddings and search are
  unchanged (#598).

### Added

- A turn the provider refused before anything in it ran (`NativeTurnRefusedError`, found
  through `turnRefusal`) is no longer an uncertain delivery. The runtime returns the input
  without spending an attempt and drops its dispatch record in the same write
  (`Mailbox.refuseClaim`), then pauses native delivery until the provider's reset, or for a backoff from 15 minutes to an
  hour; the next turn after it is the probe. `onRefused` and `onRefusalCleared` report a pause
  and its end, and `refusal()` reads it. The Codex driver raises the error for
  `usageLimitExceeded`, the spend and rate limits and `unauthorized` when nothing ran in the
  turn (no host tool, native item, MCP call, child agent or steered input), with the exhausted
  window's reset time. A refused completion review is an ordinary failure, since the first turn
  already ran.

### Changed

- A Codex thread can end by size and by idleness (`threadInputTokenCap`, `threadIdleMs`). The
  thread registry keeps when a thread was last used and how much its last call read, and
  `getSessionPolicyStatus` reports a spent thread as `missing`, so the host opens a new one.
  `DEFAULT_SESSION_TIMEOUT_MS` is exported.

## [8.12.0] - 2026-12-20

### Added

- `coreActionRegistrations` takes `currentMemoryOnly`: memory search, the timeline and recall
  graph expansion then leave out superseded and stale records and links to them.
- The Codex app-server driver reports completed public commentary through `onCommentary` and can
  run one internal follow-up after completion through `reviewCompletion`.

### Fixed

- `readWork` reads a page's revisions and erased citations in a few statements instead of one
  per revision and link.

## [8.11.1] - 2026-11-23

### Fixed

- Migration 107 adds `recent_conversation` to a `checkpoints` table made before the column
  existed. Migration 012 only creates the table when it is missing, so such a database kept the
  old shape and every checkpoint save failed. The runner adds the column only where it is
  missing; a database that already has it only records 107.

## [8.11.0] - 2026-11-17

### Added

- `ActionContract.approval` (`always` or `outsideOwnerTurn`) and the host-stated
  `ActionSessionFacts.approvedProposalId`. Dispatch refuses an `always` action whose session states
  no approved proposal (`approval_required`); an `outsideOwnerTurn` action checks the turn itself.

- `apps` option for the Codex app-server, runtime process and managed config: enables Codex apps
  (the account's connectors) and their instructions, read only (write tools are not offered);
  off by default. App calls
  (`mcpToolCall` from `codex_apps`) are observed like shell and web items, as `codex_apps:<tool>` (an app write
  makes the turn not replayable),
  with their arguments.

## [8.10.0] - 2026-11-16

### Added

- `runtime/backend-limits`: the usage limit a backend CLI reports for its login, read from Claude's
  `rate_limit_event` and Codex's `account/rateLimits/updated`. The persistent Claude process, the
  Claude CLI wrapper options and the Codex app-server and runtime process take an
  `onBackendLimits` listener.

## [8.9.1] - 2026-11-14

### Changed

- `composeLayers` reports only the layers it trimmed. It no longer passes the size warnings
  ("approaching limit", "exceeds truncation threshold") to its diagnostic, which a prompt made of
  priority-1 layers only, as MAMA's are, raised on every turn though nothing could be trimmed.
  `PromptSizeMonitor.check()` still returns them.

## [8.9.0] - 2026-11-01

### Added

- `IModelRunner.interrupt(sessionId, sessionKey)` stops the turn running in a session now and
  keeps the session; `NativeSessionRunner.interrupt(sessionKey)` and
  `NativeSessionHandle.interrupt` call it, returning false when no turn runs. The turn's prompt
  rejects with `NativeTurnStoppedError` (code `NATIVE_TURN_STOPPED`) carrying its usage so far,
  so a host takes it as any failure after dispatch: the input is left uncertain and not run
  again. The Claude driver sends the CLI's `interrupt` control request and keeps the process;
  the Codex driver sends `turn/interrupt` and keeps the thread.

### Fixed

- A Claude CLI result flagged `is_error` fails the request with its text, in the persistent
  driver and the one-shot wrapper. The CLI reports a failure meeting the model, such as a
  signed-out CLI ("Not logged in · Please run /login") or an API error, as a `success` result with
  `is_error: true`. That text was returned as the model's answer, and the model run was committed.

## [8.8.0] - 2026-10-16

### Added

- `openDatabase({ refuseNewerSchema: true })` refuses a database whose schema is newer than this
  version: a migration source recorded above the highest file this version ships (deferred
  migrations count, since they are files), or a source this version does not know. It reads the
  file read-only before connecting, so nothing writes to it or reads its tables first. A version
  table from before 085, which has no source column, is the core's alone. It throws
  `NewerSchemaError` (code `MAMA_SCHEMA_NEWER`), which names both numbers and the way out. Off by
  default: consumers that share one database at different core versions would refuse each other.
- `@jungjaehoon/mama-core/db-manager` exports `MIGRATIONS_DIR`, `CORE_MIGRATION_SOURCE`,
  `highestMigrationVersion(dir)`, `readSchemaState(path, sources)` (the same read-only read, per
  source) and `NewerSchemaError`.
- `initDB({ refuseNewerSchema: true })` passes the refusal to `openDatabase`, for consumers that
  open the module-level database.

### Fixed

- A backend that goes away while the Codex app-server or Claude CLI driver writes to it fails
  that request instead of ending the host. The write raised EPIPE on the child's stdin, a stream
  error with no listener, so the daemon exited; both drivers now take it as the process's failure
  (Codex also after the exit was reported).

## [8.7.0] - 2026-10-14

### Added

- Migration 105 records each principal status change in `principal_lifecycle_transitions`, so a
  consumer can tell whether a member changed since a point in time (#483).
- Migration 106 adds host-job checkpoints: `checkpointHostJob` and `hostJobCheckpoint`. A pending
  host job with a checkpoint is owned by its consumer until it is acknowledged, and the stale sweep
  leaves it alone (#486).
- Member display names: one trimmed, 1-120 character setter (#479).
- Runtime ports: `prepareNative` prepares a native input's principal before admission (#483), and
  `excludePrincipals` keeps a consumer's chosen principals out of every claim, host inputs
  included (#486). The mailbox adds `deferClaim` (#480) and `bindInputObservation` (#486).
- The persistent CLI driver takes a consumer `beforeSpawn` hook (#476) and `command` (#484).
- `admittedScopeIds`, `readableScopeIds` and `referenceExists` are exported from the knowledge
  entry point (#489).

### Changed

- Stop has two steps: `beginStop` stops admission and claims while sockets and result writers stay
  open, and `accept` stays durable after stop (#486).
- A CLI turn that times out keeps its principal's turn until the process has exited (#480).

## [8.6.0] - 2026-10-12

### Added

- Consumer-defined roles on member principals: migration 104 `principal_roles`, `grantRole`,
  `listRoles` and `listActiveMembersWithRole` (#473).
- `moveRecordsUserScope` moves named observations and checkpoints from one user scope to another
  in one transaction (#473).

### Changed

- `ensureOwner` can create the owner principal without an external identity (#473).

## [8.5.0] - 2026-10-11

### Added

- `StimulusDelivery.onSettled(row)`, called after an input is acknowledged on both the delivered and
  the reconciled path, beside `onDead` and `onUncertain`. A throwing hook is logged and changes no
  drain result (#471).

### Changed

- The drain checks `ready()` before each claim. A claimed input that waits for a turn slot starts
  no native turn unless its row is still `claimed`; when a consumer removed the row meanwhile, the
  delivery returns and logs the input id (#471).

## [8.4.0] - 2026-10-10

### Added

- `PrincipalRepository.resume` and `listRetainedGrants`; member status changes are limited to
  active↔suspended and active|suspended→offboarded, and offboard revokes every grant in the same
  transaction. `revokeScope` accepts a suspended member (#466).
- `Mailbox.cancelQueued` cancels a principal's inputs that have not reached the native transport,
  and `Mailbox.inputStatus` reads one row; the runtime rechecks a claimed row before invoking a
  native turn (#466).

## [8.3.0] - 2026-10-10

### Added

- `PrincipalRepository.moveIdentityToMember`: moves one external identity from an expected
  principal to a new member, atomically; a mismatch throws `identity_binding_mismatch` (#463).

## [8.2.0] - 2026-10-09

### Added

- `coreActionRegistrations` takes `checkpointReadOptions(access)`: `memory.checkpoint.list` reads
  checkpoints bound to the given scopes and, with `includeUnbound`, unbound ones, filtered before
  `LIMIT`. `listCheckpointsInAdapter` takes the matching `{ includeUnbound }` option (#459).
  Consumers without the option are unchanged.

## [8.1.0] - 2026-10-08

### Added

- `PrincipalRepository.listGrantedPartitions()`: every project partition a member memory grant
  ever named (#451).
- A commitment's revision records are readable by whoever can read its current head, in graph
  seeds and nodes and chain summaries (`isCommitmentRevisionReadable`, #451).

### Changed

- A write that states no scopes binds `defaultScopes` when the caller has them, otherwise all of
  `scopes`: judgments, memory saves, source ingest, `graph.node.put` and identity-correction splits
  (#451). Callers without `defaultScopes` are unchanged.

## [8.0.0] - 2026-10-08

### Added

- `exportPrincipalRecords(adapter, principalId)` and `erasePrincipalRecords(adapter, { principalId,
commandId })`, refusing the owner, unknown principals and non-members (#449). Records bound only
  to the member's scope are deleted, or tombstoned (id and scope kept, content, vectors and index
  entries removed) when a kept record cites them; command receipts keep their id; runs and traces
  keep ids, timing and usage with content wiped; inputs still pending or claimed are kept and
  counted in flight. One transaction with a content-free receipt; the same command id replays it.
- Migration 103: erased markers, `principal_erasure_receipts`, nullable receipt targets, bodyless
  observation tombstones, `mailbox_seen.principal_id`. It keeps each store's extra columns,
  constraints, indexes and triggers, is re-runnable, and fails loud on a partial shape.
- `coreActionRegistrations` takes `checkpointScopes`; checkpoint save and list take scopes (#448).

### Changed (breaking)

- Memory, work, graph and provenance reads can return `ErasedRecord` (`{ id, scopes, state:
'erased' }`); search, recall and their limits exclude erased records (#449).

### Changed

- A caller with `defaultScopes` must bind every record to a scope (#448).
- A grant without a tenant or connector-wide read keeps its granted channels as its read window
  (#448).
- An erased raw row meets every visibility ceiling of a live one (#449).

## [7.1.0] - 2026-10-07

### Added

- `ensureOwner` takes an optional `principalId`: it registers that id as the active owner and
  binds the identity, reports `exists`, or returns `conflict` without writing (identity bound
  elsewhere, another active owner, the id held by another kind or status). Without it, minting is
  unchanged (#444).
- `JudgmentAccess.defaultScopes`: a new judgment or commitment written without `scopes` binds
  these, each within `scopes`; absent keeps binding all of `scopes` (#445).

### Changed

- Work reads (`readWork`, by id, row id and `history: 'chain'`) and graph reads (traversal, alias
  seeds, overview, children) admit `scopes` plus `readScopes`. List pages select visible heads
  before the limit, `coverage.total` counts visible commitments, `complete` is `!hasMore`, and
  the hidden-row reason is gone; a hidden commitment reads like a missing one (#445).
- Link targets (record links and `appendLink` endpoints and evidence) are checked against
  readable scopes; `replaces` and `amends` stay on write scopes (#445).
- A commitment revision or withdrawal without `scopes` binds the head's current scopes, each within
  the writer's write scopes, instead of all of them; an unbound head stays unbound and a replay
  rebuilds the original write's scopes. A revision with explicit `scopes` needs write access to
  the item (#445).

### Fixed

- Graph memory search reads ranked matches until it holds 25 visible seeds, so hidden matches no
  longer crowd out readable ones (#445).

## [7.0.0] - 2026-10-07

### Changed (breaking)

- `createKnowledge`, `createJudgmentWriter` and `appendJudgment` require `embedder:
MemoryEmbedder | null`; `null` writes text-only records, and leaving it out throws, also for
  untyped callers (#435).

### Removed (breaking)

- `MEMORY_TRUTH_STATUSES`, `MEMORY_AGENT_ACTIONS`, `MEMORY_CONSULT_INTENTS` and their types,
  `AuditNotice`, `MemoryConsultResult`, and both `BackgroundTaskRegistry` declarations with the
  native runtime's background-task registration and drain (#438).
- Migration 102 drops `ranker_model_versions`, `search_ranker_settings`, `search_feedback`,
  `channel_summaries`, `channel_summary_state` and `memory_truth`, the tables of the modules
  6.0.0 removed (#439).

### Added

- Migration 101: `model_runs` records `input_tokens`, `cache_read_input_tokens`,
  `cache_creation_input_tokens`, `output_tokens` and `compaction_count`, as each backend reports
  them (Codex input includes cached input; Claude's excludes cache reads and writes); the model-run
  commit and fail ports take this usage and validate it like `token_count`. The repair path adds
  the columns to a `model_runs` table it rebuilds (#437).
- The Claude driver counts `compact_boundary` events and the Codex driver counts completed
  `contextCompaction` items; a failed, timed-out or stopped prompt carries its usage (#437).

### Fixed

- A consumer's own `backgroundTasks` context field is no longer overwritten on parent or child
  tool calls (#438).

## [6.1.0] - 2026-10-07

### Added

- Live provenance resolves a bare observation handle (`obs_…`) as an observation ref.
- `coreActionRegistrations` takes `readObservationBody`, a port that reads an observation body the
  consumer keeps outside core, under the caller's context. Provenance reports `body_unavailable`
  when the port cannot return the exact stored body.

### Changed

- Live provenance throws when a visible observation has no body in core and the consumer supplied
  no `readObservationBody`; a missing excerpt is not evidence.

### Fixed

- `insertPreparedDecision` keeps an empty reasoning as an empty string instead of NULL.

## [6.0.0] - 2026-10-05

### Removed (breaking)

Modules no consumer used: no caller in MAMA OS, the MCP server, the plugin or the other consumer,
no trained model and no rows in their stores on the databases checked. Their tables stay, without a
migration.

- The learned ranker: the `ranker-features`, `ranker-rescore` and `ranker-trainer` exports, the
  `rerankWithLearned` option of `memory.search` and `mama.suggest`, and `SearchResult.meta.ranker`.
- The search feedback store (the `feedback-store` exports).
- The channel summary stores (`upsertChannelSummary`, `getChannelSummary`, the summary state store)
  and the `ChannelSummary*` types.
- The memory bootstrap: `buildMemoryBootstrap`, `queryRelevantTruth`, `MemoryAgentBootstrap` and
  `MemoryTruthRow`.
- The memory audit acknowledgement: `createAuditAck`, `recordMemoryAudit`, `createMemoryAuditAck`,
  `MEMORY_AUDIT_ACK_STATUSES`, `MemoryAuditAck` and `MemoryAuditAckStatus`.
- The native turn's post-tool handler: `runtime/post-tool-handler` and the `postToolHandler`
  option.

### Added

- `RecallMemoryOptions.embedder`: `recallMemory` takes the consumer's `MemoryEmbedder`, the same one
  `createKnowledge` takes. An embedder that answers null searches by text only, so a consumer
  without a model never loads the core's.
- A test packs the core with `npm pack`, installs it in a project outside the repository, and runs
  a second consumer with its own database, migration, principal and scope through public subpaths
  only, writing, revising, linking and searching its records.

### Documentation

- README: a pnpm 10 consumer must allow `better-sqlite3`'s build (`onlyBuiltDependencies`), and
  `createKnowledge` and `recallMemory` take the consumer's embedder.

## [5.5.0] - 2026-10-05

### Added

- Migration 100: `decisions_trigram`, a trigram index of decisions (topic, decision, reasoning),
  and its vocabulary table `decisions_trigram_vocab`, kept in step by SQL triggers. A migration
  that rebuilds `decisions` must recreate these triggers, as it does those of `decisions_fts`.
- `fts5Search` takes the index to match in, `decisions_fts` (default) or `decisions_trigram`.

### Changed

- `recallMemory` looks up the Korean, Japanese and Chinese words of a query in the trigram index,
  so a word matches with a particle attached or inside a sentence written without spaces. A
  Japanese word is split where its script changes and its hiragana is left out; a Korean word also
  counts without its last one or two syllables; a two-character word matches as every indexed
  trigram that holds it. A word led by a Latin letter or digit (a count, a month, an acronym
  with a particle) stays in the word index, which anchors the start of a word, so a count of 4
  does not match 14. Records are scored by the idf of each query word they hold, among the
  records the search may return, with bm25 only breaking ties; the query's other words stay in
  the word index. Queries without such words are searched as before.
- Memory search sends every term to FTS5 as quoted text. A date or hyphen in a query used to be
  read as a column filter, and the error was swallowed into an in-memory scan; an FTS5 failure now
  reaches the caller.

## [5.4.0] - 2026-10-04

### Added

- `memory.read:timeline`: memory records by the time they were written, under the caller's
  scopes, newest first, a page at a time (200 per page, 500 at most, with a cursor), optionally
  inside a `since` / `until` window. A work revision names its item (`commitmentId`), `revision`,
  `operation` (create, revise or withdraw) and the item's current `itemTitle`; `sourceMessageRef`
  names the turn that wrote a record.

### Changed

- A refused action call names what the contract allows. An unknown property is reported first and
  lists the allowed properties; a missing or mistyped value carries the property's description.
  The unknown property used to be reported only after a missing required one, without the names.

## [5.3.0] - 2026-10-04

### Changed

- `PersistentProcessOptions.requestTimeout` (Claude persistent driver) is now how long a request
  may go without output: every event the CLI prints restarts it. It was a hard cap on the whole
  request. A consumer that relied on it as its only stop sets the new `requestMaxMs`.
- A Claude `result` that is neither `success` nor flagged `is_error` now rejects the request with
  its subtype; it used to leave the request waiting with its timers cleared.
- `SessionPool.releaseSession` records the release as the session's last activity, so expiry
  counts from the end of a turn.
- Lexical search keeps a two-character token of letters and digits when it has Korean, Japanese
  or Chinese text, mixes a digit with a letter (a count, `v2`) or is an all-caps acronym. Every
  token of two characters or fewer used to be dropped, which removed most Korean and Japanese words
  and every count. A short Latin token matches whole words only in the in-memory scan and the topic
  boost, so `ai` no longer matches `email`.
- Recall ranks the strongest FTS5 match first. BM25 was normalised as `1 - |rank| / max`, but
  FTS5 `bm25()` is more negative for a better match, so the lexical channel, which the fusion ranks
  first, listed its weakest matches first. Benchmark figures measured before this release used the
  reversed order.
- A query with CJK text always runs lexical confirmation. The three-token cutoff still counts
  only tokens longer than two characters, so an acronym or a version does not change it for an
  English query.
- `readWork` no longer adds the `asOf` note to `coverage.reasons`. A bounded read is the whole
  answer for its instant, and a consumer that counted reasons as incompleteness failed every
  `asOf` read.

### Added

- `requestMaxMs` on the Claude persistent driver and the Codex runtime: the longest one request
  (turn) may run in all, never restarted by progress. Absent means no limit.
- `SessionPool.touchSession`: a turn that is still working keeps its session; native turns call
  it on every tool use.
- `WorkCommand.appliesUntil`: when a commitment revision stops applying. Once the read time
  reaches it, the current fold and `asOf` leave the revision out, while history and the chain keep
  it (`CommitmentRevision.appliesUntil`, `CommitmentChainEntry.appliesUntil`). A backfill that adds
  an earlier period to work revised later bounds those revisions by the first later one, so the
  later state stays current. It must follow the revision's `eventDatetime`.

## [5.2.0] - 2026-10-01

### Added

- `readMemoryRecordsInScopes` takes `excludeAmendments`: records that only amend another (a
  retirement or an outcome change) are left out, as default recall leaves them out.

## [5.1.0] - 2026-10-01

### Changed

- Search attaches what a record replaced only inside the reader's scopes, labelled
  `[Replaced by this record]` (was `[Prior context]`, with no scope check).
- Default recall leaves out records that only amend another (a retirement or an outcome change);
  `includeHistory` shows them. A retirement records who retired, like a save.
- `quarantined` leaves the memory status sets: nothing writes it and the status CHECK refuses it.

### Added

- `RECALL_EXCLUDED_STATUSES` from `@jungjaehoon/mama-core/knowledge`, the statuses default recall
  leaves out, for other searches to pass to `vectorSearch`.

## [5.0.0] - 2026-09-30

### Added

- `appendLink` (`Knowledge.appendLink`): one edge appended between records that already exist,
  with a required reason and optional evidence, and no new record or revision. The row is its own
  receipt; a retried command id returns the same edge and a different payload under it is a
  conflict. A link to an edge takes `contradicts` and corrects it; graph pages return
  `corrected_by` on the corrected edge and, on every edge, the `evidence_refs` the reader can see
  (as do `getGraphNeighborhood`, `getGraphPaths` and `getGraphTimeline`).
- `mama.save` takes `links [{id, relation, reason}]` and `replaces [{id, reason}]`;
  `mama.link` links after saving; `mama.getDecision` reads one decision with every edge in and
  out, each with its reason and writer.
- An amendment keeps the values it replaced in its record's payload (`replacedValues`).

### Changed

- Search expansion (`suggest`, `memory.search`, recall's related records) follows only the edges
  an agent stated: links between memories and legacy rows parsed from an agent's reasoning. The
  host's similarity rows and revision chain are no longer followed. A record reached through a link
  says so in the default results: `graph_source` (relation), `related_to` (the hit it came from),
  `edge_reason`, and `edge_corrected_by` when a later link contradicts it and the reader may see
  the record that states the correction. Expanded rows rank below every direct hit and are cut at
  the usual limits, so each direct hit also lists the records its links reach in both directions,
  including another hit (`links`: id, topic, summary, status when not active, relation, reason,
  corrected_by). A hit that is one revision of a work item says which (`work_item`: commitment_id,
  revision, head_revision): an earlier revision can rank above the head that corrected it. Expansion errors are raised instead of logged and
  skipped. `STATED_DECISION_EDGES` is exported for readers of the same edges.
- `queryDecisionGraph` no longer attaches an `edges` list to each decision (nothing read it);
  `DecisionEdgeRow` is removed.

- **Breaking:** the host writes no edge the agent did not state. A work revision or withdrawal no
  longer links to the previous revision (added in 4.1.0); the revision order is in the
  commitment's assignments. Migration 099 now only stamps its version.
- The save hint no longer asks for "builds_on: id" in the reasoning, which nothing parses.
- `memory.read:graph` view `graph` returns links between memories from `twin_edges` beside the
  `decision_edges` rows written before links moved there.

### Removed

- **Breaking:** `evolveMemory`, `promoteMemoryStatus` and the evolution rules that linked memories
  by topic overlap or vector similarity; the public `insertTwinEdge`; the decision-edge mutators
  (`upsertDecisionEdge`, `proposeDecisionEdge`, `approveDecisionEdge`, `rejectDecisionEdge`,
  `deprecateAutoDecisionEdges`, `deleteDecisionEdgesWithAudit`); the legacy `relationships` save
  path and the `decisionEdges`/`supersedeTargets` projections; `memory.read:graph` view
  `similarity`.

## [4.1.0] - 2026-09-29

### Added

- Every work revision links to the revision it follows; migration 099 links revisions already
  stored.
- `reviseWork` and `withdrawWork` take `topic` as optional; without it a revision keeps the item's
  topic.
- The Claude driver passes `--effort` to Opus 4.7 and 4.8 and keeps `max` and `xhigh` on the models
  that support them.

## [4.0.0] - 2026-09-27

### Added

- Recall takes one memory kind or a non-empty list; native tool calls are traced; backend
  processes accept a consumer-supplied environment; migration 096 drops an unused full-text index.

### Removed

Breaking. The unified-core refactor removed published surface that no in-repo caller
uses. Callers outside this repository must move before upgrading.

- Subpaths `./memory-store`, `./outcome-tracker` and `./query-intent`. `./memory-store`
  held no implementation - twelve lines of `export const X = dbManager.X`, a duplicate
  `DatabaseAdapter` declaration, and four display constants nothing imported, one of
  which named a different database than the adapter it shadowed. Import
  `./db-manager` directly.
- `db-manager`: `vectorSearch`, `queryDecisionGraph`, `querySemanticEdges`, `fts5Search`
  and `ensureMemoryScope`. The four queries now live in `./knowledge` and take the
  adapter they read through as their first argument; `ensureMemoryScope` is replaced by
  `ensureMemoryScopeInAdapter`, which db-manager already exported. The package root no
  longer re-exports the four queries.
- `db-manager`: `queryVectorSearch` and `getPreparedStmt`, which had no callers.
  `getPreparedStmt` returned a silently non-functional statement when preparation
  failed.
- `registry/record-identity`: `setRecordIdentity`. Record identity is written only
  inside the transaction that appends the record it belongs to.

### Changed

- Breaking. `vectorSearch` and `fts5Search` no longer answer a failed read with an
  empty array. An empty result now means the corpus held no match, and a database or
  adapter failure reaches the caller. `queryDecisionGraph` reports an unreadable
  `refined_from` by naming the decision instead of returning it with empty ancestry.

## [3.2.0] - 2026-09-13

### Added

- Immutable connector and owner observation versions with exact current references and durable raw
  projection replay.
- Atomic scoped identity correction history and separate current graph identity projections.
- Observation references on raw, context, case timeline, and graph timeline results.

## [3.1.0] - 2026-09-13

### Added

- Registry node, alias, record-item, and record-actor storage with conservative normalization.
- Atomic record identity on the canonical save transaction.
- Operation-backed tool traces and shared owner-action effect policy/types/storage port.

## [3.0.0] - 2026-09-12

### Removed

- Removed the HTTP embedding client, server, mobile session runtime, and their public exports.
- Removed the direct `ws` runtime and type dependencies.

### Kept

- In-process embedding generation, caching, model configuration, dimensions, and vector search.

## [2.5.0] - 2026-09-12

### Added

- Public source archive and SQLite storage exports, including revision-preserving raw evidence
  persistence for reusable package consumers.

## [2.3.0] - 2026-09-04

- Migration 066: `awareness_operational_issues` (the installed shape plus `occurrences`) so the
  standalone runtime records its own failures as evidence (One MAMA Phase 3). Version numbers
  between 1.9.0 and 2.3.0 shipped through the root CHANGELOG.

## [1.9.0] - 2026-07-18

- `buildDecisionId` exported; Korean/non-ASCII topics now produce stable
  hashed slugs (`decision_t<hash>_...`) instead of bare underscore runs;
  existing decision ids are untouched.

## [1.8.1] - 2026-07-12

### Fixed

- **vectorSearch superseded pre-filter** — Superseded history rows are filtered out of the
  vector top-K before ranking, so current-truth results are no longer crowded out by their own
  replaced versions; the adapter status cache stays in sync on status transitions

## [1.8.0] - 2026-07-03

### Added

- **e5 query prefix scheme** — Search queries are embedded with the multilingual-e5 `query:`
  prefix (documents keep `passage:`), fixing the anisotropy that made all-pairs similarity
  cluster near 0.94; an embedding prefix-scheme guard plus migration 042 detect and mark legacy
  vector stores
- **Re-embed migration script** — CLI backfill re-embeds legacy vectors under the prefix scheme;
  refuses to run without an explicit `MAMA_DB_PATH` and fails loud on empty wiki page text
- **Embedding role threading** — The HTTP embedding server and client carry the query/passage
  role end to end

## [1.7.0] - 2026-05-04

### Added

- **Context Compile V0**: Added append-only `context_packets`, deterministic source readers,
  visibility policy, budget manifests, source ref normalization, and the
  `@jungjaehoon/mama-core/context-compile` package export

### Fixed

- **Context source trust boundaries**: Raw refs now canonicalize source metadata, memory/raw/graph
  readers reject invalid time filters early, missing schema paths fail explicitly, and exhausted
  read budgets report skipped operators instead of silently omitting work
- **Source reader consistency**: `readGraphCandidates` fails closed when `connectors` is an
  explicit empty array (mirroring the existing scope/project-window guards), both
  `readRawCandidates` and `readGraphCandidates` now run `normalizeTimeFilters` for parity with
  `readMemoryCandidates`, and `contextRefFromTwinRef` filters whitespace-only `source_id`
  values
- **Global scope id migration**: Memory and raw context readers now match legacy
  `('global', 'global')` bindings alongside the canonical `('global', 'system')` sentinel so
  records written before the alignment remain visible through `context_compile`

## [1.6.0] - 2026-05-01

### Added

- **Memory provenance substrate**: Added provenance columns, trusted provenance normalization,
  scoped provenance reads, backfill helpers, and audit coverage for source refs and scope bindings
- **Model run and tool trace stores**: Added adapter-scoped model run persistence, tool trace
  persistence, replay compatibility helpers, duplicate insert protection, and lifecycle tests
- **Twin edge ledger**: Added first-class twin edge storage, ref validation, visibility filtering,
  and graph provenance tests across memory/raw/entity/case references
- **Unified raw query APIs**: Added raw connector query helpers and provenance-aware raw index
  plumbing so raw evidence can be retrieved as a first-class context source
- **Agent situation packets**: Added the core packet builder, append-only packet store, ranking
  policy, cache key, singleflight behavior, and source readers for worker-ready situation context
- **Agent graph/entity APIs**: Added graph query, entity resolution, alias write, and visibility
  helpers used by worker graph/entity surfaces
- **Search quality options**: Added reusable strict search normalization for `threshold`,
  `strictness`, `disableRecency`, `includeRelated`, `topicPrefix`, `minLexicalSupport`, and
  diagnostics
- **Retrieval diagnostics**: `recallMemory()` and `mama.suggest()` can now return per-hit
  confirmation metadata plus candidate counts for vector, lexical, entity, graph-expanded,
  vector-only, and strictness-rejected candidates

### Changed

- **Memory writes are provenance-aware**: Trusted runtime provenance is compacted into
  `provenance_json` and `source_refs_json`, while public caller-supplied provenance stays outside
  the trusted path
- **Migration chain extended**: Migrations now cover memory provenance, model/tool traces,
  connector scope columns, twin edges, and agent situation packets
- **memory_v2 recall filtering**: Balanced and strict search modes now require lexical, entity,
  raw-id, or seed confirmation instead of accepting metadata-only signals such as scope support or
  graph position
- **Search rollup provenance**: Rolled-up results preserve primary and contributing-leaf retrieval
  diagnostics so downstream callers can audit why a case result matched

### Fixed

- **Replay and visibility hardening**: Model-run replay lifecycle, canonical replay refs, duplicate
  insert races, situation packet visibility, graph provenance visibility, and alias replay behavior
  now have regression coverage
- **Strict fallback bypass**: `mama.suggest()` no longer falls back to unfiltered legacy search when
  a strict or balanced memory_v2 search returns no confirmed rows
- **Wiki vector strictness**: Wiki vector hits now receive the same strictness and diagnostics
  treatment as decision hits

## [1.1.5] - 2026-02-22

### Added

- **`SemanticEdgeItem` interface**: Typed decision graph edges — `from_id`, `to_id`, `topic`, `decision`, `confidence`, `created_at`, `reason`
- **`DecisionEdgeRow` interface**: Typed `decision_edges` table rows for `DecisionRecord.edges`
- **`ConversationMessage` interface**: Typed checkpoint conversation history
- **`RecallGraphResult` interface**: Typed return for `recall()` function
- **`RecallEdgeRef` interface**: Typed edge references in recall results

### Changed

- **`SemanticEdges`**: All arrays changed from `unknown[]` to `SemanticEdgeItem[]`
- **`DecisionRecord.edges`**: Changed from `unknown[]` to `DecisionEdgeRow[]`
- **`CheckpointRow.recent_conversation`**: Changed from `unknown[]` to `ConversationMessage[]`
- **`recall()` return type**: Changed from `Promise<unknown>` to `Promise<string | RecallGraphResult>`
- **`querySemanticEdges` results**: Cast as `SemanticEdgeItem[]` instead of `{ relationship: string }[]`

### Fixed

- **vectorSearch feature detection**: `getPreparedStmt('vectorSearch')` passed non-SQL string to SQLite, causing syntax error warnings on every search. Replaced with `getAdapter().vectorSearchEnabled`
- **eslint-disable-next-line misplacement**: `addEdge` `any` suppression was on wrong line

### Removed

- **`RawSemanticEdge` interface**: Replaced by `SemanticEdgeItem` from `db-manager.ts`
- **`as unknown as` casts**: Removed in `querySemanticEdges` usage

## [1.0.0] - 2026-02-01

### Added

#### Core Modules

- **mama-api.js** - High-level API interface for MAMA operations
- **memory-store.js** - Decision CRUD operations with SQLite + sqlite-vec
- **db-manager.js** - Database initialization and migration management
- **embeddings.js** - Transformers.js embedding generation (Xenova/multilingual-e5-large)

#### Embedding Infrastructure

- **embedding-server** - HTTP server for embedding requests (port 3847)
- **embedding-client.js** - Client for embedding server communication
- **embedding-cache.js** - LRU cache for embedding vectors

#### Decision Graph

- **decision-tracker.js** - Decision evolution tracking with edge types
- **relevance-scorer.js** - Semantic similarity scoring
- **decision-formatter.js** - Decision output formatting

#### Utilities

- **config-loader.js** - Plugin configuration loading
- **debug-logger.js** - Debug logging utilities
- **memory-inject.js** - Context injection helpers

### Technical Details

- Pure JavaScript (no TypeScript compilation required)
- SQLite + sqlite-vec for vector operations
- 1024-dimensional embeddings (cross-lingual: English + Korean)
- All dependencies bundled for standalone operation
