# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.5.6] - 2026-12-21

### Changed

- The MCP server is pinned to `@jungjaehoon/mama-server@2.6.7`, published with mama-core 8.13.0,
  the core the hooks install.

## [2.5.5] - 2026-12-20

### Changed

- The MCP server is pinned to `@jungjaehoon/mama-server@2.6.6`, published with mama-core 8.12.0,
  the core the hooks install.

## [2.5.4] - 2026-11-23

### Changed

- The MCP server is pinned to `@jungjaehoon/mama-server@2.6.5`, published with mama-core 8.11.1,
  the core the hooks install.

## [2.5.3] - 2026-11-17

### Changed

- The MCP server is pinned to `@jungjaehoon/mama-server@2.6.4`, published with mama-core 8.11.0,
  the core the hooks install.

## [2.5.2] - 2026-11-16

- The MCP server is pinned to `@jungjaehoon/mama-server@2.6.3`, published with mama-core 8.10.0,
  the core the hooks install.

### Changed

- The install skill no longer calls Linux (Ubuntu 24.04) "in testing": a fresh install from the
  docs passed on Ubuntu 24.04.

## [2.5.1] - 2026-11-15

### Changed

- The `mama-install` skill passes on the Linux password window the install command opens for its
  one administrator step, and the `sudo` line when there is no desktop.

## [2.5.0] - 2026-11-14

### Changed

- The `mama-install` skill changes the setup later from the conversation: every
  `mama init --section <part> --non-interactive`, `mama secret set <NAME> --non-interactive` and,
  once the person confirms the plan, `mama uninstall --data --confirm-home <path>`, with every
  secret on the setup page. Jev is turned on this way when the person chooses it.
- The MCP server is pinned to `@jungjaehoon/mama-server@2.6.2`, published with mama-core 8.9.1,
  the core the hooks install.

## [2.4.1] - 2026-11-01

### Changed

- The `mama-install` skill walks the person through making the Telegram bot with BotFather
  (`/newbot`, a name, then a username ending in `bot`) before it runs the install command, since
  the setup page asks for the token partway through that command; the token stays in Telegram until
  the person pastes it on the setup page. After pairing it guides the group: the person makes it,
  adds the bot as an administrator and sends `/bind`. If the person leaves the backend and the
  model to it, it chooses them.
