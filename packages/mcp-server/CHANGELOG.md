# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.6.7] - 2026-12-21

### Changed

- Published with mama-core 8.13.0.

### Fixed

- The MCP SDK moves to 1.32.2 with Zod 4.6.7, patched releases. The server still talks over
  stdio only (#598).

## [2.6.6] - 2026-12-20

### Changed

- Published with mama-core 8.12.0.

## [2.6.5] - 2026-11-23

### Fixed

- Published with mama-core 8.11.1: a development memory whose `checkpoints` table predates
  `recent_conversation` gains the column, so checkpoints save again.

## [2.6.4] - 2026-11-17

### Changed

- Published with mama-core 8.11.0, the core the plugin hooks install.

## [2.6.3] - 2026-11-16

### Changed

- Published with mama-core 8.10.0, the core the plugin hooks install.

## [2.6.2] - 2026-11-14

### Changed

- Published with `@jungjaehoon/mama-core` 8.9.1, the core the Claude Code plugin 2.5.0 installs
  for its hooks, so the plugin's hooks and this server still run one core. The server's own code
  is unchanged.

## [2.6.1] - 2026-11-01

### Changed

- Published with `@jungjaehoon/mama-core` 8.9.0, the core the Claude Code plugin 2.4.0 installs
  for its hooks, so the plugin's hooks and this server still run one core. The server's own code
  is unchanged.

## [2.6.0] - 2026-10-16

### Changed

- Published with the exact `@jungjaehoon/mama-core` version of its release instead of a range.
  The Claude Code plugin pins this server's version and installs the same core for its hooks, so
  both open the development-memory database with one core.
- Refuses a database a newer core migrated (`initDB({ refuseNewerSchema: true })`): the server
  exits with the message naming both versions and the way out, instead of running older code on a
  schema it does not know.

## [2.5.0] - 2026-10-07

### Changed

- Runs on mama-core 7.0.0. On first start the database migrates to schema 102: model runs gain
  usage columns (101), and the tables of the learned ranker, search feedback, channel summaries
  and the memory bootstrap are dropped (102), with the rows older plugin versions wrote to
  `memory_truth`. The server read none of them.

## [2.4.0] - 2026-10-01

### Changed

- The search tools leave out replaced and retired decisions and contracts, as recall does.
- `save` takes `stated_by_user`; a decision is recorded as user-approved only when it is true.
  Every save used to be labelled user-approved.

## [2.3.0] - 2026-09-30

### Added

- `save` takes `links [{id, relation, reason}]` and `replaces [{id, reason}]`.
- `link {from, to, relation, reason}`: a link after saving, or a correction of a wrong link (to an
  edgeId, relation `contradicts`).
- `get_decision {id}`: one decision with every edge in and out, each with the relation, the other
  decision's id, topic and first line, the reason, and who wrote it (agent, agent_text, host).

### Changed

- Resuming a checkpoint expands its decisions' links through the edges an agent stated, not the
  host's similarity rows. Each `search` hit lists the records its stated links reach (`links`), and a
  result reached through a link names the hit it came from, the relation, the link's reason and any
  correction.
- The `save` and `save_decision` texts no longer ask for "builds_on: id" in the reasoning; nothing
  parses it.
- `search` says a result is the way in: open it with `get_decision` and follow its edges.

## [2.2.2] - 2026-09-29

### Changed

- `save` asks to search for related decisions first in plain words instead of a "REQUIRED" banner
  on `search`.

## [2.2.1] - 2026-09-27

### Fixed

- The server uses mama-core in-process on MAMA_DB_PATH (or MAMA_DATABASE_PATH) else
  ~/.claude/mama-memory.db; no daemon is needed.

## [2.2.0] - 2026-09-13

### Added

- Case timeline connector enrichments include the exact immutable observation reference while
  valid legacy rows remain explicitly null.

## [2.1.0] - 2026-09-13

### Added

- The `save` and `save_decision` tools accept explicit registry `item` and `actors`
  references and forward them to the core atomic save.

## [2.0.0] - 2026-09-12

### Removed

- Removed the HTTP embedding import, probe, environment opt-in, migration notice, startup branch,
  and standalone HTTP launcher.
- Removed unused HTTP token/port requirements, generated token defaults, and process-wide console
  wrapping. `MAMA_DB_PATH` is the only MCP environment requirement.

### Kept

- Stdio MCP transport, tool handlers, database initialization, and in-process search embeddings.

## [1.14.0] - 2026-05-01

### Added

- **Search quality parameters** — `suggest_decision` now accepts `strict`, `strictness`,
  `threshold`, `disableRecency`, `includeRelated`, `topicPrefix`, `minLexicalSupport`,
  `diagnostics`, and `scopes`
- **Search diagnostics output** — MCP search responses preserve top-level diagnostics from
  `mama-core` when callers opt in with `diagnostics: true`
- **Provenance regression coverage** — MCP save and conversation ingest paths now have tests that
  pin trusted provenance behavior against the newer mama-core memory substrate

### Changed

- **MCP search wiring** — Search options now pass through the MCP handler into `mama.suggest()`
  instead of stopping at the protocol boundary
- **Release surface alignment** — MCP docs now describe `suggest_decision` as a strictness-capable
  search tool while keeping default recall behavior unchanged for existing clients

## [1.13.0] - 2026-04-20

### Added

- **Case timeline MCP tool** — added `case_timeline_range` for bounded case-first timeline reads through the MCP server surface
- **Contracts lookup MCP tool** — added `search_decisions_and_contracts` for decision + contract search used by hook and tooling flows

### Changed

- **Tool surface docs alignment** — package README now reflects the shipped 13-tool MCP surface and the current public package version

## [1.6.5] - 2026-02-01

### Changed

- Migrated core modules to `@jungjaehoon/mama-core` package
- Now uses mama-core as dependency for shared functionality

### Fixed

- Improved embedding server startup reliability
- Better error handling for database initialization

## [1.6.0] - 2026-01-28

### Added

#### MCP Tools (4 core tools)

- **save** - Save decisions (`type='decision'`) or checkpoints (`type='checkpoint'`)
- **search** - Semantic search with optional query parameter
- **update** - Update decision outcomes (success/failed/partial)
- **load_checkpoint** - Resume previous session

#### Decision Graph (v1.3)

- **Edge types**: `supersedes`, `builds_on`, `debates`, `synthesizes`
- Auto-detection from reasoning field patterns
- Time-ordered search results for evolution tracking

#### Infrastructure

- HTTP Embedding Server on port 3847
- Model warm-up for faster first requests
- Graph visualization endpoint

### Technical Details

- Stdio-based MCP transport
- @modelcontextprotocol/sdk integration
- SQLite + sqlite-vec for vector operations

## [1.5.0] - 2026-01-15

### Added

- Initial MCP server implementation
- Basic save/search/update tools
- SQLite database integration

### Changed

- Migrated from prototype to production architecture