- The `mama-install` skill says that enabling a source keeps a token MAMA already holds: the Slack
  and Discord sources read the token of MAMA's Slack and Discord messengers. It names a token in
  `MAMA_INIT_REPLACE_SECRETS` only when the person wants another one entered, after telling them
  that the messenger reading it switches to the new bot too (#552). It says that a token only a
  messenger reads cannot be entered from the conversation yet.

## [2.4.0] - 2026-11-01

### Changed

- The `mama-install` skill names the Google login as MAMA now prints it,
  `gws auth login --scopes <scopes>`: read-only for Gmail, Calendar and Sheets, full Drive access
  for Drive.
- The `mama-install` skill installs MAMA OS through the conversation. It runs the install command
  in the background, with `--non-interactive`, and passes on its lines; the person enters the bot
  token and the pairing code only on the setup page MAMA opens in their browser, never in the chat,
  and the agent neither reads that page's `open.html` nor posts to it. It no longer runs
  `npm i -g @jungjaehoon/mama-os` or `mama --help`. It offers no source and no Jev during the
  install.
- After MAMA answers, the skill sets up a source the person asks for: with MAMA stopped, it runs
  `~/.mama/bin/mama init --section connectors --non-interactive` with the source's block in
  `MAMA_INIT_CONNECTORS`, and the person enters the source's tokens on the setup page. For Gmail,
  Calendar, Drive or Sheets the order is the OAuth client (a Desktop app client the person
  creates in Google Cloud Console, whose JSON the agent moves to
  `~/.config/gws/client_secret.json`), then `gws` installed with the command MAMA prints, then the
  login MAMA prints, which the person completes in the browser (the agent never completes the
  consent), then the source enabled. When the agent's shell finds `gws` but MAMA's service does
  not, MAMA prints that its service install adds the folder, and the skill runs
  `~/.mama/bin/mama service install` instead of installing `gws` again. A gmail.com person
  publishes the client (In production) and clicks through Google's unverified-app warning once,
  so the login does not end after 7 days; a Google Workspace person uses the Internal user type.
  Left in Testing, the login ends after 7 days. The command leaves MAMA stopped however it ends,
  so the skill starts MAMA again after each run. Jev is still not set up from the conversation.
- Once MAMA has answered the person's first message, the `mama-install` skill asks which sources
  MAMA should watch. It names each source the connectors guide lists, with what it reads, and sets
  up the ones the person picks; "later" skips it, and the person can ask at any time. Before that
  first answer it still offers none.
- `.mcp.json` runs `@jungjaehoon/mama-server@2.6.1`, published with `@jungjaehoon/mama-core` 8.9.0,
  the core the hooks install.

## [2.3.0] - 2026-10-16

### Changed

- `.mcp.json` runs `@jungjaehoon/mama-server@<version>`, the server released with this plugin,
  instead of whatever `npx` resolves (a global install could win). The release writes the exact
  core version into the plugin's dependencies, as it does for the server's, and fails unless the
  pinned server depends on that core, so the hooks and the server run one core.
- The MCP server is defined once, in `.mcp.json`. The inline `mcpServers` in `plugin.json`
  replaced it under the same name, and `.claude-plugin/.mcp.json` is not a location Claude Code
  reads.
- SessionStart refuses a database a newer core migrated and shows the message.
- The plugin reaches the marketplace only through `release.yml`. The push-triggered sync shipped
  unreleased plugin code with a `workspace:*` dependency npm cannot install (marketplace 2.2.0).

## [2.2.0] - 2026-10-07

### Changed

- Runs on mama-core 7.0.0. On first start the database migrates to schema 102: model runs gain
  usage columns (101), and the tables of the learned ranker, search feedback, channel summaries
  and the memory bootstrap are dropped (102), with the rows older plugin versions wrote to
  `memory_truth`. The plugin read none of them.

## [2.1.5] - 2026-10-01

### Removed

- The PreToolUse, PostToolUse and PreCompact hooks. SessionStart is the only hook; the assistant
  pulls everything else with the MCP tools and the commands.
  - PreToolUse blocked the first read of each code file (exit 2 blocks a tool call) to show
    decisions matched on the file name, loading the embedding model each time (1-1.5 s).
  - PostToolUse added the same reminder after each first edit; recording decisions is in the
    project instructions.
  - PreCompact's output is shown to the user only; it never reached the compaction.

### Changed

- SessionStart loads no embedding model (it warmed one in a process that then exited) and takes
  about 0.1 s. Its recent decisions leave out replaced, retired and contradicted decisions and
  records that only amend another, as recall does. A decision whose `created_at` was stored as
  text was always listed first with the age "NaNs ago"; both forms are now read as dates.

## [2.1.4] - 2026-10-01

### Fixed

- SessionStart, PreToolUse and PreCompact end on their own instead of calling `process.exit()`.
  Once the embedding model had loaded, onnxruntime-node 1.21 aborted at exit on macOS (exit 134,
  microsoft/onnxruntime#24579): SessionStart and PreCompact lost their output, and PreToolUse
  lost the related decisions it sends with exit 2. It began with 2.1.2, the first version whose
  hooks could load mama-core. SessionStart now closes stdin after reading it and clears its
  warmup timer, so neither holds the process open. When the warmup runs past its 8 s budget,
  SessionStart still exits at once, so a first model download does not hold the session start.

## [2.1.3] - 2026-10-01

### Changed

- The PreToolUse and PreCompact hooks no longer show replaced or retired decisions.
- `/mama:decision` saves with `stated_by_user`, true when the user states the decision.

## [2.1.2] - 2026-09-30

### Fixed

- The plugin installs its own npm dependencies. Claude Code copies a marketplace plugin without
  running npm install and replaces the copy on every update, so the hooks could not load
  mama-core. The first session start after an install or a dependency change now installs them
  into `${CLAUDE_PLUGIN_DATA}` (kept across updates), and every hook command sets `NODE_PATH` to
  that folder's `node_modules`. The self-install that was there could never run: the hook
  loaded mama-core before it, gave npm 120 s inside a 15 s hook, and installed into the plugin
  folder. The SessionStart timeout is now 180 s (a cold install was 13 s and 416 MB).
- PreToolUse and PreCompact say in one line that mama-core is not installed yet instead of
  printing a stack trace.
- Removed the `require('module').globalPaths.push(...)` lines, which never changed module
  resolution.

## [2.1.1] - 2026-09-30

### Fixed

- The marketplace copy named `@jungjaehoon/mama-core` as `workspace:*`, which npm cannot install,
  so the plugin had no dependencies and every hook failed to load mama-core. Every sync from
  1.10.0 to 2.1.0 shipped it; the release now writes the published core version.

## [2.1.0] - 2026-09-30

### Changed

- The researcher agent reads a decision's edges with `get_decision` and follows them.
- `/mama:decision` searches related decisions first and passes `links` or `replaces` with their
  reasons; the save reminder after an edit says so too.

## [2.0.2] - 2026-09-29

### Changed

- The session-start greeting instruction is three lines instead of fourteen and mentions a
  checkpoint's next step only when one is shown.

## [2.0.1] - 2026-09-27

### Changed

- `/mama:configure` shows the effective settings; manifests drop the unread MAMA_EMBEDDING_MODEL.

## [2.0.0] - 2026-09-12

### Removed

- Removed retired HTTP, WebSocket, and API-token controls from the configure command. Standalone
  API authentication remains configured in the daemon environment.

### Kept

- The PreCompact hook continues to send memory-agent ingest requests to the operational API on
  port 3847.

## [1.7.11] - 2026-02-14

### Changed

- **Hook purpose redesign**: Hooks now serve distinct purposes
  - **PreToolUse**: Triggers on `Read` (instead of Edit/Write) - shows related decision history before file exploration
  - **PostToolUse**: Lightweight reminder for future Claude sessions (no pattern detection)
- **Decision-centric messaging**: Replaced "contract" terminology with "decision history"
- **English-first messages**: Purpose-driven hints in English for clearer LLM understanding
- **Reduced noise**: PreToolUse only fires on first Read, PostToolUse gives minimal hints

### Technical

- Updated plugin.json matchers: PreToolUse now matches `Read`, PostToolUse matches `Edit|Write`
- Simplified hook logic: removed pattern detection, focused on decision context

## [1.7.10] - 2026-02-13

### Fixed

- **Code review fixes**: Addressed PR #25 review comments
  - Hardened viewer helpers with proper TS typing
  - Fixed delegated event attributes in dashboard
  - Migrated inline events to delegated handlers

## [1.7.5] - 2026-02-05

### Fixed

- **PreToolUse MCP timeout**: Replaced MCP spawn with direct SQLite + embeddings
  - Eliminates 1800ms timeout issue
  - Contract search now instant via vectorSearch
- **Cross-platform debug path**: Uses `os.tmpdir()` fallback instead of hardcoded `/tmp`
- **Session ID fallback**: Full ISO timestamp prevents same-day session grouping

### Changed

- **Debug logging gated**: Now requires `MAMA_DEBUG=true` environment variable
  - Prevents I/O overhead in production
  - No unbounded log growth
- **Hook configuration unified**: All hooks defined in `plugin.json` only
  - Removed redundant `hooks/hooks.json`
- **handler export added**: `posttooluse-hook.js` exports `handler` for hook spec compliance

### Security

- **Input sanitization**: All user inputs sanitized via `prompt-sanitizer.js`
- **CodeRabbit review findings**: Addressed all actionable items

## [1.7.4] - 2026-02-05

### Fixed

- **PostToolUse Write tool bug**: Now reads entire file for Write tool (previously only Edit)
  - Fixes incorrect endpoint detection when using Write tool
  - Both Edit and Write now extract contracts from full file content

### Changed

- **Hook messages strengthened**: Changed from suggestions to MANDATORY instructions
  - PostToolUse: "MANDATORY: Save API Contract NOW" with code template
  - PreToolUse: "MANDATORY: Create contract BEFORE coding" when no contracts found
- **PreToolUse context injection**: Always passes context to Claude via exit(2) + message
  - Previously silent when no contracts found
  - Now shows search results and reasoning summary

## [1.7.3] - 2026-02-04

### Fixed

- **PostToolUse Hook Auto-Injection**: PostToolUse hooks now properly display output to Claude
  - Changed exit code from 0 to 2 (blocking error mode)
  - Changed output from stdout to stderr (console.error)
  - MAMA v2 contract extraction prompts now automatically injected after Write/Edit
  - Per GitHub issue #11224: exit code 2 + stderr = visible to Claude
  - Note: Displays as "blocking error" in UI but functionality works correctly

### Changed

- **PreToolUse hook visibility**: Now uses exit code 2 + stderr (visible to Claude)
- **PostToolUse hook visibility**: exit code 2 + stderr (visible to Claude)
- Auto-Save suggestions now appear immediately after code changes
- **PreToolUse hook re-enabled**: Contract injection before Read/Grep operations (was mistakenly removed)

## [1.6.5] - 2026-02-01

### Added

- HTTP Embedding Server integration (port 3847)
- Faster embedding requests (~150ms vs previous cold starts)
- Model stays in memory for quick responses

### Fixed

- Hook performance improvements for UserPromptSubmit
- Better error handling for embedding failures

## [1.6.0] - 2026-01-28

### Added

#### Commands

- `/mama-save` - Save decisions to memory
- `/mama-recall` - Search decisions by query
- `/mama-suggest` - Find related decisions
- `/mama-list` - Browse all decisions
- `/mama-configure` - Plugin settings

#### Hooks

- **UserPromptSubmit** - Context injection on every prompt (75% threshold, 40 token teaser)
- **PreToolUse** - Context injection before Read/Edit/Grep (70% threshold, file-specific)
- **PostToolUse** - Track decision outcomes after tool execution

#### Skills

- `mama-context` - Auto-context injection specification

### Technical Details

- Pure JavaScript implementation
- MCP protocol integration via .mcp.json
- 134 tests (100% pass rate)

## [1.5.0] - 2026-01-15

### Added

- Initial Claude Code plugin implementation
- Basic hooks and commands structure
- MCP server integration
