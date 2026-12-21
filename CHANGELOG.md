# Changelog

All notable changes to this project will be documented in this file.

## mama-os [0.86.0] / core [8.13.0] / server [2.6.7] / plugin [2.5.6] - 2026-12-21

MAMA keeps working through a Codex login's usage limit, and Codex threads stay small. When the
Codex login reaches its limit or is signed out, delivery pauses with inputs kept unspent, and the
owner is told once when it pauses and once when it resumes; Claude refusals are not recognised
yet. Each Codex session starts a new thread
after 30 idle minutes or when a call reads more than 150,000 tokens. Each package changelog lists
every change.

### Upgrading

- An install on 0.85.x updates with `mama update`, or `/update` in Telegram.
- `agent.codex_thread_token_cap` sets the Codex thread cap (default 150,000; 0 turns it off).
- The Claude Code plugin moves to 2.5.6 with the MCP server 2.6.7 on mama-core 8.13.0.

### Added

- A pause on a Codex refusal, with owner notices and a warning at 80% of a limit window (#600).
- A reminder or full report whose hour has passed is skipped for the current one (#600).

### Changed

- Codex threads end by size and by idleness (#600).

### Fixed

- A record order whose turn failed before the model answered no longer uses an attempt (#599).
- Vulnerable production dependencies are patched; tar moves to 8.0.5 (#598).

## mama-os [0.85.0] / core [8.12.0] / server [2.6.6] / plugin [2.5.5] - 2026-12-20

The owner agent answers work questions faster and shows its progress while it works. Work lists
read each page of 100 work items in a few statements instead of one per revision and link, Telegram turns show a progress
message edited as tools run, and the agent's recall reads current memory only. Each package
changelog lists every change.

### Upgrading

- An install on 0.84.x updates with `mama update`, or `/update` in Telegram.
- Progress messages are in English by default; `delivery.progress_text` sets their wording.
- The Claude Code plugin moves to 2.5.5 with the MCP server 2.6.6 on mama-core 8.12.0.

### Added

- Telegram progress messages and their wording in `delivery.progress_text` (#595).
- `work.list` accepts `status: open` (#595).
- A person's DM can run its own backend and model (`agent.member_models`) (#595).

### Changed

- The agent's memory reads leave out superseded and stale records; the Viewer keeps the history (#595).
- Owner message headers name the common channel, another group or a private DM (#595).
- `trello.read` search results name card members (#595).

### Fixed

- `work.list` and core `readWork` read each page of 100 work items in a few statements (#595).

## mama-os [0.84.0] / core [8.11.1] / server [2.6.5] / plugin [2.5.4] - 2026-11-23

Each owner-role person can connect their own accounts and sources from their DM. A Chatwork or
Slack account connected there posts that person's approved messages as them, and a personal source
(Chatwork, Slack, Discord, Notion, Trello, a Telegram bot or iCal) is collected for that person
only, for reports they agree with the agent. Chatwork and Slack sends go through approval cards.
Each package changelog lists every change.

### Upgrading

- An install on 0.83.x updates with `mama update`, or `/update` in Telegram.
- A Linux install that ran `npm install -g` by hand before this release sets
  `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` once; the install command and `mama update` set it.
- The Claude Code plugin moves to 2.5.4 with the MCP server 2.6.5 on mama-core 8.11.1. A
  development memory whose checkpoints table predates `recent_conversation` gains the column.

### Added

- Chatwork and Slack sends through approval cards (#588).
- Personal Chatwork and Slack accounts connected from a person's DM (#589).
- Personal sources connected from a person's DM (#590).

### Fixed

- Linux x64 installs no longer fail on onnxruntime's GPU download (#591).
- Core: migration 107 adds `recent_conversation` to old checkpoints tables (#592).

## mama-os [0.83.0] / core [8.11.0] / server [2.6.4] / plugin [2.5.3] - 2026-11-17

MAMA can book meetings. An owner who asks in a message gets a calendar event with a Google Meet
link straight away. When a write comes up in a turn no owner started, such as a meeting found in a
source, the agent posts an approval card to the common group. Anyone with the owner role approves
or rejects it there. The host runs the write exactly as the card shows it, once, and the card and
the conversation record who decided and what happened. Each package changelog lists every change.

### Upgrading

- An install on 0.82.x updates with `mama update`, or `/update` in Telegram.
- Calendar writes need the read-and-write calendar scope. An install signed in to Google before
  this release signs in again with the line `mama doctor` prints; until then a calendar write is
  refused with that instruction.
- The Claude Code plugin moves to 2.5.3 with the MCP server 2.6.4 on mama-core 8.11.0.

### Added

- Approval cards in Telegram for writes the agent may not run in the turn (#585, #586).
- `google.calendar.write`: create, change or delete an event, with a Meet link, on any backend
  (#582, #584).
- The common session on Codex reads through the account's Codex apps (Calendar, Gmail, Drive),
  read only, each call traced (#581, #583).
- Core: `ActionContract.approval` and the host-stated approved-proposal fact (#585).

## mama-os [0.82.0] / core [8.10.0] / server [2.6.3] / plugin [2.5.2] - 2026-11-16

You can now see how much MAMA uses and whether it is healthy. `mama status`, `/status` in
Telegram and the viewer show each person's runs and tokens today and over seven days, and how much
of the backend login's limit is used, as the Claude or Codex CLI reported it during the last turn.
The viewer also shows the service, the last boot and error, each source's last poll and error,
and each person's actions. Each package changelog lists every change.

### Upgrading

- An install on 0.81.x updates with `mama update`, or `/update` in Telegram. The limit appears
  after the first turn following the update.
- The Claude Code plugin moves to 2.5.2 with the MCP server 2.6.3 on mama-core 8.10.0.

### Added

- Usage and the backend's limit in `mama status`, `/status` (every person in an owner's DM, one's
  own in a member's DM, none in a group) and the viewer (#579).
- A health view in the viewer: service, boot stage, last boot and error, each source's last poll
  and error, and each person's actions by name (#579).
- What a 1.x upgrade keeps is written down in the release process (#579).

### Changed

- Discord and Slack owner messengers, members without the owner role, and owner features not yet
  used live (owners suspending each other, erasure, enrolling from a DM) are marked experimental
  in setup and the docs (#577, #578).

### Fixed

- One failing Chatwork room or Slack channel no longer fails the whole poll (#575, #576).
- On Linux, `mama tools install` names the exact command for missing LibreOffice or fonts (#575).

## mama-os [0.81.1] - 2026-11-16

MAMA answers your direct messages in Telegram's own format from the first reply, with no correction
needed. Each package changelog lists every change.

### Upgrading

- An install on 0.81.0 updates with `mama update`, or `/update` in Telegram. The update restarts
  MAMA, and the next reply in each DM is given the standing instructions again, so it uses the new
  format.
- The Claude Code plugin stays at 2.5.1.

### Fixed

- Direct messages, the owner's included, were written in Markdown on a fresh install and showed
  literal `**` and `#` in Telegram until the owner corrected it (#569).
- The setup guide's first line names Ubuntu 24.04 (in testing) beside the Mac (#569).

## mama-os [0.81.0] / plugin [2.5.1] - 2026-11-15

MAMA now renders documents on Linux, inside a sandbox with the same limits as on macOS, and the
Linux install asks for your password in a window instead of a terminal. Linux (Ubuntu 24.04) is
still in testing: the fresh-install check from the docs has not run yet. Each package changelog
lists every change.

### Upgrading

- An install on 0.80.0 updates with `mama update`, or `/update` in Telegram. From a non-login
  shell this now works too: the backend is found on the service's own PATH.
- On Linux, document rendering needs LibreOffice and the Noto CJK fonts:
  `sudo apt-get install -y libreoffice-writer libreoffice-calc libreoffice-impress fonts-noto-cjk`,
  then `mama tools install`.
- Update the Claude Code plugin to 2.5.1. It still runs mama-server 2.6.2 on mama-core 8.9.1.

### Added

- Document rendering on Linux, under `bwrap`: no network, the system read-only, private `/tmp` and
  `/run`, your home and other people's folders hidden (#566).
- On Linux the install command's one administrator step opens a password window in a desktop
  session, and installs `bubblewrap`, `socat` and `python3-venv` (#568). Setup on Linux is
  described under "On Linux" in the setup guide.

### Changed

- iMessage is offered on macOS only (#566).

### Fixed

- `mama update` from a shell without the backend on PATH no longer rolls back (#566).
- `mama doctor` over SSH on macOS names the unreadable login keychain instead of asking you to
  sign in again (#566).

## mama-os [0.80.0] / mama-core [8.9.1] / mama-server [2.6.2] / plugin [2.5.0] - 2026-11-14

When MAMA was down long enough to miss a report, it now tells you which reports it missed. The
first run on a clean Ubuntu 24.04 found that members' shells, updates and setup failed on Linux;
those are fixed, though Linux is not supported yet (document rendering and a full install run
remain). Your agent can change any part of the setup later without a terminal. People in your team
get MAMA's own Node.js in their shell. Each package changelog lists every change.

### Upgrading

- An install on 0.79.0 or 0.79.1 updates with `mama update`, or `/update` in Telegram. Run
  `mama update` from a shell where the backend (`claude` or `codex`) is on PATH; from a shell
  without it, the update stops at the service files and rolls back.
- On Linux, Claude's shell sandbox needs `bubblewrap` and `socat`:
  `sudo apt-get install -y bubblewrap socat`. Setup now checks for them before it writes anything;
  an install made without them answered no message.
- Update the Claude Code plugin to 2.5.0. It runs mama-server 2.6.2 on mama-core 8.9.1.

### Added

- After a stop that passed report hours, MAMA tells you when it stopped and started and which
  reports and reminders were not sent (#561).
- Every part of the setup can be changed from the conversation, with secrets on the setup page,
  and MAMA's data can be removed from it after you confirm the plan (#559).

### Fixed

- Linux: members' shells start (the sandbox's socket path was too long), updates no longer roll
  back on systemd, setup refuses a host without the sandbox's tools and names the command, and on
  WSL setup opens its page in the Windows browser (#564).
- A member's shell runs MAMA's Node.js, which it could not read under your home folder (#563).
- A source-change notification whose send may have failed is sent again until it is confirmed
  (#560).
- The "System prompt exceeds truncation threshold" line no longer appears on every turn; nothing
  was ever trimmed (#562).

## mama-os [0.79.1] / plugin [2.4.1] - 2026-11-01

Fixes for removing MAMA and for enabling a Slack or Discord source, and a clearer first setup.
Each package changelog lists every change.

### Upgrading

- An install on 0.79.0 updates with `mama update`, or `/update` in Telegram. An older install
  follows the 0.79.0 notes below first.
- Update the Claude Code plugin to 2.4.1. It still runs mama-server 2.6.1 on mama-core 8.9.0.

### Changed

- The README's Getting started and the plugin's `mama-install` skill guide setup in order: make
  the bot with BotFather before the install command runs, choose the backend and the model, pair
  on the setup page, then bind a group. The README has a section for an agent installing MAMA
  (#555).
- `MAMA_INIT_REPLACE_SECRETS` names a stored token that enabling a source should ask for again
  (#557).

### Fixed

- `mama uninstall --data` goes on past an entry it cannot remove and names each one. When
  something before the MAMA home cannot be removed, it keeps the home and the program and ends
  with the command to run again (#540, #541, #556).
- Enabling a Slack or Discord source keeps the token MAMA's Slack or Discord messenger already
  reads, so it can no longer switch the messenger to another bot (#552, #557).
- A blank token counts as missing when a source is enabled, as it does at start and in
  `mama doctor` (#557).

## mama-os [0.79.0] / mama-core [8.9.0] / mama-server [2.6.1] / plugin [2.4.0] - 2026-11-01

You can now have your agent set MAMA up: Claude Code or Codex runs one install command, you enter
the bot token and a pairing code on a page MAMA opens in your browser, and setup is done when MAMA
answers your first message. MAMA then updates itself with `mama update` or `/update`, stops a
running turn on `/stop`, reads Gmail, Calendar and Sheets when asked, and writes a closing summary
for finished work. Each package changelog lists every change.

### Upgrading

- New installs use the install command attached to each MAMA OS release from this one on
  (`install.sh`). Tell your agent to install MAMA OS by following `docs/start/owner-setup.md`; it
  runs the command, which puts its own Node.js, MAMA OS and a `mama` command in `~/.mama`.
- Bare `mama init` is now a usage error. Setup is `mama init --non-interactive`, which your agent
  runs, and `mama init --section <part>` changes one part of a finished setup.
  `MAMA_INIT_OWNER_TELEGRAM_ID` and `MAMA_INIT_COMMON_CHAT_ID` are gone: the bot's pairing code
  and `/bind` name the owner and the common group.
- An npm install has no `mama update` yet, so this upgrade is by hand:
  `npm install -g @jungjaehoon/mama-os@0.79.0`, then `mama service install` and
  `mama service restart`. The `start.sh` it writes is the one `mama update` needs; from then on
  `mama update`, or `/update` in Telegram, updates MAMA.
- Slack, Chatwork and Trello sources now read only `MAMA_SLACK_TOKEN`, `MAMA_CHATWORK_TOKEN` and
  `MAMA_TRELLO_TOKEN`. A Slack or Chatwork source without `auth.tokenName` read
  `SLACK_BOT_TOKEN` or `CHATWORK_API_TOKEN` before: set the new name with `mama secret set` before
  you restart. A source that names any other variable stops MAMA at start until it is corrected.
  Run `mama doctor` after the upgrade; it names what is missing.
- The Google login MAMA prints is now `gws auth login --scopes <scopes>`: read-only for Gmail,
  Calendar and Sheets, and full Drive access. An existing sign-in keeps working as it was granted;
  a new sign-in with the printed line narrows it.
- gws's credential store (`~/.config/gws`, or the folder `GOOGLE_WORKSPACE_CLI_CONFIG_DIR` names)
  is now denied to the agents' own file reads and shell. MAMA's Google sources and `google.read`
  still use it through the daemon.
- Update the Claude Code plugin to 2.4.0. It runs mama-server 2.6.1 on mama-core 8.9.0; the
  development-memory database keeps its schema.

### Added

- The install command, `install.sh`, attached to each MAMA OS release: its own Node.js at a pinned,
  hash-checked version, MAMA OS and the `mama` command in `~/.mama`, then setup. Run again, it
  moves MAMA to a newly pinned Node.js (#538, #539).
- Setup through your agent. `mama init --non-interactive` checks the backend, the bot token and
  the folders before it writes anything, takes the token and a pairing code on a page on this
  machine, registers you as the first owner, installs and starts the service, and proves the
  backend with one real turn (#524, #526, #528, #547).
- `mama init --section <part>` asks one part of a setup again. With `connectors` and
  `--non-interactive` it enables sources from the conversation, with their tokens entered on the
  setup page, and only once a source's tool is installed and signed in (#527, #543, #548).
- `mama update` updates an npm install and puts the old version back if a step fails; `/update`
  runs it from Telegram. A daily release check shows a newer release in `mama status` and
  `mama doctor` (#534, #535, #536).
- `/stop` stops the turn running in a conversation and keeps the conversation (#521, #522, #523).
  `/whoami`, `/status`, `/new` and `/help` answer without a model turn (#520).
- `google.read`: the owner agent reads Gmail, Calendar and Sheets, and a Google Doc, Sheet or
  Slides file as text, live and read only (#551).
- Closing summaries for finished work, and a daily check of work items against the board
  (#529, #530, #531).

### Changed

- The Google login MAMA prints asks for explicit scopes instead of gws's defaults (#551).
- `mama stop` lets running work finish first; `mama stop --now` stops at once (#533).
- Slack, Chatwork and Trello read only their own `MAMA_*_TOKEN`, and `mama doctor`'s fix for a
  missing or refused source token names the setup page instead of `mama secret set` (#548).
- The plugin's `mama-install` skill installs MAMA OS through the conversation and offers sources
  once MAMA has answered. For a Google source it sets up the OAuth client, then `gws`, or
  `mama service install` when only the agent's shell finds `gws`, then the login (#547, #548,
  #550, #551).
- The install guide and the READMEs describe setup through your agent and list the supported
  versions (#550).

### Fixed

- A backend failure, such as a signed-out Claude CLI or an API error, no longer arrives as MAMA's
  answer (mama-core, #528).
- A report that a newer one already covered is no longer sent days late, and a failed send no
  longer writes the same hour's report again every minute (#542).
- Gmail, Drive and Sheets check their sign-in with a read under their own scope, and Calendar no
  longer stops MAMA at start when its sign-in has ended (#548).
- `mama stop` no longer refuses a MAMA that is just starting (#546).

### Security

- gws's credential store is denied to the agents' own file reads and shell (#551).
- The viewer refuses a request another website makes through your browser, with 403 and a
  security alert, and the board's live updates allow 8 open connections (#549).

### Removed

- The interactive whole setup, and `MAMA_INIT_OWNER_TELEGRAM_ID`, `MAMA_INIT_COMMON_CHAT_ID` and
  `MAMA_TELEGRAM_TOKEN` as init variables (#547).
- Express, whose only use was a report router nothing served (#549).

## mama-os [0.78.0] / mama-core [8.8.0] / mama-server [2.6.0] / plugin [2.3.0] - 2026-10-16

MAMA can now be run and looked after like a service: it checks itself, backs up and restores,
refuses a database written by a newer version, keeps its logs to a fixed size and uninstalls
cleanly. The Claude Code plugin and its MCP server now run the same core. Each package changelog
lists every change.

### Upgrading

- Run `mama service install` to see what it would change in your `start.sh` and service file, then
  `mama service install --replace` and `mama service restart`. The new files use a Node path that
  survives upgrades, restart the daemon only after a failure, and keep early output in
  `~/.mama/logs/crash.log`.
- An older MAMA now refuses a database a newer one migrated. To go back, restore a backup taken
  with that version (`mama backup` before you upgrade).
- Update the Claude Code plugin to 2.3.0. Its first session moves the development-memory database
  to the new schema; copy `~/.claude/mama-memory.db` first if you want a way back.

### Added

- `mama status` and `mama stop`, with one process holding an install at a time (#505).
- `mama service install|start|stop|restart|status|uninstall` (#506).
- `mama doctor`, with `--report` for a bug report that holds no paths, values or message text (#507).
- `mama backup` and `mama restore` (#508, #509).
- `mama logs [-n] [--follow]`; the daemon rotates its own log (#514).
- `mama uninstall [--dry-run] [--data [--toolkit]]` (#515).
- An upgrade check in CI: the previous release writes an install, this one reads it back (#512).

### Changed

- MAMA OS refuses a database whose schema is newer than it knows, before it touches it (#510).
- The plugin runs the MCP server it was released with, on the core its hooks use, and both refuse
  a newer database (#511).

### Fixed

- A backend that stops while MAMA writes to it fails that request instead of stopping the daemon
  (#513).
- A `member_root` or `tools_root` written as your home folder in another letter case is refused
  (#515).
- The generated `start.sh` keeps Homebrew's folder on PATH, where the agent's shell finds the tools
  you installed (#516).

## mama-os [0.77.0] - 2026-10-15

An owner's DM opens Google Drive sheets and checks rendered documents before sending them, work
that runs with no one in the conversation no longer opens web pages unless you list the sites, and
the document toolkit gains numpy, pandas and matplotlib. The package changelog lists every change.

### Upgrading

- Run `mama tools install` again to get the new toolkit packages.
- Turns with no person in them (source changes, record orders, reports, notices, personal jobs)
  open web pages only from the hosts in `agent.autonomous_web_fetch` (none by default). Web search
  still works there, and turns where a person speaks keep web fetch.
- After the restart each session starts a new thread.

### Added

- `agent.autonomous_web_fetch` (#496).
- numpy, pandas and matplotlib in the document toolkit, with charts in Korean and Japanese (#498).

### Changed

- An owner's DM fetches Google Drive files into that person's own downloads (#492).
- Member management, enrollment, the time zone and common skill publishing change only from the
  common channel or a person's own DM (#491).
- An owner's DM reads the owner policy as the common session's working rules, read-only, and
  sessions know their workspace `.git` is not a repository (#497).

### Fixed

- `document.render` no longer times out under the daemon (#494).
- File delivery reads `files/...` paths in the caller's own workspace (#495).
- `code_act` reports a script's own failure instead of `write EPIPE` (#493).

## mama-os [0.76.0] / mama-core [8.7.0] - 2026-10-14

Each person, owners included, now works from its own DM with personal jobs, notices, skills and a
document toolkit, and an erasure survives restarts. A member without the owner role works in the
common group in a session of its own. The package changelogs list every change.

### Added

- Personal jobs: in its own DM a person creates, changes and deletes scheduled jobs (cron with a
  time zone, at least an hour apart, at most ten active); a run's result goes to that DM once
  (#481, #482).
- Event notices: the common session names a member for a change, and the member's own turn
  decides whether to tell it (#483).
- `mama tools install` (run by `mama init` on macOS) installs a document toolkit outside the home
  folder for every session. On macOS `document.render` turns a workspace document into a PDF and
  page images (#484).
- Skills per person: saved workflows and `skills/<name>/SKILL.md` folders, plus common skills
  published from the common channel (#485).
- Members have names, set by owners and shown to every session (#479).
- Members in the common channel: a member without the owner role works there in a session of its
  own, under its grants (#489).

### Changed

- Owners manage members from their DMs and suspend each other (#478). Each person has its own turn
  chain, so a DM no longer waits for the common session (#480), and restart recovery is per person
  (#477).
- An erasure resumes after a stop or crash, erases only what its export held, and only the erasing
  member waits. Shutdown stops intake first and closes the database last (#486).
- An owner's DM knows its rules, its person and the web (#475). A personal session no longer gives
  the model the owner's account email (#476).
- A DM is told where its readable sources live, a wrongly named source no longer reads as a
  permission problem, and Trello errors name the boards (#487, #488).
- Owner policy changes come from the common channel: an owner's turn there, or a member's room
  session (#489).

### Upgrade

- Core migrations 105 and 106 are additive and apply at the first start.
- Run `mama tools install` once for the document toolkit; on macOS it adds `tools_root` to the
  config, elsewhere set `tools_root` first. The renderer runs only on macOS.

## mama-os [0.75.0] / mama-core [8.6.0] - 2026-10-12

Owners are members. Each person, owners included, answers in its own Telegram DM session with its
own workspace and personal records; the common session keeps deltas, reports and the group room.
The package changelogs list every change.

### Changed

- A Telegram DM is admitted by the member registry into that person's own session; the group in
  `allowed_chats` admits members with the `owner` role into the common session. An owner's DM
  session reads the common records but changes them only in the common channel, and has no web
  tools (#473).
- `telegram.owner_user_ids` is gone and `telegram.owner_chat_id` must be a group. Upgrade with the
  daemon stopped: remove the key, then run `mama register-owner <telegram id>` for each owner (#473).

## mama-os [0.74.0] / mama-core [8.5.0] - 2026-10-11

A member exports and erases its own personal records, still with no member admitted. The owner's
conversation record and member list now carry each enrollment result, in the owner's time. The
package changelogs list every change.

### Added

- `records.export` and `records.erase` (member role, the member's own message turn only). An export
  sends one zip of the member's personal records and files to its own DM after the turn. An erasure
  shows a preview, needs confirmation in a later member message, then retires the member, sends the
  export and deletes only after Telegram accepts it; the member keeps its enrollment and grants and
  starts again in a fresh environment (#471).

### Changed

- Each enrollment pick and its receipt go into the owner's conversation record (#468), and
  `manage.member.list` returns the latest enrollment receipts (#469) with owner-local times (#470).

## mama-os [0.73.0] / mama-core [8.4.0] - 2026-10-10

Member management from the owner's DM, still with no member admitted. The owner grants and revokes
a member's project access, suspends, resumes and offboards a member, and lists members. The package
changelogs list every change.

### Added

- `manage.member.grant`, `.revoke`, `.suspend`, `.resume`, `.offboard` and `.list` (owner message
  turn only; never the owner or a co-owner as target). Changes apply after a running member turn.
  Grant and revoke reset the member's session and keep its files; suspend and offboard end the
  session and set its directories aside; resume starts fresh with the grants that remain; offboard
  revokes every grant and keeps the identity, so the id cannot be enrolled again (#466).

### Changed

- The enrollment keyboard says the button is under the message box, and an id in `owner_user_ids`
  is refused as an owner rather than with advice to remove it (#465).

## mama-os [0.72.0] / mama-core [8.3.0] - 2026-10-10

Member enrollment, with no member admitted yet. In the owner's own DM, the owner asks MAMA to enroll
a member and picks the person with a Telegram button; the host registers the chosen identity and
the model never sees it. The package changelogs list every change.

### Added

- `manage.member.enroll` (owner message turn only): a one-time `request_users` button in the
  owner's DM; the host registers the chosen user, or moves an identity bound to the owner that is
  no longer in `owner_user_ids`, clears a new member's leftover directory, serves the member and
  sends the owner a receipt. It refuses the owner's own id, ids in `owner_user_ids` and inactive
  members, and requires `member_root`. Enrollment grants no shared access.

## mama-os [0.71.0] / mama-core [8.2.0] - 2026-10-09

The boundary between the owner and team members, with no member admitted yet. A member gets its own
session, workspace and native sandbox, sends files only to its own DM, and changes only its own
records from its own chat. The owner agent reads records through MAMA actions under the owner's
access, which stop at a member's personal records, and its native tools no longer read the
database, raw stores or member directories. With no member registered, the owner's turns are
unchanged apart from those denies. The package changelogs list every change.

### Added

- A session per principal: `member_root` places each member's workspace, downloads and backend
  homes outside the owner's home; boot serves active members on one shared serial chain, and a
  member's session holds no owner policy.
- The member native boundary: Claude Read and Edit rules, the shell sandbox and a Codex permission
  profile deny the owner's home and other members' directories. Members use the owner's logins in
  their own homes.
- `deliver.telegram.file` in the member role: a member's file goes only to the member's own DM,
  from its own workspace files; hard links and paths through a symlink are refused.
- A member's refused connection alerts the owner with the principal, host and time only, from the
  member's own sandbox proxy.

### Changed

- An owner rule is one the owner principal wrote, not one saved from any messenger chat.
- In a member's own chat, `memory.save` replacing a record and `memory.retire` accept only records
  bound to that member alone; sharing a personal record stays allowed.
- The owner reads chat only in its own channels (those holding its messages), and its checkpoint
  list, session-start source counts and viewer memory counts run under its access.
- The owner agent's native reads deny the product database (with `-wal` and `-shm`), the raw
  stores, `member_root` and the member temp root (owner decision, recorded in AGENTS.md).
- Boot refuses `agent.codex_cwd` inside the connectors (raw store) directory.

## mama-os [0.70.0] / mama-core [8.1.0] - 2026-10-08

Sharing for team members, with nothing admitted yet: the owner can bind common work to a member
partition, and a member can share a personal record with a partition it is granted. With no
partition granted, the owner's reads and writes are unchanged (the daemon's extra owner scopes are
its default scopes). The package changelogs list every
change.

### Added

- The owner binds a work item to a member partition by revising it with explicit scopes; later
  revisions keep the binding, and a granted member reads the item with its whole history.
- `memory.share` (member role): in its own message turn, a member shares the current revision of a
  personal record, with every earlier revision and what each replaced, with a granted partition.

### Changed

- Writes that state no scopes bind the caller's `defaultScopes` when it has them; otherwise
  they bind all of its `scopes`, as before.

## mama-os [0.69.0] / mama-core [8.0.0] - 2026-10-08

Groundwork for team members, with nothing admitted yet: a member principal resolves to its own
access and a fixed member role, and a member's personal records can be exported and erased. The
owner's reads are unchanged. mama-core 8.0.0 is a major release because reads can now return an
erased record. The package changelogs list every change.

### Added

- A member principal resolves to its own scope, its read grants, its own Telegram DM and a fixed
  member role (reads, personal memory and checkpoints, `help`); a grant on an owner scope is
  refused.
- mama-core: `exportPrincipalRecords` and `erasePrincipalRecords` (migration 103). A member's
  personal records are deleted, or kept as content-free tombstones where shared work cites them;
  shared records stay.

### Changed

- mama-core 8.0.0: memory, work, graph and provenance reads can return an erased record
  (`ErasedRecord`); search and recall never return one.
- For non-owners: `help` lists only the caller's actions and no owner procedures, checkpoints are
  bound to the caller's scope, and every record must be bound to a scope.
- Every model run records its principal.

## mama-os [0.68.1] - 2026-10-07

### Fixed

- `mama register-owner` binds every Telegram ID the configuration names as the owner's to the one
  owner principal; it refused a configuration with more than one, although the gateway admits each
  of them as the owner. If any of them belongs to someone else, nothing is written.

## mama-os [0.68.0] / mama-core [7.1.0] - 2026-10-07

The first core steps toward team members. A principal granted read access to some work can now
list, open and traverse exactly that work, a revision keeps the item's sharing, and the owner can
be registered as a principal that grants access. Nothing changes for the owner's own reads. The
package changelogs list every change.

### Added

- `mama register-owner` registers the owner once as an active owner principal under the id the
  daemon already uses, so scopes can be granted (mama-core: `ensureOwner` takes `principalId`).
- mama-core: `JudgmentAccess.defaultScopes` binds a new record written without scopes.

### Changed

- Work reads, revision chains and graph reads admit read grants as memory reads already did;
  pages and totals count only what the caller can see, and nothing reports how much is hidden.
- A revision written without scopes keeps its item's scopes instead of taking all of the
  writer's; a revision with explicit scopes needs write access to the item.
- `work.list` no longer fails when some work is outside the caller's scopes, and a work write
  needs at least one scope.

### Fixed

- Graph search no longer misses a readable record that more hidden records outrank.

## mama-os [0.67.1] / mama-server [2.5.0] / plugin [2.2.0] - 2026-10-07

The MCP server and the Claude Code plugin move to mama-core 7, and a wrong `work.list` call comes
back as an input error the agent can correct. The package changelogs list every change.

### Changed

- mama-server 2.5.0 and plugin 2.2.0 run on mama-core 7.0.0. On first start the development
  memory database migrates to schema 102: model runs gain usage columns (101), and the tables of
  the learned ranker, search feedback, channel summaries and the memory bootstrap are dropped
  (102), with the rows older plugin versions wrote to `memory_truth`. Neither package read them.

### Fixed

- `work.list` input mistakes (an unknown view, `ids` without `view=detail` or `view=links`, wrong
  field types or ranges, times without an offset, text with no searchable characters, malformed
  or foreign cursors) return `invalid_input` instead of `internal_error`.

## mama-os [0.67.0] / mama-core [7.0.0] - 2026-10-07

Every model run records its token usage and context compactions, replay windows run in a session
of their own, and an iCal event that returns to an earlier version reads as current again.
mama-core 7.0.0 requires knowledge writes to name their embedder, drops unused contracts and
the tables of the modules 6.0.0 removed. The package changelogs list every change.

### Added

- Each model run records input, cache-read, cache-creation and output tokens and how many times
  the session compacted (mama-core migration 101).

### Changed

- Replay windows run in their own session; finishing a replay resets it and the owner session.
- mama-core 7.0.0: `createKnowledge`, `createJudgmentWriter` and `appendJudgment` need an
  `embedder`, or `null` for text-only records, and refuse the omission.

### Removed

- mama-core 7.0.0: the unused memory-agent contracts and the tool background-task registry, and
  (migration 102) the tables of the learned ranker, search feedback, channel summaries and the
  memory bootstrap.

### Fixed

- An iCal event without `LAST-MODIFIED` that returns to an earlier version no longer stops every
  iCal poll, and reads as current instead of cancelled.

## mama-os [0.66.0] / mama-core [6.1.0] - 2026-10-07

Conversations with MAMA are kept as sources, so a correction's evidence returns the owner's own
words. The owner's standing rules live in one policy file that every session carries, and the
agent changes it only when the owner asks in chat. The package changelogs list every change.

### Added

- Each owner message and each delivered reply is kept as a `chat` source. A correction saved in an
  owner turn points at the owner's message, and its provenance returns that text.
- `manage.policy.read` and `manage.policy.update`: the agent reads the owner policy and, in an
  owner chat turn only, replaces it. Every change is kept as a revision with the owner's message.
- mama-core: provenance resolves an observation handle and reads a body kept outside core through
  a port the consumer supplies.

### Changed

- `owner.messages` and a new session's start read the stored conversation.
- The corrections procedure sends a standing correction to the owner policy and a situational one
  to memory. A wiki page published without a type is refused.

### Removed

- The owner rule index on record orders and the full report, and the lessons recalled on record
  orders: standing rules arrive in the owner policy, and the agent reads situational rules with
  `memory.search` before it writes.
- The call shapes in the corrections and daily procedures, and unused Telegram streaming code.

### Fixed

- The GitHub release notes carry this version's changelog section. Since the headings began with
  `mama-os`, they carried a July entry instead.

## mama-os [0.65.0] / mama-core [6.0.0] - 2026-10-05

The owner's rules reach every record turn and every full report. A full report follows the
owner's order for reports, its board pipeline has every open item with its due date, and a turn
states the weekday. mama-core 6.0.0 removes modules no consumer used and lets a consumer search
with its own embedder or none. The package changelogs list every change.

### Added

- Record orders and the full-report procedure carry an index of the owner's rules, and the agent
  opens the ones that apply before it writes.
- `recallMemory` takes the consumer's embedder; one that answers null searches by text only
  (mama-core).

### Changed

- The full report follows the owner's rules for its order and wording, names open items by
  importance, settles items past their deadline, and builds the board pipeline from every open
  item.
- A turn's time line states the year, weekday and time in the owner's zone.

### Removed

- mama-core 6.0.0: the learned ranker and `rerankWithLearned`, the search feedback store, the
  channel summary stores, the memory bootstrap, the memory audit acknowledgement and the post-tool
  handler.

### Fixed

- Items with an exact due time show their due day on the board pipeline.
- The daily page and owner corrections are saved on their first call.

### Documentation

- `npm install -g @jungjaehoon/mama-os` is the default install; a checkout build is for
  contributors.
- The owner action reference lists all 39 owner grants, and the guides give the daily page's month
  folder, the report time zone, the `workflow` memory kind, and the turns that recall lessons and
  list the owner's rules.

## mama-os [0.64.0] / mama-core [5.5.0] - 2026-10-05

Memory search finds Korean and Japanese words with a particle attached or inside a sentence
written without spaces. Large files reach the owner through Drive, web fetches raise alerts, and
the wiki keeps daily pages in month folders that the agent can move. The package changelogs list
every change.

### Added

- A trigram index of memory records (mama-core migration 100): a Korean or Japanese query word is
  found with a particle attached or inside an unspaced sentence, and records are scored word by
  word.
- `deliver.drive.file`: a file over the messenger's limit goes to the owner's Drive folder, with
  readers set in `delivery.drive`.
- `manage.wiki.move`: the agent moves wiki pages, up to 500 at a time, all or none.
- `file_delivery` per messenger in config turns file sending on or off.
- Each web fetch raises a security alert naming its URL, grouped per host within a minute.
- The memory graph draws the records the filters select and the links between them.

### Changed

- Daily wiki pages go in month folders (`daily/YYYY-MM/YYYY-MM-DD.md`). Home.md does not list
  them, and the host writes no `index.md`.
- Memory search sends its terms to FTS5 as quoted text, and an FTS5 failure reaches the caller
  instead of an in-memory scan answering (mama-core).

### Fixed

- The viewer loads its built files under a stamp of the build, so a cached old script no longer
  leaves the page blank after a deploy.

## mama-os [0.63.0] / mama-core [5.4.0] - 2026-10-04

The memory view shows what was saved and when, and a refused tool call says what the action
accepts. The package changelogs list every change.

### Added

- The viewer's memory tab is a timeline: a period, then day, kind and work item, with filters that
  change the list and a legend in plain words. Picking a record draws only its direct links.
- `memory.read:timeline` (mama-core) reads records by write time; the owner agent has it too.

### Changed

- A refused action call lists the allowed properties and carries the property description
  (mama-core). The owner's turn reminder names open work by the statuses `work.list` accepts.

### Removed

- The memory tab's whole-graph view, its non-working filters, and the Save outcome and Export
  controls.

## mama-os [0.62.0] / mama-core [5.3.0] - 2026-10-04

A past period can be backfilled as complete history. Trello and Google Drive are read live, an
agent's outbound attempts reach the owner as alerts, and memory search handles short CJK words.
The package changelogs list every change.

### Added

- `mama-backfill/1` and `mama backfill <file>`: a past period written as complete history through
  the owner actions, with the daemon stopped. Existing work stays current through
  `appliesUntil` (mama-core `WorkCommand.appliesUntil`). Guide: `docs/guides/backfill.md`.
- `trello.read` and `drive.read` / `drive.download` read the current state live, from granted
  boards and the owner's Drive; nothing from Drive is stored.
- `delivery.interrupted_notice` and `agent.max_turn_ms`.

### Changed

- An owner turn stops after ten minutes without progress or an hour in all, not at a fixed limit
  (mama-core `requestTimeout` now restarts on progress; `requestMaxMs` caps a request).
- The Trello poller stores every board action as a readable line, the same shape as the import.
- Memory search keeps two-character Korean, Japanese and Chinese words, counts and acronyms, and
  ranks the strongest text match first. The lexical order was reversed before; benchmark figures
  measured earlier used it.

### Fixed

- Slack replies posted only in a thread are collected.
- A parked uncertain input closes once its follow-up has a place.
- Startup accepts `delivery.interrupted_notice`.

### Security

- Shell calls that reach the network are reported to the owner (`delivery.security_alerts`), and
  the Claude shell sandbox's network goes through a deny-all proxy that reports each destination it
  sees. A direct socket that ignores the proxy is still refused by the sandbox, but it reaches the
  owner only when the command itself is recognised as outbound; a script that opens a socket
  inside its own code can go unreported.

## mama-os [0.61.2] / plugin [2.1.5] - 2026-10-01

### Changed

- The plugin's only hook is SessionStart; the assistant pulls everything else with the MCP tools
  and the commands. PreToolUse blocked the first read of each code file to show decisions matched
  on the file name, PostToolUse repeated a reminder after each first edit, and PreCompact's output
  never reached the compaction. SessionStart loads no embedding model (about 0.1 s) and lists only
  active decisions, with readable ages.
- mama-os has no changes; its version carries the release tag.

## mama-os [0.61.1] / mama-core [5.2.0] / plugin [2.1.4] - 2026-10-01

### Fixed

- Plugin hooks no longer abort at exit. Once the embedding model had loaded, onnxruntime-node 1.21
  aborted at `process.exit()` on macOS (exit 134, microsoft/onnxruntime#24579), so SessionStart and
  PreCompact lost their output and PreToolUse lost its related decisions. The hooks now end on their
  own; a warmup past its budget still exits at once.
- A stimulus parked uncertain is reported once, when it is parked, not again at every daemon start.
- Chatwork and Trello poll errors name the cause of a failed fetch, as
  `fetch failed: other side closed`, including a refused connection whose cause has no message.
- The recent decisions at an owner session start leave out retirements and outcome changes, as
  recall does; mama-core's `readMemoryRecordsInScopes` takes `excludeAmendments`.
- A connector test that began failing on 2026-10-01 (its "future" event became past) pins its clock.

## mama-os [0.61.0] / mama-core [5.1.0] / mama-server [2.4.0] / plugin [2.1.3] - 2026-10-01

The owner's word keeps its authority, and search shows history honestly (W31,
`docs/rebuild/memory-authority.md`, after the Agent Memory Atlas review of MAMA).

### Changed (authority)

- Only the owner changes an owner rule (owner, 2026-10-01). A rule written in an owner-chat turn
  is an owner rule; replacing or retiring it is refused in any other turn (a source-change turn,
  a subagent, a replay). Rules learned in other turns are memory too, and any turn may add or
  change them.
- The lessons shown with each turn say whose word each one is: `[owner rule]`, which wins a
  conflict, or `[learned]`, advice from earlier work.

### Changed (search)

- What a record replaced is attached only inside the reader's scopes, labelled
  `[Replaced by this record]`.
- Default recall leaves out retirements and outcome changes (history shows them), in the
  text-search pool, the fallback, the results and link expansion; a retirement records who retired.
- The plugin hooks and the MCP searches leave out replaced and retired decisions, using
  `RECALL_EXCLUDED_STATUSES` from `@jungjaehoon/mama-core/knowledge`.
- An MCP save is user-approved only with `stated_by_user`; every save used to be labelled so.
- `quarantined` leaves the memory status sets; nothing wrote it.

## mama-os [0.60.2] / plugin [2.1.2] - 2026-10-01

### Fixed

- Plugin: it installs its own npm dependencies. Claude Code copies a marketplace plugin without
  running npm install and replaces the copy on every update, so the hooks could not load
  mama-core even after 2.1.1. The first session start after an install or a dependency change
  installs them into `${CLAUDE_PLUGIN_DATA}`, which is kept across updates, and every hook loads
  them from there. Sessions that start together install once; npm stops before the hook's
  timeout. mama-os has no changes; the release tag follows its version.

## mama-os [0.60.1] / plugin [2.1.1] - 2026-09-30

### Changed

- A full report is written once, and a failed step is fixed in place. `code_act` hands the plain
  data a script leaves on `globalThis` to the same model run's next script, also after the script
  threw, and lists it in `kept`; parallel scripts of one run keep each other's values. A report
  that failed on one row had been written again from the start, up to four times in one turn.
- `report.publish` no longer asks for slots under 6 KB (the host accepts 512 KB); the model had
  measured every slot against it, and one report failed doing so and was written again.

### Fixed

- `code_act`: a single line of several statements ran only its first statement. Code is returned
  only when it parses as one expression.
- Plugin: the marketplace copy named `@jungjaehoon/mama-core` as `workspace:*` since 1.10.0, which
  npm cannot install, so every hook failed to load mama-core. The release now writes the
  published core version and fails if a `workspace:` dependency is left.

## mama-os [0.60.0] / mama-core [5.0.0] / mama-server [2.3.0] / plugin [2.1.0] - 2026-09-30

### Changed (edges)

- The agent links records itself, with the reason it judged; the host writes no edge the agent did
  not state. A link is an appended edge and writes no record or revision; a wrong link is answered
  by a newer link that contradicts it, and both stay in the history. The host no longer links a
  revision to the one before it, and the evolution rules that linked memories by topic overlap or
  vector similarity are removed (mama-core major). An amendment keeps the values it replaced.
- MAMA OS: `work.link`, `work.list` view `links`, and the help topic `cases` (read an item's links
  first; search on the kind of problem when there are none; link a confirmed earlier case with its
  reason). The viewer graph draws stored edges only.
- MCP server and plugin: `save` takes `links` and `replaces`; `link` and `get_decision` read and
  write edges with their reasons and who wrote them. The "builds_on: id" text instructions are
  gone; `search`, `/mama:decision` and the save reminder say to link and to follow a result's
  edges.
- Search follows the links an agent stated: search expansion and checkpoint resume read only
  those, not the host's similarity rows or revision chain. Each search hit lists the records its
  links reach, with any later correction; a result reached through a link says which link; and a
  hit that is one revision of a work item says which revision and the head, since an earlier
  revision can rank above the one that corrected it. Turn lessons rank on the turn's text only.
- Migration 084 no longer deletes memory scope bindings. Run inside the migration transaction with
  foreign keys on, it had deleted every binding of a database older than schema 84.

### Changed

- The wiki keeps knowledge that stays true and has to be gathered from many messages: a project's
  overview and terms, the decisions and specifications that stand, and how a client works. Each
  section is rewritten when its knowledge changes; pages carry no dated entries and no current
  state. A record turn updates a page only when the messages settle such knowledge. On 2026-09-29
  record turns had appended 66 dated lines in one day, 51 of them to one 593-line page, each
  repeating the revision the same turn wrote to the ledger.
- A daily page (`daily/YYYY-MM-DD.md`) is written at `reports.daily_hour` (23:00 by default) when
  the wiki is enabled: the day in brief, what the owner decided, and what was missed and learned,
  in at most 30 lines. It is not sent to the owner.

### Added

- `work.list` takes `eventSince` and `eventBefore`: items with a revision whose source event time
  falls in the span, each listing those revisions with their summaries. Write time is not event
  time; the September backfill wrote a month of events on one day.
- `owner.messages` reads the owner conversation in a time span, each message with your reply. The mailbox keeps seven days; the result says so for older spans.
- mama-core: a revision chain entry carries `createdAt`, the day of a revision with no event time.

## mama-os [0.59.1] / mama-core [4.1.1] - 2026-09-29

### Changed

- An unrecorded delta batch waits instead of getting the same record order back at once, as
  Kagemusha leaves a batch behind its cursor: it rides with the channel's next record order, or
  goes alone five minutes later when no delta of that channel comes first. After three attempts it
  is still logged as lost. On 2026-09-29 the two immediate retries of one batch reached the same
  session within two seconds each and were answered `[ack]` with no tool call.
- The record order says that recording or `work.no_update` is required, that the order is checked
  when it ends, and that a refused write is corrected and written again. The agent had ended a
  turn with two refused writes and `[ack]`.
- `work.create` and `work.revise` accept `eventDatetime` as an ISO time with its offset as well as
  epoch milliseconds, as `work.list` does for its time bounds. A date or hour that does not exist
  (February 30, 24:00) is refused instead of rolling into the next day.

### Fixed (mama-core)

- A refused `oneOf` input names the allowed shapes and the field's description. It had said only
  "must match exactly one allowed shape (0 matched)", and the agent dropped the field together
  with the links it needed.

## mama-os [0.59.0] / plugin [2.0.3] - 2026-09-29

### Changed (plugin)

- The `mama-install` skill follows the current setup: the owner runs `mama init` in their own
  terminal and types every secret at its hidden prompts, the installing agent explains the one
  choice that sends owner text out (Jev), and installation ends when MAMA answers the owner's first
  message. It had pointed at `mama status --json`, which the rebuilt CLI no longer has.

### Changed

- The owner agent works one step at a time instead of starting every turn with everything. A turn
  starts with an index: each action's name and purpose (4,092 characters, was 6,477 with every
  argument) and a standing prompt of 5,080 characters (was 8,611). The procedures for the full
  report, recording, corrections, sources, files and the wiki are `help({topic})` texts the agent
  reads when a turn needs one, and an action's arguments come from `help({actions: [name]})` before
  its first call. On 2026-09-29 a full report started at 25.7k tokens of context and grew to 112k in
  one turn; the next turn started at 119k and hit the CLI's context compaction.
- The full report is what changed since the previous report on top of the work ledger. The procedure
  no longer prescribes reading 24 hours of sources, the whole open pipeline and 14 days of calendar;
  the agent finds what it needs and opens originals only for a change the ledger does not explain.
  On 2026-09-29 two full reports took 218 and 301 seconds (the second timed out), re-reading sources
  with 13 source searches.
- A record turn follows Kagemusha's order: it checks the channel's latest context
  (`source.recent` for that channel), then reads the current work state (`work.list`), then records
  or states why nothing changed. It had been told to use only the delta's lines and find work by
  text search, and on 2026-09-29 it left an owner's short check result in another room ("해결됐군요"
  after a tk5 check request) unattached.
- `source.recent` lists the channels that changed (key, count, latest line) and returns lines only
  for the channels the agent asks for. One call had returned 33,077 characters.
- `work.list` detail gives the current record, its 20 newest evidence refs and its 5 newest
  revisions with their totals; `history_offset` pages older revisions. One detail read of a
  52-revision item had returned 50,746 characters. The viewer's task page still shows every revision.
- `work.list` finds open items by deadline (`due`: overdue, today, upcoming, unscheduled) and work
  that has not moved (`changedBefore`).
- Working through many items, the agent settles and records one item before the next, so a long turn
  keeps what it finished. A 298-second cleanup turn had recorded nothing when it timed out.

- A failed turn's log line names what caused it: a turn cut off at the time limit logged only that
  its native input was uncertain, not the request timeout behind it.

### Added

- `mama init` asks whether to use Jev. Choosing it stores the key in `~/.mama/jev-key` (0600) and
  sets `jev.enabled: true`; MAMA works the same without it. New installs start with a 900-second
  turn limit, Kagemusha's, instead of 300.

- `judge`: when the owner sets `jev.enabled`, the agent can ask Jev typed questions (noul, choice,
  score) inside its script to narrow many candidates, such as a name spelled several ways or whether
  a message settles a work item, and return only the ones that matter. It is used in pairs: code
  narrows the candidates, then one call judges one item with its own few messages. A state over
  6,000 characters is refused, because unrelated content lowers Jev's accuracy; on 2026-09-29 the
  agent put the whole open ledger in each of 24 calls. Off by default; owner text in a `judge` call
  goes to the Jev service.

- A new owner session starts with your last ten exchanges with the owner, one line each (the time,
  your message and the start of the reply, 3,000 characters at most), then the agent's latest
  checkpoint and the ten latest saved records. Source changes are no longer carried: on 2026-09-29 a
  new session's previous turns were eight acknowledgements from one chat room and none of your
  messages.
- The owner agent can save a session checkpoint (`memory.checkpoint.save`: what it was in the middle
  of and what comes next), and a new session shows the latest one, as Kagemusha's does.

## mama-os [0.58.1] / mcp-server [2.2.2] / plugin [2.0.2] - 2026-09-29

### Changed

- The owner agent's action list shows each action's arguments (with the values of a plain enum and
  the bound of a number or list, such as `limit?: ≤50`) next to its purpose, so the agent calls an action directly instead of reading its contract
  first. On the first live day of 0.58.0 the agent read contracts in 11 of 14 turns, one of them
  43,862 characters long.
- `help` returns argument types, descriptions and examples as text instead of JSON schemas: the six
  contracts one record turn read go from about 42,000 to about 9,800 characters.
- The tool-use example reads one matching work item and prints only the fields it needs, instead
  of the whole open pipeline and 24 hours of sources, which notify turns had copied. On Codex it
  reads results through a helper that throws when an action fails: a failed call returns
  `{success: false, error}` without throwing, and a report once dropped the whole pipeline silently. A new session
  is told to read newer work or sources only when a turn needs them.
- Claude backend: the agent calls MAMA actions from JavaScript inside one tool, `code_act`, as
  Kagemusha's Claude setup does, and returns only what the turn needs. Its tool list is 6,801
  characters. Since 0.58.0 each action was its own tool with an empty schema, and Claude sent
  numbers, lists and objects as strings (`days: "14"`, `slots: "{...}"`), so the board, saved
  corrections and work revisions were refused. Inside `code_act` a failed action throws with its
  error. Codex keeps its own `exec`.
- A full report you ask for in chat reads the last 24 hours of source changes, however recent the
  previous report. Two chat reports on 2026-09-29 read only since the report before them and
  said there were no changes.
- MCP server: `save` asks to search for related decisions first in plain words instead of a
  "REQUIRED" banner on `search`. Plugin: the session-start greeting instruction is three lines
  instead of fourteen and mentions a checkpoint's next step only when one is shown.

## mama-os [0.58.0] / mama-core [4.1.0] - 2026-09-29

MAMA OS now runs its owner agent the way the reference operator does: small inputs, one set of
instructions, and a separate, checked turn that records each source change. mcp-server and the
plugin are unchanged in this release.

### Before you upgrade

- Move the corrections that should always apply (language, report and notice style, what a report
  contains) into `~/.mama/owner-policy.md`. They are no longer shown in full at the start of every
  session; other saved corrections are shown as lessons only when they match the message at hand.
- `~/.mama/full-report-phrases.json` is no longer read. Ask for the full report in any words.

### Changed

- A source change gets two turns in the owner session. The first shows the new messages and decides
  only whether to tell you (`[notify]` or `[ack]`). The second records the change: the agent revises
  or creates the work with links to the messages, updates the board sections that changed and the
  case's wiki page, or declares with `work.no_update` that nothing needs recording. MAMA checks the
  work ledger afterwards and orders the record again, at most three times, before it logs
  `record order lost`. A daemon restart, graceful or not, resumes these checks.
- A new owner session starts with a short block (local time and the latest owner exchanges, at most
  2,500 characters) instead of the corrections, the open pipeline and the board. The agent reads
  current work and sources with tools.
- Corrections: rules that always apply come from your owner policy file. With each message from you
  or source change, the agent is shown up to three matching lessons, preferences or constraints,
  marked as advice rather than facts and not repeated in the same session on the same day.
- The agent sees one line per action and reads an action's full contract with the new `help` action
  before first use. On Codex, the instructions show how to filter tool results inside `exec` so only
  what the answer needs enters the session.
- One set of instructions: messenger syntax, boundaries, runtime, continuity, the full-report
  procedure and tool use. Five instructions that contradicted each other were removed. The Telegram
  guide keeps syntax only; language and style come from your owner policy file.
- You ask for the full report in any words; a chat request and a scheduled report follow the same
  procedure and both rewrite the four board sections. Reports no longer resync the wiki or write a
  journal.
- The hourly reminder lists the top five to eight items in three to six lines and is not sent when
  nothing needs you.
- Subagents are started only when an order asks for them (replay windows).
- Messages more than six hours old when they arrive are stored but not delivered as live changes.

### Fixed

- Live source changes now carry each message's author and text to the agent; before, the agent
  received only references and had to look every message up.
- Board sections keep the whole picture. A source change used to replace a section with only its own
  item (a seven-card list became one card); now each section keeps every card that is still true and
  changes only the moved items.
- Feedback that continues a work item now shows as that item's history in memory: every revision
  links to the revision it follows, and MAMA OS revisions keep the item's topic. Migration 099 links
  revisions already stored; it leaves their topics as they are. In mama-core, `reviseWork` and
  `withdrawWork` take `topic` as optional; without it a revision keeps the item's topic.
- The viewer's work-list API returns the next page for a cursor; the Tasks page itself still shows
  the first 50 items.
- Asking for attachments from a source that has none is reported as invalid input.
- The Claude backend passes `--effort` to Opus 4.7 and 4.8 and keeps `max` and `xhigh` on the models
  that support them; before, Opus 4.7/4.8 ran without an effort setting and `max` fell to `high` on
  Sonnet 5.
- Tool descriptions from a prompt audit: `graph.query` no longer shows an example value its schema
  rejects and states which inputs each view takes; several descriptions now state their defaults,
  limits and failures.
- Your `owner-policy.md` reaches the agent in full. It could be cut whenever the prompt looked too
  long, and at session start the prompt was measured before the tokenizer had loaded, so Korean
  text counted at nearly twice its size and the policy was cut to its first lines.

### Added

- `work.no_update` (declare that a record order needs no work change, with the reason and the
  messages it covers) and `help` (read full action contracts).

### Removed

- `owner.report_phrases.set`, the list of handled source changes in reminders, the host's
  related-work candidates, and correction notices sent to a running session.

### Breaking changes

- **MAMA OS `work.revise` action:** `topic` is no longer accepted; a revision keeps the work item's
  topic. The mama-core API is unchanged for existing callers.
- **Owner corrections:** see "Before you upgrade".

## mama-os [0.57.0] / mama-core [4.0.0] / mcp-server [2.2.1] / plugin [2.0.1] - 2026-09-27

This is the first npm release since mama-os 0.53.1, mama-core 2.4.1 and mcp-server 1.15.0: versions
0.53.2 through 0.56.0 were prepared on main but never published. If you install from npm, read the
entries below this one down to 0.53.2 as well; the breaking changes listed here are relative to the
last entry, 0.56.0.

### Highlights

- Follow work with one owner agent on Claude or Codex. MAMA keeps source evidence, work history,
  reports, a board, wiki pages, and corrections on your computer.
- Development memory is available through Claude Code commands, hooks, and an MCP server that
  uses the shared engine in-process without the MAMA OS daemon.
- Telegram, Discord and Slack are selectable owner messengers. See the
  [messengers guide](docs/guides/messengers.md).

### Changed since 0.56

- `mama init` now sets up the local configuration in a terminal and stores tokens in `auth.env`;
  use `mama daemon`, `mama status`, and `mama stop` to manage the service.
- Source records keep their original content, revisions, and links to evidence. The agent reads
  saved work before answering, updates a board and wiki, sends scheduled reports, and carries
  applicable corrections into later conversations.
- File attachments sent to the owner arrive in `~/.mama/downloads/`; the agent can read that
  directory but cannot write there.
- Corrections are kept as guidance: lessons, preferences, constraints and workflows, each with a
  line saying when it applies. The agent sees the list when a session starts, reads an entry when it
  applies, and saves, revises or retires a workflow as you agree on it.
- A source change is handled in one turn. The agent continues from what it already knows: it updates
  the affected work item (the host attaches up to five open items that may be related), the board
  sections that item is in or leaves, and the topic's wiki page, then decides whether to notify you.
  It no longer re-reads all work and the whole board for every change. A chat answer that changes
  work updates the board the same way; only scheduled full reports rewrite the whole board.
- Your timezone is one setting. `mama init` asks for it (default: this machine's timezone), and you
  can change it by telling MAMA in chat. Report hours, times, deadlines and all-day events follow it.
- A source whose last collection failed is listed in reports with its error, so a failure is not
  read as "no change". An iCal booking that disappears from its feed before it ends is recorded as
  cancelled.
- Scheduled reports read the recent changes in every source, all open work by stage, and the next 14
  days of schedule, including several Google calendars, holiday calendars and iCal reservation feeds.
- The board header counts open, overdue and unassigned work, and each board section shows when it
  was last written.

### Removed

- Multi-agent and Conductor orchestration, the Code-Act execution layer, envelopes, and tier
  levels have been removed.
- Workorders and the trigger loop have been removed. Heartbeat and cron no longer act as owners
  of scheduled work; scheduled reports run through the owner session.
- The Cline backend and the old `mama setup`, `mama start`, `mama run`, `mama report`,
  `mama gateway`, and `mama connector` commands have been removed. The old JSON status option
  and `init` flags were also removed.
- The old API routes that drove assistant actions have been removed. The current local viewer
  exposes read-only pages for the board, work, memory, wiki, logs, and security events.

### Restored

- Security hardening was restored: terminal-only credential entry, separate credential storage,
  restricted agent file access, untrusted-source handling, and authenticated remote viewer access.
- The public MCP server again uses `mama-core` in-process and its own development-memory database.
- Source connectors were restored: Calendar, Gmail, Drive, Sheets, Notion, Obsidian, Discord, the
  Telegram source, iMessage, and Claude Code. Discord and Slack messengers were restored as
  selectable owner destinations.

### Breaking changes

- **Configuration:** old configuration is not carried forward. Back up the files, run `mama init`
  in a terminal to write the current `config.yaml` and `connectors.json`, then reconnect the sources.
- **Telegram token:** remove `telegram.token` from old configuration and enter the bot token at
  the `mama init` prompt. It is stored as `MAMA_TELEGRAM_TOKEN` in `~/.mama/auth.env`. Telegram
  source access uses the separate `MAMA_TELEGRAM_SOURCE_TOKEN`.
- **Connector tokens:** use `MAMA_CHATWORK_TOKEN`, `MAMA_SLACK_TOKEN`, `MAMA_TRELLO_KEY` and
  `MAMA_TRELLO_TOKEN`, `MAMA_NOTION_TOKEN`, and `MAMA_DISCORD_TOKEN` in `auth.env`. Google
  Calendar, Gmail, Drive, and Sheets use the logged-in `gws` command. Re-enter selected connector
  credentials through `mama init` or `mama secret set <NAME>`.
- **CLI:** replace `mama setup`, `mama start`, `mama run`, `mama report`, `mama gateway`, and
  `mama connector` commands with `mama init`, `mama daemon`, `mama status`, `mama stop`, and
  `mama secret`. `mama init` no longer accepts the old flags, and `mama status --json` is gone.
  See the [CLI reference](docs/reference/cli.md).
- **Downloads:** attachment downloads moved to `~/.mama/downloads/`. Copy a file into the
  workspace before editing it.
- **Reply ledger:** the daemon keeps delivery records for every messenger in
  `~/.mama/runtime/owner-message-ledger.json`. The old Telegram record file is not read, so a reply
  in flight during the upgrade is not resumed.
- **Report hours:** set them in `config.yaml` under `reports` (`full_report_hours`,
  `reminder_start_hour`, `reminder_end_hour`). `MAMA_TRIGGER_LOOP_FULL_REPORT_HOURS` in `start.sh`
  is no longer read.
- **Connector token names:** a connector's `auth.tokenName` must be a name `mama secret set`
  accepts: one of the listed MAMA secret names, or `MAMA_ICAL_URL_<NAME>` for an iCal feed.
- **Timezone:** 0.56 used Korea time everywhere. 0.57 uses the `timezone` setting, which defaults
  to this machine's timezone. On a machine set to another timezone, add `timezone: Asia/Seoul` (or
  tell MAMA in chat) to keep the old report hours.
- **report.publish:** the `basis_revision` input and the board freshness fields were removed; a call
  that still sends `basis_revision` is rejected as invalid input.
- **Database migrations:** migrations 096–098 drop the unused connector event full-text index,
  guard a native-input view against malformed historical JSON, and add `workflow` as a memory
  kind. Let MAMA apply these migrations; do not edit the database schema by hand.
- **mama-core 4.0:** old package subpaths for `config-loader`, `decision-tracker`, `db-adapter`,
  `agent-graph`, `context-compile`, `storage/*`, `edges/*`, and several `cases/*` and
  `connectors/*` modules were removed. Some former root exports are no longer public. Compare the
  3.2 and 4.0 `exports` maps, update imports to current public paths, and rebuild against 4.0 before
  upgrading.

### Known issues

- Fresh-machine onboarding has not been verified end to end. Source-provider logins and post-restart
  reads also still need live checks.
- Historical replay needs a separate Jev key; onboarding does not configure it. Historical
  backfill is available only through a script.
- The first live download-copy-deliver run and the one-turn source-change flow on a live change have
  not yet been observed.
- iCal recurring events (RRULE/EXDATE) are not expanded; only the first occurrence is read.
- If the first poll of a new calendar or iCal feed fails after saving and an event changes before the
  retry, the older version can arrive as one live change.
- Response time depends strongly on the model's reasoning effort: the same owner report took 291 s
  with `agent.effort: high` and 19 s with `medium` after the read changes. `medium` is recommended.
- A live correction has not yet confirmed that guidance changes the next related answer. Live
  connector coverage, full report delivery, and daemon restart recovery remain incomplete.

## mama-core [3.2.0] / mcp-server [2.2.0] / mama-os [0.56.0] - 2026-09-13

Connector polls and authenticated owner turns now create immutable observation versions and carry
their exact references through raw, context, case, graph, session, and model-run records. Identity
corrections are explicit agent-chosen gateway operations under signed principal, agent, scope, and
revision authority. Graph edges retain their original references and expose a separate current
identity projection.

## mama-core [3.1.0] / mcp-server [2.1.0] / mama-os [0.55.0] - 2026-09-13

Registry nodes and conservative aliases now give records explicit item and actor identity across
core, MCP, gateway, and retained HTTP save surfaces. The decision, embedding, scopes, events,
explicit relationships, item binding, and actors commit in one SQLite transaction. Tool traces
and owner-action receipts accept a real model run or a nonblank service operation origin, with
operation origin taking precedence during release and reconciliation.

## mama-core [3.0.0] / mcp-server [2.0.0] / mama-os [0.54.0] / plugin [2.0.0] - 2026-09-12

Removed the obsolete localhost embedding and browser-session runtime. Embeddings remain local and
in process through mama-core, the MCP server remains stdio-only, and MAMA OS keeps its operational
API on port 3847 for reports, source evidence, graph data, uploads, health, and runtime status.
Runtime status now awaits live health checks and reports gateway pass/fail state from the running
process. The plugin configuration command no longer advertises retired HTTP, WebSocket, or API
token controls for the stdio MCP child.

## mama-core [2.5.0] / mama-os [0.53.3] - 2026-09-12

Raw evidence storage now has one implementation in `mama-core`. Standalone collection, polling,
and raw readers consume that public source archive while retaining the existing raw database
schema, revision history, provenance, storage isolation, and close/reopen behavior.

## mama-os [0.53.2] - 2026-09-10

Three connector fixes measured on the live install: Chatwork polling that a second reader on
the same token had starved, a Calendar listing window that ran without bound, and a Kagemusha
bridge that read every mirrored platform regardless of what was declared.

### Fixed

- **Chatwork polls with `force=1`.** `force=0` returns only what the SERVER has not yet handed to
  the token, and that read cursor is shared by every reader of the token. With another poller on
  the same token at a 30 s cadence, this 5-minute poller saw about one message a day while the
  rooms carried about thirty. The connector now asks for the latest window regardless of read
  state and decides new-ness itself, with the `since` timestamp and the per-room last seen
  message id it already kept.
- **Calendar listing is bounded to now + 90 days, 250 events per page.** `singleEvents:true`
  without `timeMax` expanded recurring events to the end of their recurrence; since the paging
  cap landed on 2026-09-07 every poll exceeded it, threw, saved nothing, and left the cursor
  stuck for three days while the health surfaces stayed green. Events further out enter the
  window as time passes.

### Changed

- **A late answer reaches the channel that asked.** When the runner answers a request after
  that request's turn has ended, either in its own follow-up turn once a child it spawned
  finished, or after a task notification no tracked child claimed, the text used to go nowhere.
  Measured 2026-09-10 20:01 and 20:19 KST: the owner received "backgrounded", the CLI wrote the
  real answer four seconds later, and nothing delivered it. The request now carries a
  follow-up sink through the existing stream callbacks; the CLI wrapper hands the follow-up
  text to the request that spawned the child (or to the last request that asked, for an
  untracked notification), and the message router sends it back through the same gateway
  registry the reply used. Delegation itself is allowed again: the standing policy no longer
  tells a turn to end after spawning, and it no longer forbids a conversation from delegating.
  No separate delivery channel was added.
- **A child the CLI launched async is tracked even without `run_in_background`.** Measured
  2026-09-10 21:06 KST: the model omitted the flag, the CLI still answered "Async agent launched",
  the flag-gated tracker never registered the child, the run context was closed when the parent
  turn ended, and every `code_act` call the child made failed with
  `CODE_ACT_CONTEXT_UNAVAILABLE`; the owner then received a follow-up saying the sandbox was
  down. The launch result decides now: an async launch is tracked and holds the run context
  until the child finishes; a synchronous result drops the entry.
- **The `kagemusha_tasks` read tool is gone.** Kagemusha's task cards are the owner's personal
  work, derived from the same raw sources MAMA already reads; the tool described them as
  "READ-ONLY project-task truth" and the board brief told every turn to read them first. Measured
  2026-09-10 20:25 KST: an owner question opened with four `kagemusha_tasks` calls before any
  native read. The owner ruled the cards a cheat that hid MAMA's own ability. Task state now
  comes from the native ledger (`task_list`) and the evidence a transition rests on; the
  remaining Kagemusha reads (`kagemusha_overview`, `kagemusha_entities`, `kagemusha_messages`)
  stay for kakao/LINE conversations. The viewer's `/api/kagemusha/tasks` route is display-only
  and unchanged.
- **The Kagemusha bridge reads only the platforms its configured channel keys declare.**
  `kakao:<room>` admits kakao, `line:<room>` admits LINE, and task cards flow only when a
  `kagemusha-tasks:<room>` key exists. The Kagemusha DB mirrors slack, chatwork and telegram as
  well, which produced the same Slack channel twice (native and mirrored) and duplicate MAMA
  tasks from mirrored cards. An empty channel map keeps the previous behaviour of reading
  everything.

## mama-os [0.53.1] - 2026-09-10

### Fixed

- **A new Claude turn waits for a live background child.** The Claude process has one run
  context per context key, and the 0.53.0 adapter let the next turn supersede the lease a
  background `Agent` child was using. Measured right after release: two board orders on one
  session, the second child's `report_publish` was traced under the first order's run, the
  second order never verified, and a chat turn arriving in that window would have lent the
  unattended child its own send grant. The adapter now waits for the child (completion,
  autonomous-turn result, or process close) before taking the context, bounded by the same
  30-minute limit a delegated attempt already has, and logs when that bound is passed.

## mama-os [0.53.0] - 2026-09-10

Claude backend delegation becomes observable, a spawn receipt no longer kills scheduled work,
and the persona files are gone.

### Added

- **Claude native delegation events.** On the Claude backend an `Agent { run_in_background: true }`
  tool_use, its launch result, `system/task_started` and `task_notification`, the child's own
  events and the CLI's autonomous follow-up turn are mapped onto the same subagent events the Codex
  runner emits. The work-order consumer sees the hand-off, the delta board enters the `delegated`
  state on Claude, and the CLI's own turn carries the wake (no host stimulus, so no duplicate
  spawn). `supportsNativeSubagents` is true for the Claude adapter; owner subagent rules are
  backend-neutral with per-runtime mechanics appended.

### Fixed

- **A delegation spawn no longer blocks replay.** A confirmed `native_tool` receipt for the Claude
  `Agent` spawn under a reused occurrence (`workorder:board:full:repair`) made every later board
  order fail on arrival with "owner effect requires reconciliation before replay"; confirmed
  receipts are immutable, so users had no way out. Spawn tool names (Agent, Task, spawn_agent,
  send_input, resume_agent) are admissions, not effects: the native effect boundary does not record
  them, and both ledger predicates exclude already-written spawn rows by tool name (NULL-safe).
  Real native effects (shell, file writes) still block as before.

### Removed

- **Persona files.** The owner runtime no longer reads or seeds SOUL.md, IDENTITY.md, USER.md or
  `~/.mama/personas/*`; runtime readiness requires only config.yaml, and `mama init` writes none of
  them. The legacy multi-agent persona seeding runs only when `multi_agent.enabled` is set. The
  wiki agent's instructions live in code.

### Notes

- Verified live on Claude Sonnet 5: board delta #4818 (spawn observed → delegated → child published
  → autonomous turn → verified → done) and a delegated memory-curation turn ending in an explicit
  no-update verdict. Details in docs/development/intent-checks.md.

## mama-os [0.52.2] - 2026-09-10

Two defects surfaced by the owner's Telegram conversation on the Claude Sonnet 5 backend.

### Fixed

- **`tool_search` ranks instead of requiring every word.** Under the previous token-AND rule,
  "task update create" and "task query list" returned nothing although `task_update`, `task_create`
  and `task_list` were in the catalog; the agent concluded no task tools existed and built an owner
  report from Kagemusha's personal task data instead of the MAMA ledger. Scoring: +3 exact name
  segment, +2 name substring, +1 description or category; all-word matches first; catalog order as
  tiebreak. Cursors minted under the old alphabetical ordering are rejected (cursor version 2).
- **Invalid Telegram HTML degrades per span, not per message.** A tag cited as text ("(<b>, <i>
  등)"), an unclosed tag, an unknown tag, a rejected attribute, or forbidden nesting used to make the
  whole message literal, exposing every tag. Now only the offending span is escaped; open tags that
  wrap real content are auto-closed; entities inside escaped tags stay literal. The allowed subset is
  unchanged and Markdown is not converted.

### Notes

- Learning-loop evidence recorded in docs/development/intent-checks.md: two owner corrections on
  2026-09-10 (Telegram formatting; task_list as the system of record) were stored as procedures and
  applied in the next owner-facing report.

## mama-os [0.52.1] - 2026-09-10

Fixes found while running the owner runtime on the Claude Sonnet 5 backend.

### Fixed

- **Delegation text follows the runner's capability.** `IModelRunner.supportsNativeSubagents`
  (codex true; claude and cline false). Scheduled board/wiki/temporal contracts carry the
  "spawn a subagent" shape and the owner prompt carries the subagent rules only when the runner
  can spawn a subagent the host observes; the `delegated` work-order state cannot be entered
  otherwise. An omitted capability reads as incapable. The owner session policy fingerprint
  records the capability.
- **No tool-call commentary in the Telegram stream.** Text the model writes before a tool call
  is commentary; the live-edited message now shows the tool status instead. The final answer is
  unchanged.
- **`--effort` reaches Claude 5 models.** The model check matched only `claude-*-4-6`, and the
  Claude adapter never forwarded `agent.effort` to its process pool.
- **Code-act MCP entry repaired before spawning the Claude persona.** `~/.mama/mama-mcp-config.json`
  pointing at a missing server file left the persona without any gateway tool for the life of
  the process. The entry is now validated right before spawn: a dangling path is logged as an
  error and rewritten from the installed package; a failed repair throws instead of spawning a
  tool-less persona. Entries that point at an existing file are left alone.

### Tests

- Every standalone test now runs with `HOME` pointed at a per-run temp directory (a full test
  run had rewritten the live MCP config); a regression test fails if the isolation is missing.

### Notes

- On the Claude backend the persona runs with `--tools Agent`; children it spawns are not
  observable by the host, so delegation is never promised there.

## mama-os [0.52.0] - 2026-09-09

This release is the first one we consider usable by people other than the author. The owner
runtime no longer waits on its own background work, corrections stick, reports continue from
the accumulated record, and the dashboard renders again. Every item below was verified on a
live installation (see docs/development/intent-checks.md, entries dated 2026-09-08 and
2026-09-09) before being written here.

### Added

- **Corrections become procedures.** Owner corrections given in chat are stored with
  `procedure_update` as scoped, versioned procedures (new `operator_procedures` tables in
  `operator/triggers.db`; immutable revisions with the original instruction, reason, and
  evidence). `procedure_list` / `procedure_read` / `procedure_retire` / `procedure_observe`
  complete the set. Relevant procedures are offered to the agent as `procedure_hints` on the
  first turn of a thread (≤1,200 chars) and on later turns only when new or revised (≤600 chars),
  with per-thread memory so the same hint is not repeated. The console brief is corrected with
  `console_brief_update` `replace`/`retire` against an exact target and hash; the append form is
  retired. Guide: docs/guides/procedure-corrections.md.
- **Delegated background work.** Scheduled board, wiki, and temporal work orders are delegated to
  the model runtime's native subagents (Codex `spawn_agent`). The host observes the spawn through
  a dedicated `onSubagentStart` callback (Codex 0.153.x announces it only as `subAgentActivity`),
  records a `delegated` work-order state, verifies the child's durable writes against the
  attempt's own snapshot, times out after 30 minutes, and wakes the owner with the child's result
  (`[subagent] wake owner`). Each child gets its own model run (linked by `parent_model_run_id`),
  its own 1,800-second authority envelope, and the unattended tool projection. Orphaned child runs
  are failed at boot.
- **Board delta mode.** When a published board baseline exists, the scheduled board order runs in
  `delta` mode: the contract names the anchor (last publish time and basis revision) and the
  sources (`board_read`, `changes_read` since the anchor, changed task rows); raw connector reads
  are not part of the turn. A full rebuild happens only with no baseline, an unpublished board,
  or an explicit refresh. A verified delta run becomes the next baseline. Log lines:
  `[stage2] board delta enqueued` / `delta_verified`.
- **Prompt telemetry.** One line per turn: `[prompt] thread=… kind=… chars=… brief=sent|omitted
reminder=sent|omitted`, so prompt growth can be measured from daemon.log.
- `report_publish` now returns `warnings` (and the full contract once) when a slot uses none of
  the board's structural classes; the publish still succeeds. Daemon log: `[board] slot …
published without the board vocabulary`.
- Tests: `tests/agent/tool-registry-parity.test.ts` pins `report_publish` parity between the
  gateway registry and the code-act HostBridge registry and freezes the 61 tools whose
  descriptions still differ (todo).

### Changed

- **Fixed policy once, deltas per turn.** The composed owner policy is re-anchored through
  `thread/resume { baseInstructions }` for every owner lane instead of being replayed as a
  14-15K-char user-text reminder after each restart. The console brief is sent once per thread
  and again only when its hash changes. The owner-event header keeps only batch-specific text;
  its fixed completion contract moved into the standing `OWNER_RUNTIME_RULES`. Measured per-turn
  host text: owner-event 6.8K → 1K chars, scheduled 3.9K → 0.9K.
- **Subtraction of persona-era prompt material.** SOUL/IDENTITY/USER loading, persona scripts,
  the router's fixed "Be concise / Greet" text, the operating-discipline block, the learning
  prefix/observer modules, and the 7K-char scheduled-turn scripts are gone. Scheduled turns carry
  a two-sentence preamble, a short result contract, and the delegation shape. The workspace
  CLAUDE.md shrinks to workspace authority only (~300 chars). Owner rules are a 548-char block.
- **Report and dashboard assembled from the record.** The builtin skill `heartbeat-report`, whose
  keywords hijacked chat report requests into raw channel collection, is removed from the shipped
  templates (an existing `~/.mama/skills/heartbeat-report.md` must be deleted once by hand).
  Measured: a chat "full report" went from 268s / 36 tool calls (raw reads, two
  `context_compile`) to 54s / 10 calls (board_read, changes_read, task rows).
- **Board card vocabulary lives in the tool contract.** The slot shape and class vocabulary
  (`report-summary`, `report-card`, `report-section-title`, `report-table`, badges) are the
  `report_publish` description in both registries (single source
  `buildReportPublishToolContract()`), reached through `tool_describe` at publish time. Badges
  alone no longer count as using the vocabulary.
- **`tool_search` matches tokens.** Every whitespace-separated token must appear in name,
  description, or category; exact name matches rank first. Previously the whole query had to
  appear as one phrase, which returned nothing for 46% of multi-word queries in one day.
- **Code-Act contract states the exec-side `await` rule.** Inside the Codex exec tool,
  `tools.code_act(...)` returns a Promise; the previous "do not use await" wording (meant for the
  inner script) caused 51 un-awaited calls in one day, each a 1-2.5 minute stall.
- Owner policy no longer recommends `fork_turns: "none"` for subagents: a child spawned without
  the history fork loses the parent's host tools (measured on codex-cli 0.153.4).
- Scheduled and owner-event contracts no longer contain the "do not describe what another agent
  should do" clause, which argued against delegation.
- Unattended turns block gateway `Bash` and `Write` by name (`UNATTENDED_BLOCKED_TOOLS`); only
  the owner's 1:1 chat turn holds them.
- Board attempts with neither an obligated trace nor an exact-scope no-update receipt fail as
  `no-durable-result` instead of completing. Work-order verification queries are bound to the
  attempt (sibling orders can no longer satisfy them).
- `console_brief_update` `append` is refused with a pointer to `procedure_update`.
- The recovery journal render is bounded (4 entries, 400-char responses). Boot no longer forces
  work orders; the board decision logs its reason (`[stage2] board full enqueued: <reason>`).
- Telegram formatting rules are part of the session policy rather than repeated per report.

### Fixed

- **Restart no longer poisons occurrences.** An interrupted run left a `native_run|unknown` row in
  the owner action ledger, and `hasUnsafeReplayEffects` treated that admission marker as an
  unproven effect, blocking every replay of the occurrence (the report leg died after a restart;
  six owner-event batches had been killed the same way). The admission marker alone never blocks
  replay; real effect rows still do.
- **Consumer wedge after a delegated order.** The ledger-managed `delegated_at` payload key was
  re-validated with the enqueue validator on stored rows, so a delegated-and-done board order sat
  in the unresolved set and the serial consumer drained nothing. Stored rows are now read through
  `publisherPayloadOfStoredWorkOrder`; enqueue still rejects ledger keys.
- `[experience] fresh=` was false on a new thread; hints now treat a new or resumed-after-restart
  thread as fresh.
- A correction answered with "applied" and zero tool calls; the standing rules now state that an
  owner correction is stored with `procedure_update` in the turn it arrives, and a completion
  claim without a durable write is logged as `[evidence] completion claim without a durable write`.
- Codex reasoning effort is configured by `agent.effort` in `~/.mama/config.yaml`; the managed
  `~/.mama/.codex/config.toml` is regenerated at launch and must not be edited directly. The
  default stays `high`.

### Removed

- `learning-context.ts`, `learning-read.ts`, `learning-markers.ts`, `turn-observer.ts` and their
  tests; `appendConsoleBriefLesson`; boot-forced work orders; the `heartbeat-report` template.

### Documentation

- README rewritten as a technical manual; the GitHub Pages landing mirrors it; `docs/index.md` drops the v0.39.5 status text. New:
  docs/guides/procedure-corrections.md, docs/development/one-mama-learning-anchor.md,
  docs/development/2026-09-08-one-mama-autonomy-audit.md. Root `INTENT.md` and the intent
  check workflow (docs/development/intent-workflow.md, intent-checks.md) are the release gate.

### Upgrade notes

- Delete `~/.mama/skills/heartbeat-report.md` once; the sync no longer recreates it.
- Existing `~/.mama/CLAUDE.md` persona text is no longer loaded; operating rules belong in
  procedures (`procedure_update`) and the console brief.
- Reasoning effort: set `agent.effort` in `~/.mama/config.yaml` (`low|medium|high|xhigh|max`).
- Dashboard slots published before this release may render as plain text until the next
  publish uses the board vocabulary.

## mama-core [2.4.1] - 2026-09-09

### Added

- `listToolTraces` and `readToolTrace`: scoped, cursor-paged tool-trace reads for evidence and
  diagnostics. Migration 068 adds `diagnostic_json`, `evidence_json`, `catalog_revision`,
  `owner_scope`, `project_id`, `channel_id` to `tool_traces` with scope/recency indexes.

### Fixed

- Migration runner reconciles 068 idempotently on databases where the runtime MetricsStore had
  already added `project_id`/`channel_id`, and repairs databases stamped 68 by the former
  duplicate-column skip, instead of rolling the new columns back.

## mama-os [0.51.2] - 2026-09-08

### Fixed

- Board maintenance now recognizes successfully saved analysis without requiring the agent to rewrite the host-managed task pipeline. This prevents an unnecessary follow-up repair after completed work while retaining checks for partial, failed, or unrelated execution results.

## mama-os [0.51.1] - 2026-09-08

### Fixed

- Board refresh can resume after a confirmed atomic task creation without weakening the replay block for shell/native or unsettled effects.
- Telegram owner replies and reports render supported HTML as native text entities, including streamed and multipart answers. Styling rejection preserves the text, and legacy pending deliveries retain their original chunk boundaries after upgrades.
- The formatting guide is part of the shared owner session policy instead of repeated report prompts.

Existing installations with historical plain-text-only owner instructions should update those local instructions to permit the Telegram HTML subset. The owner-confirmed local report rendered five bold headings; its roughly 166-second response is a single observation, not a percentile guarantee.

## mama-core [2.4.0] - 2026-09-08

### Added

- `getRawHistory` returns a connector-scoped, chronological, cursor-paged change history for one
  entity, under the same connector/scope visibility as raw search. `connector_event_index` gains a
  `source_entity_id` column (migration 067, additive and backfilled) to make revisions queryable
  by entity.

## mama-os [0.51.0] - 2026-09-08

### Added

- Raw change-history read path: `GET /api/agent/raw/:rawId/revisions` exposes an entity's stored
  revisions beside search/detail/window, with the same worker-envelope visibility.

### Changed

- `RawStore.save` distinguishes real change from re-delivery/re-observation: a re-listed immutable
  version and an `observedAt`-only re-poll no longer create new revisions, while a genuine
  A→B→A is preserved and last-seen is still advanced.

### Fixed

- `schedule_upcoming` contains a bad all-day calendar row to that row instead of aborting the whole
  read and clearing the schedule DB.
- The calendar connector shell-escapes the `gws --params` argument so an upstream value cannot
  inject a command. Recovered report logging reports the actual digest/full mode.

## mama-os [0.50.0] - 2026-09-07

### Changed

- The authenticated owner can create finite tasks, select source evidence, and perform ordinary
  work from chat, events, reports, and scheduled turns under the same current grants.
- External task candidates can be discovered and applied from the active owner run without a
  separate Board job, while preserving revision checks and existing binding receipts.
- Task creation uses a stable `creation_key` within each occurrence to prevent duplicate tasks
  on retries and reject changes to an already-used creation intent.

### Fixed

- Board task facts refresh from the ledger on changes and reads. Authored analysis retains its
  timestamp and shows whether its task basis is current, stale, or unknown.
- Cross-channel review evidence retains its verified source through later Temporal checks.
  Additional corroboration remains limited to the owner's current exact channel grants.
- Telegram messages and captions preserve formatting entities, UTF-16 offsets, and original
  text through owner input and bounded recovery.
- Interrupted shell, native-tool, and outbound effects retain durable receipts or an explicit
  uncertain state. Uncertain occurrences stop automatic replay instead of duplicating effects.
- Wiki reads work outside a scheduled Wiki job while retaining configured-vault containment
  and scheduled publication version/range checks.

## mama-os [0.49.3] - 2026-09-07

### Fixed

- Default owner turns now include native-subagent guidance even without a per-call system prompt
  or Code-Act mode. A background-first Claude owner session receives the same standing policy
  as an interactive owner turn; compatible sessions still avoid historical replay.

## mama-os [0.49.2] - 2026-09-07

### Fixed

- Owner event turns no longer rebuild and inject prior same-channel observations, outcomes or
  delivered notification bodies into the continuing owner conversation. Current deltas, matched
  procedures and effect identities remain turn input; actual session replacement uses only the
  shared bounded owner recovery journal. Historical inbox records remain available for audit.
- Recovery is now triggered by actual backend missing/mismatched state, rather than a fresh
  in-memory session pool. Compatible daemon restarts restore policy without replaying the
  journal; Claude, Codex and Cline background replacements and retries still recover it once.
- Standing owner guidance prefers bounded native-subagent context and no history fork when
  sufficient, while keeping task selection, delegation and final judgment with MAMA.
- The streaming idle-timeout regression test uses a virtual parent clock with real subprocess
  output, preserving timeout-refresh coverage without a 45ms CI scheduling race.

## mama-os [0.49.1] - 2026-09-07

### Fixed

- Owner messages now join the shared priority queue immediately while reports or maintenance
  are running. The runtime acquires the session when execution begins, avoiding the router's
  separate five-minute polling wait and preserving priority over queued background work.
- Owner stimuli issue their execution envelope after session and global queue admission, so
  waiting behind another turn does not consume their authority lifetime. Issuance failure
  prevents the model call; the existing scoped grants and effect receipts remain enforced.
- The boot client forwards durable-session and recovery-journal capabilities to MessageRouter,
  avoiding duplicate history preparation when a persisted owner thread survives daemon restart.
- Owner policy fingerprints use the effective model. An omitted background model and an
  explicitly identical Telegram model no longer replace the same owner thread on channel changes.
- Task overview and item queries accept matching due buckets for missing, overdue, upcoming and
  closed work. Date-only deadlines keep their calendar semantics, and cursor pages preserve the
  same temporal observation time. MAMA can narrow its evidence without repeatedly reading the
  entire board; no automatic report tool-count cutoff is added.

## mama-os [0.49.0] - 2026-09-06

### Changed

- Authenticated owner messages, reports, connector events, workorders, cron, heartbeat, and
  trigger maintenance now share one durable `owner:runtime` subject and priority queue. Channel
  IDs select reply and authority context without creating another agent.
- MAMA performs ordinary work directly and may invoke the selected model runtime's native
  subagents for bounded parallel work. The host `delegate` and `report_request` relays, separate
  report/worker personas, and automatic post-turn memory agent were removed.
- Owner context is loaded progressively. Compatible sessions receive no history reinjection;
  actual thread loss restores only eight bounded successful stimuli through the normal prompt
  budget and an explicit untrusted-data boundary.

### Fixed

- Scheduled work can no longer initialize the shared owner thread with a worker or cron identity.
  Per-turn envelopes narrow current effects while the stable owner role/model policy preserves
  conversation continuity across Telegram, Slack, Discord, and Chatwork.
- Report bodies are no longer copied into the next owner prompt. Confirmed report delivery is
  immediately recorded as known by the composing owner runtime while exact reservation, retry,
  and transport receipts remain durable.
- Corrupt recovery journals are quarantined instead of overwritten, and journal commit failures
  propagate through chat, report, and maintenance result boundaries.
- Legacy unreceipted model-and-send HTTP endpoints now return `410 Gone` instead of generating and
  sending duplicate-prone Discord output.

## mama-os [0.48.4] - 2026-09-06

### Fixed

- `wiki_publish` now declares every supported provenance kind, including `os_task` and legacy
  messages, and directs untyped identifiers to `sourceIds`. Common model aliases `task` and
  `message` are normalized at the host boundary so a valid page does not trigger a full source
  reread merely to correct provenance syntax.

## mama-os [0.48.3] - 2026-09-06

### Fixed

- Scheduled wiki runs now read only the configured MAMA wiki root through a bounded `wiki_read`
  primitive and publish all changes through the configured-root `wiki_publish` path. Exact daily
  paths and content versions are host-enforced, so another date, vault, stale page, or generic
  Obsidian write cannot be accepted.
- Obsidian's global `vault=` selector now precedes the command and is verified once against the
  configured canonical path. Model input cannot override the target vault.
- A wiki work order reaches `done` only after a run-bound `wiki_publish`, or an exact
  `contract_no_update` receipt after connector, task, daily, and Home reads all complete. A read
  call alone no longer counts as proof of a write.
- Wiki task ranges are injected by the host, including cursor pages, and contradictory model
  parameters still fail closed. Wiki payloads advertise only the public connector scope actually
  present in the execution envelope.

## mama-os [0.48.2] - 2026-09-06

### Fixed

- Wiki task movement now uses the same half-open range as connector evidence. The host supplies
  exact RFC 3339 `updated_since` and `updated_before` values bound to `range.start_ms` and
  `range.end_ms`; backfills no longer read every task updated after the historical date.
- Missing upper bounds are treated as legacy input and cannot read sources or publish. Task-list
  cursors bind the upper bound with the rest of the query, preventing mixed-range continuation.

## mama-os [0.48.1] - 2026-09-06

### Fixed

- One MAMA wiki work orders again receive the complete daily-history and lesson contract. The host
  supplies an explicit owner date, bounded source range, RFC 3339 task boundary, authorized
  connectors, source watermark, and no-update scope instead of letting the worker infer them from
  a batch ID or a MAMA-heavy recent-decision window.
- Wiki continuity now tracks connector observations, native owner-task movement, and memory
  changes. Boot, event, and hourly triggers coalesce the same source snapshot, while authenticated
  manual runs can backfill a strict past owner date and report enqueue failures honestly.
- Daily pages use their exact `daily/YYYY-MM-DD.md` path. Fuzzy lesson/entity title matching can no
  longer overwrite a different date's journal file.
- Records and tasks are separated at the host boundary. Unattended connector and Board turns can
  no longer create native tasks, and owner-created tasks require a concrete completion criterion.
  Existing rows can be reclassified from explicit completion evidence, completed-with-no-issue,
  record, memory, or reopened while preserving the reason and revision history.
- Board maintenance starts from an overview and processes one ten-row page of active legacy rows.
  Genuine tasks gain completion criteria; non-tasks and expired issue-free work leave the active
  board without loading every task into one model turn. The host binds each run to those exact
  task IDs and revisions; owner-event reclassification is bound to its causal source channel.

## mama-os [0.48.0] - 2026-09-06

### Changed

- Agents discover authorized gateway tools and request selected contracts instead of receiving
  the full tool catalog in every system prompt. Known tools remain directly callable.
- `task_list` now defaults to a 25-item page, with explicit overview and detail views, complete
  pagination metadata, scoped cursors, and separately preserved date-only and exact deadlines.
- `board_read` returns slot descriptors by default. Selected text/HTML, Trello card sections,
  and long messages support explicit continuation instead of silently dropping their tails.
- Trello board/list overviews, card pages, and search expose coverage and snapshot-bound cursors;
  message reads support scoped keyset pages and selected-message content.

### Fixed

- Code-Act model results carry business values once while preserving trusted execution evidence
  and fencing external content. Null values survive the sandbox boundary.
- Reader continuations reject stale content and changed queries; implicit message date windows
  remain stable across pages. Task overview/page reads use a consistent SQLite read transaction.
- Report text extraction uses a non-executing HTML parser, preserving visible text and block
  boundaries. Direct Trello detail reads verify configured-board membership before disclosure.
- Trello snapshot reuse and cursor continuations revalidate the current connector credentials and
  configured-board scope before returning cached fields.

## mama-os [0.47.1] - 2026-09-05

### Fixed

- Code-Act now states its synchronous-script grammar consistently in native tool metadata,
  the code parameter, system instructions, and MCP discovery. Parse-time `SyntaxError` results
  retain the original error and include a valid script example. Guest async/Promise
  execution is not added.
- `task_update` refuses unsupported fields before any mutation or receipt. A misspelled input
  such as `latestEvent` can no longer silently succeed while leaving the old reason intact;
  errors identify the supported fields and the canonical input name `latest_event`.

## mama-os [0.47.0] - 2026-09-05

### Fixed

- Owner chat and scheduled Board prompts now allow the live Trello readers already present in
  their tool grants and let the agent judge native task state from evidence. They distinguish
  live card data from polled `context_compile` evidence, describe revision/reason and candidate
  update requirements, and route Board questions to the decisions slot without adding send
  permission. Existing owner sessions rotate to the updated policy on their next turn.
- `task_temporal_reconcile` now advertises outcome-specific Code-Act input types. Resolved
  results require a status or deadline field, no-update results require their evidence summary,
  and deferred results require their next check. The existing validator, source binding and
  revision checks remain unchanged.

### Changed

- Fresh owner-event turns now receive a bounded view of prior same-channel handling from the
  existing journal and effect receipts. Historical records remain untrusted, and prior Telegram
  text is shown only for the current owner target with a confirmed receipt. No new persistence
  table or growing provider transcript is added.
- Event instructions distinguish quiet no-update handling from useful owner notifications;
  routine observations do not require a task, memory write, or Telegram message merely to finish
  the turn. Existing delivery identity and retry recovery remain in place.

## mama-os [0.46.0] - 2026-09-04

### Removed

- **Sight bounds, step 1 of the Kagemusha-baseline constraint removal**
  (`docs/superpowers/plans/2026-09-04-kagemusha-baseline-constraint-removal.md`). The owner's
  verdict on 2026-09-04: no turn ever saw the whole board, so no turn could curate it. Removed:
  the `task_list` 50-default/200-cap and the "a bounded projection must not page" contract in
  all three tool descriptions, so `list()` emits no `LIMIT` at all without a caller limit;
  the report packet's `MAX_TASKS` bound (0.40.0), so it pages until the cursor is null and no
  validator counts rows; the pipeline slot's row cap (removed, not raised); the board turn's
  "read Trello only through context_compile"
  and its judgment-substituting rules (never create from absence, never copy Trello status),
  replaced by one paragraph: read the whole board, compare against live sources, decide, ask
  the owner what you cannot decide; and the event packet's "do not re-read what it already
  shows", replaced by "a starting point, not the board". No completion rule is added; rules
  grow from owner corrections. Two byte ceilings remain with a named cause (one prompt's
  context window; the viewer's SSE payload) and were raised from 96 KB / 64 KB to 512 KB:
  the review of #258 found both silently trimming or dropping the whole-board output.

## mama-os [0.45.0] - 2026-09-04

### Fixed

- **Board slots lost their line breaks (0.41.0).** The viewer renders the briefing,
  action-required and decisions slots as HTML. Until 0.40.0 the report path injected the slot
  HTML vocabulary; the board worker then relied on the per-kind board brief, and One MAMA
  (0.41.0) replaced that brief with a host-authored turn section that did not carry the
  vocabulary. The board turn wrote plain text whose newlines collapsed into spaces. The board
  turn section now states that each slot is an HTML fragment and lists the class vocabulary;
  a test pins it to the board kind only. Found by the owner on Telegram on 2026-09-04.
- **The run token budget counted codex cache reads twice and is now off by default.** Codex
  reports input tokens inclusive of cached tokens; the loop added cache reads again, so a 2.8M
  wiki turn read as 5.5M and the owner's own chat turn as 3.65M, and the 3,000,000 default
  stopped both within fifteen minutes of the 0.44.0 install. The count is backend-aware now
  (Anthropic reports cache reads outside input; codex inside). The earlier 4.28M "pathology"
  was a doubled number too, so no run the budget would have caught has been observed:
  `agent.run_token_budget` defaults to 0 (off) until a named runaway exists.
- **The chat shell no longer blocks inline interpreters.** `python -c`, `node -e`, `bash -c`
  and the like were on the Bash guard's dangerous-pattern list as code-injection insurance.
  They are what the owner chat shell exists for, and no unattended turn holds Bash, so the
  entries are removed; setuid, chown, pipe-to-shell, netcat listeners, /dev/tcp and mkfifo
  stay. Found by the owner's first shell request on 2026-09-04.

## mama-os [0.44.0] - 2026-09-04

### Changed

- **The owner's chat turn has hands.** `Bash` and `Write` are in the owner console grant for
  the owner's own 1:1 chat turn: the existing gateway executor runs them with the workspace as
  cwd, the destructive-command guard and a 60s timeout, on the claude and codex backends alike
  (tier-1 Code-Act injects them). Every unattended turn (owner-event, board, wiki, curation,
  recheck, self-check) blocks both by name, because there connector text would become a
  command. Cline's native `run_commands`/`apply_patch`/`editor` stay disallowed whatever the
  gateway grants: they bypass the guard. This reverses the 2026-07-16 "no native tools for the
  main persona" rule for the chat turn only, on the owner's 2026-09-04 decision that an agent
  that cannot run a command to make a file is not an operator.

### Fixed

- **The run token budget stopped every codex run after its first turn (0.43.0).** A codex
  turn is a whole agentic loop of model calls, and a normal board run counts ~2.0M tokens
  (cache reads dominate) inside that one turn, so the 400000 default tripped after turn one
  and the consumer completed the order on the partial response because the client wrapper
  dropped `stoppedBy`. Now the budget is enforced INSIDE the codex turn on every usage event
  (the turn is interrupted when it crosses), the wrapper forwards `stoppedBy` so work orders
  are retried, and the default is 3000000 (live measurement: normal board run ~2.0M, the
  pathology 4.28M). Installed mitigation until this ships: `agent.run_token_budget: 0`.
  Review (#254) then found the in-turn enforcement never reached the codex turn because
  neither `agent.prompt()` call passed the budget; both do now, a source pin guards it, and
  the interrupted turn's usage is counted instead of reported as zero.
- **The daily self-check re-enqueued every minute after each completion (0.43.0).** A terminal
  work order frees its idempotency slot (the unique index excludes terminal rows), so the
  publisher's minute tick inserted a fresh order as soon as the previous one finished: 8
  self-check runs in 26 minutes live. The publisher now checks the day's key regardless of
  status.

## mama-os [0.43.0] / mama-core [2.3.0] - 2026-09-04

One MAMA, Phase 3 (capabilities and self-diagnosis). The agent can make a file the owner
receives, sees its own failures as evidence in every packet, files repair requests for code
defects from a daily self-check turn, and stops a run that crosses its token budget with a
receipt. mama-core 2.3.0 carries migration 066 (`awareness_operational_issues`).

### Added

- **`file_export`: the agent can make a file the owner receives.** `file_export({format: csv|md,
name, columns?, rows?, content?})` writes under the private workspace exports folder only,
  never overwrites, escapes csv and neutralises formula-leading cells, and returns the path,
  bytes and sha256; the executor records a `file_export` effect with the run's cause, and the
  path passes the outbound guard so `telegram_send(file_path)` delivers it. The effect ledger's
  closed kind and target sets are widened by an in-place table rebuild that preserves rows,
  ids, triggers and indices.
- **Failures are first-class evidence.** Gateway tool failures (raw text captured before the
  model-facing sanitizer), envelope scope mismatches, dead owner-event batches and ledger
  stagnation (deltas arriving for 24h with no owner task created) are recorded in
  `awareness_operational_issues` (migration 066; an installed table gains `occurrences` at
  boot), aggregated by surface and signature, with the error text secret-scanned and stored
  redacted or bounded. Every report and channel packet carries the open issues, highest
  severity first, so the agent sees what is broken before it judges.
- **The agent asks for its own repair.** A daily `self-check` turn (one per local day,
  idempotent on the date) receives the open issues and triages each: a code defect becomes
  `repair_request({issue_id, title, symptom, impact, evidence, reproduction, attempted})`,
  which writes one markdown bundle under `~/.mama/repairs/` (outside the private workspace,
  so no send or upload tool can move it; ids and a log window only, never log text; every
  model-authored field redacted), records a `repair_request` effect, marks the issue
  `repair_requested` and notifies the owner in one line; a quiet signature is closed with
  `issue_close({issue_id, reason})`. The turn holds no ledger, memory, board, wiki or send
  tool; a source-text test pins that the repair path never spawns, signals or restarts.
- **A run stops on its token budget with a receipt.** `agent.run_token_budget` (default
  400000, counted as input + output + cache creation + cache reads across a run; distinct from
  the daily `token_budget`) stops the loop after the turn that crosses it, returns the partial
  response with `stoppedBy: 'budget'`, and the host records a `run_budget_stop` effect and a
  `budget` operational issue. An owner-event batch stopped this way stays retryable with a
  named reason; one completed by a ledger change before the stop still completes.

## mama-os [0.42.0] - 2026-09-04

One MAMA, Phase 2 (learning loop). Conversation now changes operations: what the owner
corrects or rules in chat reaches the next event, scheduled and chat turn as injected policy
and lessons. Workflow contracts (Kagemusha's trigger-to-procedure runtime) are deferred until
an owner instruction is measured that policy injection could not carry.

### Added

- **Owner policy and lessons reach every turn.** `policy:` memory rows (rules in force for the
  turn's project or channel) render unconditionally, `lesson:` rows (corrections bound to the
  turn's channel) render ranked and bounded, into a `<policy>`/`<lessons>` block appended after
  the operating brief on event, scheduled and owner chat turns. Rendered values are
  markup-escaped and lines are budgeted before assembly, so stored text can neither forge nor
  truncate a block. Reads go through one capped reader (newest 200 rows) and each turn logs a
  `[learning] turn=... policyIds=[...] lessonIds=[...]` audit line.
- **Owner corrections and rules become lessons and policies.** After a committed owner chat
  reply, the host classifies the owner's message with a marker vocabulary (English defaults in
  source; the owner's language in `~/.mama/operator/locale.json` under `learningMarkers`): a
  durable rule plus a topic noun becomes a `policy:<noun>-<hash>` row (kind decision), a
  correction becomes a `lesson:<noun>-<hash>` row (kind lesson), a one-off veto ("this time")
  blocks both. The topic hash is stable per channel and normalized text, so a repeated
  instruction is one row. A rule is written project-wide (no channel scope) so event and
  scheduled turns read it; a correction stays bound to the channel it was given in. The host is
  the only writer: `mama_save` and the `/graph/ingest` `topicPrefix` refuse `policy:`/`lesson:`
  topics (`learning_topic_refused`), so neither an agent nor an API caller can grant standing
  instructions. One scan per turn feeds both blocks (the truth query has no LIMIT; the 200-row
  cap bounds the prompt, not the scan).

## mama-os [0.41.0] - 2026-09-04

One MAMA, Phase 1 (Tasks 1-3). The owner-event turn - the run that judges every connector
delta - may now change the owner ledger, and only a ledger change completes it. This is the
spec's Phase 0 gate: it is installed alone first, and the owner-event lane is observed for
`task_create`/`task_update` receipts before any lane is collapsed.

### Changed

- **Event turns may change the ledger and memory.** `task_create`, `task_update`, `mama_save`
  and `mama_update` reach the owner-event turn. Blocking them since v0.37.0 is what left the
  owner ledger without one agent-authored task from 2026-08-19 on while 362 Telegram lines went
  out. Every remaining block entry names its reason in source: administration (`member_*`),
  `console_brief_update` (untrusted-content-driven turns must not rewrite the operating brief),
  `report_request` (a second judgment surface), the `workorder_*` tools (delegation no longer
  completes a batch), and `obsidian` / `drive_translate_conti` (neither is receipted where the
  crash-recovery resolver can see it, so a retry would repeat the side effect).
- **Completion is a ledger change, never a notification.** A batch completes on a successful
  `task_*`, `mama_*`, or `drive_upload` result; a `telegram_send` alone is a retry with the
  reason `notification without a ledger change`, unless the message the turn actually SENT
  begins with `[decision]`, the marker for a question only the owner can answer (read from the
  successful `telegram_send` input, never from the model's prose). An accepted
  `workorder_request` no longer counts as anything. The crash-recovery receipt mirrors the
  rule: a task or memory write that named the batch's events as its cause (`evidence_effects`,
  bounded to the batch's own lifetime; `mama_save`/`mama_update` now record a `memory_write`
  receipt) or a confirmed Drive upload is a receipt, so a task or decision created before a
  transport error is not created again; a confirmed Telegram line is not (the effect ledger's per-batch action keys
  make the retry safe from a second send); a persisted Board acceptance is no longer a receipt.
  A send-only completion behind `[decision]` is ACKed with a host-written
  `unresolved_reason=owner_decision_requested` on the inbox row, so the escape hatch is counted
  rather than self-graded.
- **Event turns start from a host-compiled channel packet.** The same `OwnerReportContextV1`
  the full report uses is compiled per batch under the event turn's own read scope, narrowed
  to the batch connector plus every `in_progress`/`review` task, and appended after the delta.
  When the ledger-wide recency bound leaves the channel with no rows, the packet says so in a
  caveat and allows `task_list` for that channel instead of inviting a duplicate task.
  The envelope and the packet are built from ONE read-scope expression, so the run can never
  read under a principal its envelope does not hold. A packet compile failure is logged and
  the turn proceeds on the delta alone.

- **One agent policy for every scheduled turn.** Board, wiki, curation and recheck turns run
  as the same `owner_console` principal the chat and event turns use, with one operating brief
  (the console brief) plus a short host-authored turn-kind section. The four hand-written
  per-lane personas, their `workorder-*` principals and the per-kind brief files
  (`~/.mama/briefs/brief-<kind>.md`) are deleted; reading under a principal the envelope did
  not hold is what made the Board lane fail the envelope scope audit daily. The grant is
  projected by the host from data, not prose: the owner console grant plus each turn's
  artifact tools (`report_publish`, `wiki_publish`, `task_temporal_reconcile`), minus
  administration, minus deliverable, Drive, member and file-read tools on every unattended
  turn, minus a per-kind block list (a board turn cannot create tasks, notify, upload, or touch
  memory and wiki; a recheck turn can only file its receipt). The role config is owner-editable,
  so a shape rule blocks every `*_send`/`*_upload` tool on unattended turns regardless of what
  the config lists, and a test pins the exact default grant of every turn kind. The board turn
  keeps `task_create` for reconcile mode (its action verifier expects it) and loses `obsidian`
  and memory writes, which belong to the wiki and curation turns. Scheduled-turn prompts carry
  a preamble overriding the brief's chat-only instructions (`console_brief_update`, asking the
  owner).

- **The board pipeline slot is rendered by the host.** Before every board turn the host
  publishes the pipeline from the ledger's own deadline-first page (twelve rows, D-day,
  assignee, connector name, coverage line; no internal or channel ids) through the same
  publisher `report_publish` uses, and the turn writes only the three judgment slots. The
  model no longer re-types a table the system already knows, and a render failure fails the
  order loudly instead of letting the model fill the slot from memory.

### Removed

- **Delegation is gone from the tool surface.** `workorder_request` and `workorder_status` are
  deleted from the registry, the executor, the Code-Act bridge, the default owner-console
  grant, the chat persona and the seeded brief, together with the owner-event Board intent
  ledger they fed (`owner-event-board-refresh`). Since 2026-08-19 this path produced 224 Board
  full rebuilds and nothing else. The host-owned Board repair gate and its scheduled full and
  reconcile runs are unchanged; the boot repair now runs through the same delta-gated path as
  every later one.

### Fixed

- **The daily board-lane `context_compile` rejection.** The scope check keys on memory scopes,
  not on the principal: a board reconcile run named the channel it was judging while its
  envelope carried only the synthetic worker channel, so the compile threw
  `worker_envelope_scope_denied` and the run failed. The reconcile envelope now carries the
  judged channel's memory scope, and the board turn is told to omit `scopes` (the host binds
  them). Installed proof: one board reconcile run without the `[envelope] scope mismatch`
  warn; recorded in the parity doc.

### Notes for existing installs

- An edited console brief (`~/.mama/operator/console-brief.md`) is never auto-upgraded: remove
  any line that tells the agent to use `workorder_status` or `workorder_request` by hand.
- The `owner_event_board_refresh*` tables stay in `~/.mama/operator/triggers.db` as inert data;
  nothing reads or writes them any more.
- `~/.mama/briefs/brief-*.md` are no longer read. Owner edits that belonged in them go into the
  console brief (`console_brief_update` from chat, or the file directly).

## mama-os [0.40.0] / mama-core [2.2.3] - 2026-09-03

### Changed

- **Owner full reports are composed from one host-authored evidence packet in one model turn.**
  The scheduled and on-demand full report no longer sends the model to rediscover state through
  `task_list`, `changes_read`, `mama_recall`, and Trello reads. The host compiles current claims,
  the revisioned task ledger, one live Trello snapshot with exact task-to-card correlation, the
  effect ledger, and the bounded message window into `OwnerReportContextV1`, binds its canonical
  bytes and SHA-256 to the pending request before model admission, and delivers through the
  existing receipt chain. Offline replay of two delivered windows: 0 gather calls instead of
  14-28, about 52K tokens instead of 273K-759K, zero internal ids in owner text, and every
  incomplete source named with its reason. The owner judged the packet report more useful in a
  blinded pairwise comparison of both windows.
- **`decisions.status` is the only current memory authority.** Bootstrap and recall read current
  claims from `decisions` plus scope bindings; `memory_truth` stays as an inert compatibility
  table with no runtime reader or writer, so a superseded decision can no longer surface as
  current through a stale projection (MAMA Core 2.2.3).
- **Task lifecycle judgment is semantic and evidence-bound.** Verified submission moves work to
  `review` with a host-derived 14-day due time anchored to the exact source event; explicit
  acceptance or an exactly correlated live Trello card in a terminal list may complete; later
  same-scope feedback reopens. A partial or truncated Trello snapshot forbids only absence-based
  inference. Board lifecycle updates carry the revision the model read and fail on a newer row.
- **The report packet ranks the bounded task set by recency and carries deadlines.** With 264
  open tasks against a 50-row bound, deadline-first ranking had displaced every task updated in
  the last week; recency ranking keeps current work visible and the disclosed total honest.

### Fixed

- **Raw event, run, and chat-room identifiers no longer reach the model-visible packet** from
  Board-written `latest_event` prose or curated claim summaries.
- **Report composition cannot silently fall back to the retired self-gather path.** A missing or
  non-canonical packet fails the report before delivery instead of producing a window-only text.
- **Codex app-server timeout tests give process spawn a real budget**, so the suite no longer
  fails on a loaded host before the behavior under test runs.

## mama-os [0.39.5] / mama-core [2.2.2] - 2026-08-28

### Added

- **First-run setup now teaches itself through the CLI and an install-agent contract.** Bare
  `mama`, `mama --help`, and `mama status` guide the next missing action without opening a browser
  wizard. Operators can configure Telegram without exposing the token in argv, confirm a detected
  owner as the trust anchor, authenticate a non-messenger work source, and request the first report.
- **Confirmed first value and delegated work now carry durable evidence.** A successful report
  delivery records a recoverable first-report marker, while workorders stamp bounded brief hashes
  so later execution can identify the exact instructions it received.

### Changed

- **Source readiness means authenticated access, not an enabled flag.** Status performs one bounded
  `authenticate()` probe per enabled source connector and never polls for data. Telegram remains the
  messenger and owner trust anchor; source setup is a separate onboarding requirement.
- **Prompt-injection observability stays bounded and advisory.** Invisible Unicode and suspicious
  instruction patterns are coalesced into digest-only audit evidence without adding another model
  gate or changing the current execution policy.

### Fixed

- **Concurrent truth projection cannot reactivate a superseded decision.** MAMA Core 2.2.2 commits
  the new projection and the old decision status atomically, preserving one current truth under
  competing direct saves.
- **Member project grants do not imply global memory access.** The effective-scope contract keeps
  project and global grants distinct while preserving the existing explicit grant/revoke model.

## mama-os [0.39.4] / mama-core [2.2.1] - 2026-08-27

### Fixed

- **Installed Phase 2b runtimes now include their required core authority.** MAMA OS 0.39.4
  depends on MAMA Core 2.2.1, which contains migration 065 and the principal-scope grant
  repository. MAMA OS 0.39.3 could resolve the previously published Core 2.2.0 package, leaving an
  installed database at migration 64 even though workspace tests passed against the newer local
  source. Fresh and upgraded 0.39.4 installs can apply the grant table before human-member traffic.

## mama-os [0.39.3] - 2026-08-27

### Added

- **The standalone-side human-team access foundation landed in 0.39.3 source.** An owner can grant,
  revoke, and inspect exact connector-channel or shared-memory access for registered members.
  Telegram, Slack, and Discord keep the same single MAMA front without exposing internal workers or
  named agent roles. The published 0.39.3 install could resolve Core 2.2.0 and was incomplete;
  0.39.4 is the first package containing the required migration and repository.
- **Members receive one server-computed authority snapshot per turn.** Their current conversation,
  private principal memory, and explicitly shared sources are carried unchanged through retrieval,
  context compilation, Code-Act, provenance, and result filtering. Callers may narrow that scope but
  cannot widen it.

### Changed

- **Grant changes take effect on the next member request without a cache or background invalidator.**
  Claude, Codex, and Cline rotate only the affected durable session when its principal-bound policy
  fingerprint changes; unchanged sessions continue normally.
- **Member authorization stays host-bound and read-only.** File/system mutation, delegation,
  external delivery, owner-console tools, wildcard grants, and cross-member private memory remain
  denied. The ingress path performs one bounded grant query and adds no Redis, WebSocket, worker,
  queue, timer, cache, or model-based permission check.

### Fixed

- **Claude policy checks, reset, and prompt execution now use the same route key.** A
  `sessionKey`-only request can no longer inspect or retire one process generation while prompting a
  different stale generation.
- **Connector and prompt boundaries retain their real operational identity.** Active registered
  Slack and Discord members reach the member lane, verified owners carry their durable principal ID,
  sensitive scope-mismatch telemetry stays digest-only, and generated prompt sections remain atomic
  under truncation.

## mama-os [0.39.2] - 2026-08-27

### Changed

- **Product documentation now defines one front for delegated work.** The architecture and v1 plan
  align around one visible Work Agent reached through existing messengers. Today's shipped product
  remains owner-only; human-team grants, shared Cases, and migration of named compatibility
  surfaces remain explicit v1 work rather than a v0.39.2 capability claim.
- **Board and report runs carry bounded working context.** Ranked active-task projections stop at
  the requested page, overlapping review rows are deduplicated by task ID, and oversized owner
  report history is dropped as one structured layer before it can displace current tool policy.
  Owner-event runs start from the exact connector delta and no longer poll accepted workorders.

### Fixed

- **Scheduled memory promotion no longer repeats a completed slot after restart.** Versioned keys
  include the normalized configured interval and slot, preserve compatibility with released
  six-hour keys, keep failed slots retryable, and reject invalid sub-millisecond intervals.
- **Runtime brief upgrades preserve owner-authored instructions.** Only exact fingerprints of
  generated legacy Board contracts and pipelines are replaced. Owner-edited sections remain
  intact, including final sections at EOF, with the current bounded pipeline appended cleanly.

## mama-os [0.39.1] - 2026-08-26

### Fixed

- **Owner-event Board repairs now wait long enough to coalesce real traffic.** The first accepted
  intent pins one existing workorder deadline, later pending intents widen that same row, and the
  normal schedule promotes it without creating another queue or model path. Ready lower-priority
  work is no longer blocked by a future high-priority row, and restart-seeded generations only
  widen so boot dirt cannot trigger an extra repair.
- **Owner-event Telegram effects retain their exact visible payload and delivered receipt.** Text,
  captions, resolved paths, and sticker emotion are reserved before transmission. Exact confirmed
  retries replay the stored receipt with zero transport calls; changed or unknown retries remain
  fail-closed. The existing Telegram delivery ledger supplies the payload identity, actual
  image-to-file fallback variant, and delivery time.
- **The production Telegram adapter preserves delivery capabilities.** Idempotency keys,
  active-turn methods, and receipt reads now reach the real gateway instead of being dropped by the
  boot adapter. Confirmed transient-file sends remain successful after the local source ages out,
  but only when the surviving path proves the same canonical file.

## mama-os [0.39.0] - 2026-08-26

### Added

- **Owner-event Board delegations now coalesce without losing exact receipts.** Every connector
  batch persists one durable intent, while bursts share one open non-force full repair. Acceptance
  is atomic with workorder enqueue, survives restart, and can ACK the exact batch before a replayed
  model run. Only a verified all-slot publish or exact no-update receipt applies a generation;
  later generations schedule one post-terminal repair instead of one model run per event.
- **Temporal workers stop repeated deterministic tool-contract failures.** A run-local breaker
  fingerprints only trusted failed `{tool, code}` audit entries from a closed allowlist. The third
  equal consecutive denial, or ninth outer Code-Act attempt, ends as non-retryable
  `TOOL_CONTRACT_REPEAT`. Claude, Codex, and Cline preserve that terminal code, and another
  Temporal model run is suppressed only after exact typed-code validation and durable receipt
  arbitration.

### Changed

- **Temporal context compilation is host-bound by default.** ToolRegistry and the Code-Act
  HostBridge share one `context_compile` contract. The Temporal brief removes `scopes`,
  `connectors`, and raw seeds from model-selected authority; the host applies current generation
  grants and the active task seed. Explicit narrowing still uses the existing authorization checks,
  and widening remains fail-closed.
- **Board repair no longer depends on the optional legacy dashboard persona.** The independent
  Stage-2 publisher and verifier remain active regardless of `dashboard-agent` persona settings.
  Direct owner refreshes stay forced, while owner-event repairs stay non-force and replay-safe.

## mama-os [0.38.0] - 2026-08-25

### Fixed

- **Owner-event runs are stateless.** Each connector batch is a fresh owner-agent run on its
  durable per-channel lane key instead of resuming a growing thread. Resuming replayed the
  whole history every batch (45.9M tokens on 2026-08-20 alone, exhausting the weekly provider
  quota and stopping the agent for two days). The batch prompt was already self-contained.
- **Owner-event retries can no longer be dead-ended by the ledger.** The durable owner-event
  workorder dedup reserved `failed` and `cancelled` rows, so a requeued or boot-cancelled
  occurrence silently blocked every later enqueue. Reserving statuses are now
  `pending`/`in_progress`/`done`; completed occurrences still never re-run.
- **The heartbeat no longer wakes the model for an empty HEARTBEAT.md.** Emptiness is a
  host-side check (13.4M tokens over 9 days were spent answering 290 empty polls), and a
  non-empty heartbeat runs a fresh session instead of an accumulating one.
- **Codex token usage is recorded fully.** Turn usage is the cumulative-total delta across all
  of the turn's model calls (composable with total-less events, clamped at zero against
  non-monotonic totals) instead of the final call only, which undercounted ~5x.

### Added

- **Configurable Codex reasoning effort.** `agent.effort` in `config.yaml`
  (`low|medium|high|xhigh|max`) now reaches every Codex managed-config writer - main loop,
  managed Code-Act runner, memory agent, trigger author, multi-agent runner, and `mama run` -
  so the shared managed config no longer flip-flops between processes. The value is validated
  once at boot against the active backend and fails the boot loudly when invalid; Claude
  sub-agents never receive a Codex-only effort.
- **The scheduled full-board run is delta-gated.** A composite watermark over connector
  observations, owner-task payloads, memory recency, and agent notices skips the 30-minute
  full-board enqueue when nothing the board reads has changed, bounded by a 2-hour staleness
  escape; a run whose predecessor left no published board is never skipped, and a broken
  signal enqueues loudly rather than skipping silently.
- **Workorder briefs upgrade themselves when unedited.** Brief seeds carry a fingerprint
  manifest: briefs the owner never edited re-seed when the packaged seed changes, edited
  briefs warn once per boot instead of silently running stale, interrupted seeding
  self-heals, and a corrupt manifest is replaced exactly once.

## mama-os [0.37.0] - 2026-08-19

### Changed

- **MAMA now owns connector events directly.** The default-off stateful Conductor, its shadow
  inbox, backend restriction, and Board-only tool grant were removed. Connector batches and
  immutable matched trigger procedures enter a new durable owner-event journal before source
  cursor commit, then run through the same owner AgentLoop and current owner operating brief on
  per-channel sessions for Claude, Codex, and Cline.
- **Event completion requires durable evidence.** A connector batch is acknowledged only after a
  completed effect tool, accepted workorder, or exact `contract_no_update` receipt. Prose-only
  success and failed tools retry. The parallel connector-delta Board consumer was removed;
  scheduled/manual full repair and explicit manual reconcile remain.
- **Automatic owner work stays host-bound and replay-safe.** Owner-event execution requires an
  issued envelope with the configured owner Telegram destination. Non-idempotent mutations are
  delegated through permanent event-derived workorder keys. Each batch receives exactly one
  host-issued key per external effect kind plus a durable pre-transmission ledger; model-authored
  keys cannot create alternate retry identities. Exhausted errors, leases, and stale pending
  batches page the owner. Before rerunning a claimed batch, MAMA recovers confirmed effects,
  accepted permanent workorders, and exact no-update receipts so a crash between effect and inbox
  ACK cannot turn completed work into a poison retry. Shutdown drains the event turn before closing
  the operator database.

## mama-os [0.36.1] - 2026-08-19

### Fixed

- **Code-Act declarations now match the host call contract.** Parameterized tools accept one named
  input object, optional-only tools remain callable without an argument, and `report_publish`
  accepts its canonical wrapped slot map while safely normalizing the historical direct form.
- **Board repairs stop spending model turns after a verified result.** One generation-aware gate
  now coordinates boot, scheduled, reconcile, API, and owner refreshes. Only an attempt-bound
  accepted four-slot publish, or an exact non-force no-update proof, clears the captured dirt.
- **Report publication is idempotent and auditable.** Identical accepted slots preserve timestamps
  and emit no SSE; partial or rejected writes cannot satisfy full-report verification, and audit
  traces record slot identities without report content.
- **Memory read authority is consistent within each gateway call.** Default scopes, enforcement,
  mismatch audit, context compilation, and provenance reuse one detached channel-grant snapshot;
  the next call observes revocation normally.
- **The running package version is observable.** Runtime status, Viewer System, and `mama status`
  report the daemon's own package version and warn on CLI/runtime mismatch without assuming which
  service entrypoint a restart will execute.

### Changed

- Board workorder prompts receive a versioned, in-memory managed contract while preserving
  user-owned brief bytes and historical unmarked instructions.

## mama-os [0.36.0] - 2026-08-16

### Fixed

- Switching agent.backend now rescopes every model resolution (main, roles, API saves, init) to the
  active backend with loud warnings; stale cross-backend role overrides can no longer reach the
  runtime.

### Internal

- **P2a adds the durable principal-registry substrate without shipping member access.** Migration
  064 creates the additive principal and external-identity tables; older code safely ignores both
  tables after a code rollback. Active member rows are only a label overlay with exactly the same
  Telegram public-lane or Slack/Discord diversion behavior as external senders. A verified owner
  can register only the host-authenticated identity from a user-origin Telegram forward through
  the registry-native and Code-Act-projected member tools. Public member support remains withheld
  until P2b grants are designed and shipped.

## mama-os [0.35.0] - 2026-08-14

### Security

- **Every chat ingress now classifies the sender before privileged work.** Telegram, Slack, and
  Discord divert external senders before model turns, session creation, prompt-history injection,
  attachment download, tool execution, or model-derived outbound sends, except for the addressed
  Telegram group messages admitted to the isolated public lane below. Non-owner history is excluded
  from owner prompts. Slack and Discord add `owner_user_id`; leaving it unset fails closed.
- **Telegram group non-owners now have a limited conversation lane.** This intentional behavior
  change admits an addressed group message only to the isolated, memory-free, tool-free public
  lane and returns its reply to the same group; it does not grant owner-console authority.
- **Gateway plugins must declare `apiVersion: 2`.** Older plugin API versions are rejected at load
  time; this is a breaking compatibility change for third-party gateway plugins.

## mama-os [0.34.1] - 2026-08-12

### Fixed

- **Transient model-capacity errors are named, not anonymized.** Board
  workers fail ~23% on live, dominated by "Selected model is at capacity"
  (an upstream Anthropic 529-class blip). It arrives as a thrown CLI error,
  which the in-band transport detector never saw, so it landed as an
  anonymous sha256 digest and hard-failed 12 board workorders downstream
  ("candidate receipt set is empty"). `classifyTransientModelError` now
  names the thrown upstream classes (model-at-capacity / rate-limited /
  upstream-5xx) through the same path as an in-band 529 - the operator
  reads a class, not a digest. Candidates are re-offered next batch, so
  nothing is permanently lost.

## mama-os [0.34.0] - 2026-08-08

### Added

- **`/viewer` is MAMA's one web console, defaulting to Operator.** Information architecture is
  Operator (Board | Tasks | Triggers), Knowledge (Memory | Wiki), System (Runtime | Connectors |
  Logs). Hash routing (`#operator/board`, `?task=<id>` / `?trigger=<id>` with positive-integer
  validation and legacy-alias support) makes every destination deep-linkable; browser
  back/forward restores the active screen and selection. Mobile gets a three-group bottom bar
  plus a horizontal sub-view chip row (≥44px targets).
- **Bounded task evidence drawer.** Tasks open a detail drawer built only from serialized
  operator fields (status, schedule, source channel, latest event) — no raw-message API exists
  in the client, pinned by mutation-tested import barriers. Trigger provenance is explicitly
  labeled as configuration provenance. A dropped deep-link (task outside the current filter)
  shows an honest notice and clears the hash instead of failing silently.
- **Authoritative runtime status.** New authenticated read-only `GET /api/runtime/status`
  serves daemon-injected backend/model/uptime/health/connector state through a
  field-enumerating serializer (credential-leak tested). System views render truthful
  boot-time captions instead of the legacy Agents registry.

### Changed

- **Viewer-brand token unification.** The operator surface adopts the MAMA palette (yellow
  `#ffce00` accents with near-black text, lavender secondary, warm off-white surfaces); all
  interactive pairings verified WCAG AA (`--color-agent-strong #7d5b00`). Light-only v1.
- **Logs is polling-only.** The unsupported WebSocket subscription control is gone.
- **Service worker cache `mama-viewer-v2`.** `/api` + `/ws` bypass is pinned by test; the
  operator bundle is network-first so future releases reach installed PWAs.

### Removed

- **The temporary `/ui` route (404, no redirect), Viewer Chat, Feed, Agents, and the Settings
  tab.** Config editing (messenger tokens, agent/skill/role forms, cron UI, token budget)
  leaves the web console entirely — CLI and config files are the only write path; no
  credential-shaped input renders in any DOM. Legacy modules and their tests were deleted
  (net −10k lines); docs swept `/ui` → `/viewer` repo-wide. Persisted history, `/ws`,
  `/api/sessions`, and `/api/cron` remain untouched pending consumer audits.

### Security

- `sanitizeReportHtml` is fail-closed in DOM-less environments (previously returned dirty
  input via DOMPurify's documented no-DOM fallback) and is pinned by regression tests.
  DOMPurify remains the deliberate single render-side XSS layer for agent-authored slot HTML
  (owner risk decision; the retired `/ui` document's CSP did not migrate).

## mama-os [0.33.0] - 2026-08-06

### Added

- **Delivered owner reports become durable model context (TG-05/TG-06).** Digest, scheduled full,
  and on-demand full reports flow through ONE delivery coordinator: SQLite reservation before any
  Telegram send, a pinned confirmed-send ledger proof that cannot expire while the row is
  nonterminal, CAS attempt leases so exactly one executor sends, and typed
  retry/rejection/cancellation/capacity outcomes. Scheduler success and trigger credit advance
  only on `delivered`.
- **A verified owner turn consumes pending reports exactly once.** A bounded deterministic
  Projection V1 block is prepended to the owner's message; the final turn, its consumption
  receipt, and the consumed marks commit in one SQLite transaction. An actual backend replacement
  restores committed projections; successful resume never replays them.
- **Operator recovery surface for parked deliveries.** A definite Telegram rejection is never
  retried automatically; `/api/operator/report-delivery/{reactivate,cancel}` (plus a status
  reader) are the explicit recovery path.

### Changed

- **The legacy one-shot V2 report carry is retired.** `last-full-report.json` migrates one time
  into the report-context store (exact legacy prefix bytes preserved, consumed records restore as
  bounded history for 30 days) and no component reads or writes V2 afterward.

### Fixed

- **The confirmed-send/context-persist loss window is closed.** Carry persistence failures were
  previously swallowed after a successful send; report context is now reserved durably BEFORE the
  send and consumption is atomic with final-turn persistence.
- **Telegram 429/5xx can no longer permanently silence owner reporting.** Only definite 4xx
  non-acceptance parks a report; rate limits and server errors stay retryable with durable
  1m-to-12h backoff that the attempt lease actually honors.

## mama-os [0.32.3] - 2026-08-03

### Fixed

- **Operator trigger maintenance no longer drains Claude usage while idle or failing.** Successful
  author windows are consumed once, failed author and review calls use durable 6-to-24-hour
  backoff, missed intervals collapse into one maintenance pass, and review work advances from a
  persistent watermark.
- **Trigger authoring and review stay within fixed provider budgets.** MAMA pins the configured
  model, uses tool-free non-persistent Claude sessions, preserves the newest bounded evidence, and
  caps both new and legacy trigger fields before the final provider boundary.
- **Stopping MAMA now cancels and drains trigger-loop provider work.** Shutdown aborts active
  author and reviewer calls, waits for the running loop, and prevents deferred review or report
  legs from restarting work or recording false provider failures.

## mama-os [0.32.2] - 2026-08-02

### Added

- **Cline is a first-class MAMA backend alongside Claude and Codex.** The standalone runtime uses
  Cline's official Hub API, persists routed sessions, projects role-scoped native tools and the
  shared Code-Act gateway, and keeps compaction under the selected model runtime (TG-03, TG-04,
  TG-05).

### Fixed

- **Cline provider failures remain actionable without leaking provider payloads.** Hosted quota
  exhaustion now reports a bounded `rate_limit` classification and retry hint instead of being
  mistaken for context overflow, while raw transport errors and provider details are redacted.
- **Timeouts and shutdown cannot replay ambiguous mutations.** Route ownership, mutation
  settlement, session quarantine, capacity admission, and bounded runtime disposal preserve
  already-started side effects and force a full policy rebuild before the next turn (TG-05,
  TG-06).
- **Managed Cline tools follow the same authority boundary as the other backends.** Native tool
  projection is role-aware, explicit managed permissions remain separate from narrowed Code-Act
  roles, and the owner role no longer gains a wildcard bypass (TG-04).

## mama-os [0.32.1] / mama-core [2.1.2] - 2026-08-02

### Fixed

- **Telegram owner turns no longer inherit stale or cross-chat report state.** Report carry is
  target-bound and one-shot, historical carry records are quarantined before upgrade, and the
  Telegram delivery ledger binds every replay claim to the exact chat and payload (TG-01, TG-05).
- **Kagemusha remains a user-private connector.** Signed envelopes expose its capability only to
  configured owner/report surfaces; generic, wiki, legacy-unbound, and other-user contexts cannot
  discover or inherit the private connector (TG-05).
- **External lifecycle evidence updates native tasks exactly once.** Immutable candidates,
  transactionally committed receipts, mixed-version writer recovery, and production BLOB hash
  normalization preserve authoritative status changes without replay across restarts (TG-06).

## mama-os [0.32.0] - 2026-07-31

### Added

- **A persistent Claude process now follows the principal of its active run.** Each process
  generation receives a fresh opaque context key, and Code-Act reacquires the exact trusted
  Telegram or operator context across the MCP and local HTTP boundaries without rebuilding
  identity from request fields.

### Fixed

- **A completed Code-Act mutation is never replayed after a transport interruption.** Paired MCP
  exchanges survive close, error, protocol-failure, and missing-result paths; terminal outcomes
  remain non-retryable, the affected process generation is retired, and oversized results retain
  bounded terminal and audit evidence.
- **Operator report audits now reflect only trusted nested Code-Act executions.** Successful host
  gathers remain visible even when a later nested call fails, validation failures are recorded,
  and similarly named tools from other MCP servers cannot forge report evidence.

## mama-os [0.31.5] - 2026-07-31

### Fixed

- **A scope denial teaches the grammar it enforces.** Named denials
  (v0.31.3) showed the remaining class is the model guessing scope ids
  (dropped connector prefixes, global:global, user:<email>). The denial
  now lists the allowed keys and says omitting scopes reads the full
  allowance; the tool catalog teaches the same. Observability only.

## mama-os [0.31.4] - 2026-07-31

### Fixed

- **An Anthropic outage can no longer impersonate a report.** The claude
  CLI prints API failures as response text ('API Error: 529 Overloaded
  ...'); a board run was marked COMPLETED with that text as its response
  and the 'content' reached the owner channel. An error-shaped response
  head is now classified model-transport-error at the consumer boundary:
  the workorder fails into the retry policy, nothing completes, nothing
  is delivered. Content that merely quotes an error is not flagged.

## mama-os [0.31.3] - 2026-07-31

### Fixed

- **A scope denial names the scopes it denied.** 84 post-mirror denials in
  one live window were undiagnosable from a message with no ids; the
  violation now lists up to three denied `kind:id` keys (observability
  only, no enforcement change).

## mama-core [2.1.1] - 2026-07-31

### Fixed

- **Migration 043 renumbered to 061 - the retired chain's ledger ceiling
  swallowed it.** Live DBs carry schema_version rows 44-60 from a retired
  2026-05/06 migration chain that shared the ledger table; the runner skips
  any file numbered at or below MAX(version), so 043 shipped in 2.1.0 and
  silently never applied. 043-060 is a documented dead zone pinned by the
  migration-chain test: new core migrations number 061+.

## mama-core [2.1.0] - 2026-07-31

### Added

- **`tool_traces.failure_code`** (migration 043, re-issued as 061 in 2.1.1):
  failed tool traces carry the thrower's structured code - carried, never
  invented.

## mama-os [0.31.2] - 2026-07-31

### Fixed

- **Memory reads follow the channel grant - the dominant compile failure is
  fixed at its root.** `memory_scope_out_of_scope` (2,700+ envelope
  violations/morning: conductor chat 1,945 + temporal workers 802) was
  deterministic: envelopes carry identity scopes while retrieval asks for
  the real channels memories are stored under. One rule now governs READS
  at the enforcement layer - a run allowed to read a channel's raw events
  may recall the memories extracted from it (`mirrorReadScopes`, computed
  against the LIVE grant at check time; a connector the envelope already
  narrows keeps its per-channel isolation). Envelopes stay identity-only:
  raw narrowing and `mama_save`'s permanent write binding are unchanged,
  and a context packet's mirror-widened scopes are intersected with the
  envelope before they can back a save. Three-round adversarial review
  (two BLOCK verdicts fixed, empirically probed) before merge.

## mama-os [0.31.1] - 2026-07-31

### Fixed

- **Watchdog no longer flaps on long runs.** The leg beat lived inside
  tick(), but the interval handler skips tick() while a run is consuming -
  so every workorder run longer than 2x the cadence paged the owner
  "silent" and then "recovered" on finish, one telegram flap per long run
  (caught on day 1 of the S2 measurement window). The interval now beats
  unconditionally: a consumer mid-run is alive, not silent. Same fix
  applied to the trigger loop's identical latent pattern.

## mama-os [0.31.0] - 2026-07-31

S2 Evidence Transposition (PR #216) - the system can now say what caused each
change, why each failure failed, and which scheduled leg went silent.
Requires @jungjaehoon/mama-core 2.1.1 (tool-trace `failure_code`, migration 061 -
renumbered past the retired-chain ledger ceiling; 2.1.0's 043 never applied live).

### Added

- **Causes are wired, not relabeled.** The conductor hands its inbox batch
  (`causeEventIds`) to every run, so judgment-borne board changes are born
  attributed. `cause_kind` (`event | owner_message | clock | card_transition`)
  lands on the effect ledger with a cross-shape CHECK trigger and a
  discriminator backfill; `changes_read` surfaces it. On duplicate delivery
  the HOST batch outranks the agent-supplied `source_event_id` (forgeable).
  Delegated board workorders dedupe on a batch-deterministic occurrence key.
- **Failures carry the thrower's code.** `tool_traces.failure_code` records
  the structured code already emitted at the failure choke - carried, never
  invented (the generic TOOL_ERROR wrapper stays NULL). The dominant digest
  now has a name: `memory_scope_out_of_scope` x1882 was 52% of
  context_compile failures - a scope-issuance problem, not a compile problem.
- **A silent leg pages the owner - after sunrise.** Every scheduled leg
  declares its cadence and beats on tick; an independent watchdog timer
  (outside the trigger loop it watches) pages past 2x cadence, defers through
  quiet hours (23-08), suppresses duplicates across restarts, and reports
  recovery once. Boot counts as a beat, so a restart never pages for the
  outage it just recovered from.
- **Report parity rubric checked in** (historical rubric, retired when the default-off Conductor
  was removed):
  the six-item board/delta/cause/schedule/delivery/honesty comparison; 6/6
  three days running hands report authority to the conductor leg.

### Changed

- **Temporal freshness is a receipt, not a gate.** Live measurement decided
  each precondition: 94% of reconcile rejections came from packets carrying
  only recalled memories, so the HOST now seeds the compile with the bound
  source's channel/event (strictly additive - only when the run's envelope
  grants that connector), and a stale-but-source-backed packet COMMITS with
  `packet_created_at` receipted instead of being rejected.

## mama-os [0.30.1] - 2026-07-30

### Fixed

- **Owner chat's Trello reads died 100% - reads are no longer gated.** The
  07-28 code-act transport switch moved the main persona's tool calls onto
  the api-code-act envelope, whose per-principal filter (#199) stripped
  trello: 07-28 175 ok/0 fail → 07-29 224/49 → 07-30 0/107, every one
  `connector_out_of_scope`. The workaround's cost was real: the board
  drifted 3 weeks undetected (7 delivered items shown overdue). The filter
  contradicted the standing rules - enforcement only for irreversible sends;
  answers read direct - and Kagemusha's proven model (reads free, actions
  receipted, sends confirmed). `scopeDaemonRawConnectors` is deleted; every
  daemon envelope keeps `allowed_destinations: []` as the real gate, per-tool
  enforcement is unchanged, and every read lands in tool traces.

## mama-os [0.30.0] - 2026-07-30

S1 Conductor Foundations (PR #215) - the first sprint of the stateful-operator
redesign. Everything ships behind `conductor.enabled` (default **false**); the
inbox records shadow-mode data either way.

### Added

- **Durable conductor inbox.** Drained channel batches persist to
  `conductor_inbox` BEFORE the delta cursor commits - a crash between the two
  redelivers, and per-event dedupe absorbs the duplicate (including PARTIAL
  redelivery under a different batch boundary). Claims are leases; retry and
  lease-replay share one 5-attempt poison cap; acked (7d), stale-pending (7d)
  and dedupe (30d) rows all have bounded retention; a dead batch is loud.
- **Conductor session lifecycle.** One long-lived judgment session on its own
  `session:conductor:main` lane - the lane comes from the session key's FIRST
  segment, and tests pin that axis, because `operator:conductor` would have
  landed on the global operator lane where Stage-2 workers serialize. Recycle
  on age (6h) / turns (400) / tokens (150k, below the pool's own 160k drop) /
  idle (25min, below the pool's 30min drop) / suspicion; every fresh session
  owes the board one re-ground before its first judgment, and a failed run
  does not consume it. Fresh turns go through agent-loop's sanctioned
  `freshSession` reset - `resumeSession` alone cannot express "start over".
- **Board re-ground builder.** What `task_list` shows, newest-first, bounded
  per status with an honest `(+N more open)` total; titles sanitized against
  close-marker forgery.
- **Conductor runner.** Consumes the inbox up to 8 batches per tick, never
  awaits a worker from its model turn, acks only successful judgments. Batch
  lines enter the prompt only through `wrapUntrustedContent` under the
  evidence instruction; runs carry a dedicated conductor policy (no sends, no
  memory writes, no compile, no raw connectors) and a per-run envelope,
  mirroring the report lane.
- **Boot wiring behind `conductor.enabled` (default false).** Claude backend
  pinned in S1; budgets validated loudly at boot (a zero tickMs would have
  spun the event loop); shutdown awaits an in-flight tick before the operator
  DB closes.

### Changed

- **The report gathers the native board.** The full-report gather instructs
  `task_list`; all four `kagemusha_*` tools become granted-but-silent (the
  owner's personal deployment only). Lane-wiring pins both the flip and that
  no instruction line contains `kagemusha_` - MAMA presupposes no Kagemusha.
- **`os_get_config` masking descends arrays** and masks non-string sensitive
  scalars - a token inside `multi_agent.agents[]` escaped the only redaction
  layer the tool has.

### Removed

- **28 verified-dead gateway tools** (zero dispatches over the full trace
  history, no instructing brief): `browser_*` (10), `agent_*` (6),
  `viewer_*` (3), bot ops (6), `pr_review_threads`, `mama_add`,
  `mama_ingest`. Registry 78 → 50; catalog -15%. Kept on TG-03/04 contract
  evidence despite zero calls: the send surface, `create_fb_overlay`,
  `mama_load_checkpoint`, `mama_provenance`, `task_external_correlation`.
  Downstream swept: executor cases, host-bridge descriptors/tiers, dead
  boot wiring, the conductor-persona injector (it wrote culled-tool
  instructions into user personas every boot), stale prompt text (a new pin
  test keeps code-act instructions honest against the registry), the
  browser-tool module and its `playwright` dependency.

## mama-os [0.29.2] - 2026-07-30

### Fixed

- **The trigger author had been dead for two days, and 0.29.1's diagnostics named why on
  their first live failure.** The call is a bare `claude -p`, so it inherited `effortLevel`
  from the user's settings - `xhigh` - while the daemon exports `MAX_THINKING_TOKENS=0`
  (set 2026-07-27 to stop empty thinking blocks corrupting chat transcripts). The pair is a
  hard API 400: _"output_config.effort 'xhigh' is not supported when thinking is disabled."_
  Measured: 46 failures against 8 successes on 07-28, then 34 against ZERO on 07-29.
  Reproduced three ways - bare shell succeeds, daemon env 400s, `--effort high` succeeds.
  The chat path already passed `--effort` and `--setting-sources`; this was the only bare
  call site, which is exactly why chat survived the same environment and the author did not.
  The earlier prompt-size hypothesis was wrong; that reduction stands on its own as a cost fix.

- **A temporal worker failure reported a fingerprint instead of a cause.** Five consecutive
  live failures logged only `temporal-worker-failure;sha256=...;length=31`, so an upstream
  outage could not be told from a bug here. The hashing itself is correct and stays - a
  runner error can carry connector evidence, and logs, notices, sends, events and the ledger
  row must never contain its text. The log now carries a label from a CLOSED table of failure
  shapes (`upstream-5xx`, `timeout`, `rate-limited`, ...); nothing is copied out of the error,
  and an unmatched failure reads `unclassified`, which carries exactly what the digest did.
  Also fixed: a deferred arbitration parked the digest, so every recheck after a deferral had
  already lost the cause.

- **The channel-key backfill could redeliver an entire partition.** Rows live in SQLite and
  delta cursors in a JSON file, so no transaction spans them; the script committed the rekey
  first and wrote cursors after. A crash between the two left `drainNew` with no cursor for
  the new key - it starts from 0 and redelivers everything, and re-running does not heal it
  because the plan finds no old keys left to carry. Cursors now go first (a stall, which a
  re-run DOES heal), a failed rekey restores the pre-image, and the write is atomic so a
  crash mid-write cannot leave an unparseable file that sends every partition back to 0.

### Removed

- **`GET /api/multi-agent/delegations` and `recentDelegations`,** which could only ever answer
  "nothing". The handler read an accessor no caller supplied, from a `swarm_tasks` table
  nothing in the repo wrote; verified empty on the live daemon before removal. Route, handler,
  both accessors, the `SwarmTask` and `DelegationHistoryEntry` types, the boot-time table, the
  viewer's type field and the API reference entry are gone.

## mama-os [0.29.1] - 2026-07-30

### Fixed

- **The trigger author could not say why it failed.** 193 failures across the log recorded
  nothing but the 240 KB command line that produced them: the executor destructured
  `{ stdout }` and dropped Node's `stderr`, `code` and `signal`, while Node's own message
  embeds the whole argv. Reproducing the exact failing prompt by hand succeeded on the first
  try, so the cause is intermittent and was never captured. Now captured: exit code, the tail
  of stderr AND of stdout (the CLI reports API errors on stdout, so an empty stderr is not an
  absent cause), and whether the process was killed. The argv stays out.
- **No timeout on that call, where a healthy one takes ~41s.** The author pass is step 3 of a
  tick and the scheduled report is step 5, so a hung call there does not merely lose
  authoring - it silently drops that tick's owner report. Bounded at 240s.

### Changed

- **The author prompt no longer feeds itself.** It embedded every active trigger's full
  `memoryQuery` so the model could avoid proposing variants, but that job is decided by
  keywords. Measured live: 162 active triggers, memoryQuery averaging 1,261 characters,
  231 KB of prompt at $1.33 and 126,667 cache-creation tokens per call, every 30 minutes -
  and growing with every trigger the pass authored. Existing triggers now carry keywords in
  full and their query as a 160-character gist: **231 KB -> 57 KB**, dedup unaffected.

## mama-os [0.29.0] / mama-core [2.0.0] / mcp-server [1.15.0] / plugin [1.11.0] - 2026-07-29

The release is one idea in two halves: **a run must be able to name what caused its durable
effects, and the system must measure what a run DID rather than believe what it SAID.**
Everything that could not be shown to run was deleted.

### BREAKING — mama-core 2.0.0

Nine subpaths were removed from the exports map, along with the modules behind them:
`./memory-inject`, `./cases/corrections`, `./cases/live-state`, `./cases/membership-matcher`,
`./cases/merge-split`, `./cases/role-inference`, `./cases/sqlite-transaction`,
`./cases/target-ref`, `./cases/tombstone-sweeper`.

`cases/` was a 9,226-line "case-first substrate" written over two days in April and never
called since. Transitive closure from its four live entry points — `caseTimelineRange`, which
backs the advertised `case_timeline_range` MCP tool, and three wiki-page search functions —
reached 5 of its 17 files. The other 12 are gone, along with 91 further exports across
`entities/`, `search/`, `memory/` and `provenance/` that no file in any package referenced.

**Migrations stay.** A table already created on a live install cannot be un-created by
deleting the code that read it, so the schema and its tests are untouched. If you imported
any subpath above, that code was calling something nothing else in this repo called; there is
no drop-in replacement.

### Added

- **Effect ledger** (`evidence/effects.ts`) — one table, `evidence_effects`. A `cause_state`
  CHECK forbids "attributed with no cause" AND "unattributed with a cause", so coverage
  cannot be computed from a numerator and denominator that disagree.
- **Bounded runs** — a per-channel reconcile work order carries its delta batch, and every
  durable change the run makes inherits it without the agent restating anything. Replayed
  over 617 live batches, attribution went from 0% to 100%. `board:full` carries no batch and
  its changes stay honestly unattributed.
- **`changes_read`** — what this system durably changed since a given point, with coverage
  counts and an explicit `returned`/`total` so one page cannot be described as the whole. The
  full report now leads with it.
- **`mama_provenance`** + provenance resolver — what a memory rests on. A citation must not
  out-read reading: the same channel grant bounds both, pinned by a differential test.
- **`task_external_correlation`** — correlate a work item against external sources.
- **Channel grant** (`mama-core/context-compile/channel-grant.ts`) — ONE rule deciding which
  `(connector, channel)` pairs a run may read, compiled to a boolean and to a SQL clause that
  are held equal by a differential test.
- **Per-lane run verification** — a work order reaching `done` proves only that the agent
  returned a response. Each lane's claim is now reconciled against completed traces of its
  obligated tools since a run-bound snapshot. Observe, never block.
- **`scripts/backfill-channel-keys.ts`** — repairs channel keys stored as display names.
  Dry-run by default, refuses under a live daemon, `VACUUM INTO` backup, and it carries the
  delta cursors with the re-key so nothing is redelivered as news.

### Fixed

- **Channel identity.** Six of seven connectors wrote a display NAME where the config carried
  an ID, and every downstream reader compared against the config KEY — so 0 of 30,671 indexed
  rows were readable. Keys are now canonicalised at write time, before anything durable.
- **The report audit told the owner a falsehood every run.** Every full report logged "agent
  executed NO gateway gather tools — task-board substance NOT verified" while the same run's
  traces showed `kagemusha_tasks` and `task_list` executing. Four layers: four granted reads
  missing from the classification; a name compared as `code_act` when the transport emits
  `mcp__code-act__code_act`; a prose result shape; and the payload sitting one level down
  inside the tool result. Live after the fix: nine gather tools and two writes, named.
- **Lanes believed their own prose.** The wiki hook chose between two log lines by testing
  whether the agent's text contained `NO_UPDATE`; the promotion hook took its saved count from
  a regex over the agent's own sentence and woke the wiki compiler on it.
- **Evidence is what has already happened.** The raw reader's window now ends at now unless
  the caller names a later end — 2,762 live rows are future-dated, one in 2056, and they were
  owning the top of the page.
- **Scope binding had never bound anything.** `bindConfiguredScope` required a config field
  that 0 of 39 channels declare. What made it invisible was a one-off backfill that stopped
  on 2026-05-20; every event after that date is unscoped. Raw visibility is decided by the
  grant now, which reads the key the row already carries.

### Removed

Roughly 72,000 lines across four packages, each verified by deletion plus a full test run
rather than by reading:

- `src/multi-agent/` swarm, council, delegation and task-continuation — the delegate path was
  wired zero times across the whole log history, while sitting at 100% statement coverage.
- 11 `src/onboarding/` phase modules; `delegation-executor`; `mcp-executor`.
- mcp-server: `link-tools` (mentioned once in the repo, under "Additional tools (legacy)"),
  `hook-metrics`, `transparency-banner`.
- claude-code-plugin: all of `src/commands/` and `src/tools/`, and all of `src/core/` except
  `hook-features.js` — the markdown commands never shelled out to any of it. 150 of its 328
  tests covered code no hook reaches.
- 25 exported functions in standalone and 7 in memorybench with no caller anywhere.

`delegate` remains in the tool registry and is NOT dispatchable; `tests/cli/lane-wiring.test.ts`
now pins that every lane's instructions, grants and audit classification agree.

### Notes

The deletion measurements were wrong three times before they were right — a computed
`import(\`./${name}/index.js\`)` made every connector look dead, an ESM miscount made 21 used
symbols look dead, and a test utility was classified as dead for being used only by tests.
Each was caught by deleting and running, never by reading. The same is true of the review that
preceded this release: every critical finding was in code added on this branch.

## [0.28.6] / mama-core [1.9.0] / mama-os [0.28.6] - 2026-07-27

### Fixed — claude-backend chat and report resilience

- **Corrupt-transcript self-heal** — a session whose stored transcript carries an empty content
  block (e.g. an empty thinking block persisted by the CLI) bricked the chat with API 400 on
  every subsequent message; the error now joins the session-reset allowlist and retries on a
  fresh session automatically.
- **Report body recovery** — scheduled full reports on the text-gateway path no longer die on
  "empty report response" when the composed body lives in an earlier assistant turn; it is
  recovered from history with a loud log.
- **Report excerpts carry authors** — owner reports quoted channel lines as "(sender unclear)"
  because window excerpts dropped the event author; the author now rides each excerpt.
- **Outer Code-Act defaults on only for the codex backend** — the claude main chat is
  persona-locked with no Code-Act transport; its instructions pointed at a tool that cannot
  exist there. Explicit per-agent `useCodeAct` config still wins.

## [0.28.5] / mama-core [1.9.0] / mama-os [0.28.5] - 2026-07-27

### Changed

- **Built-in role models default to `claude-sonnet-5`** — os_agent, chat_bot, and
  owner_console move from `claude-sonnet-4-6` so claude-backend deployments run the current
  model without hand-copying role definitions into config (config role entries replace
  builtins wholesale).

## [0.28.4] / mama-core [1.9.0] / mama-os [0.28.4] - 2026-07-24

### Added

- **`trello_kanban` bulk snapshot** — one live call returns every open card grouped by
  board+list with labels and assignee names, the right tool for whole-project reports
  (replaces a per-card search fan-out).

### Fixed

- **Trello read latency** — boards are fetched in parallel into a 45-second in-process
  snapshot; repeated `trello_search` calls within a report turn reuse one snapshot instead of
  re-scanning every board serially (~2m40s of Trello time in a report turn drops to ~2s).

## [0.28.3] / mama-core [1.9.0] / mama-os [0.28.3] - 2026-07-24

### Fixed

- **trello_search matches CJK card names** — Trello's `/search` tokenizes on word boundaries
  and returned nothing for CJK substrings and underscore compounds. The tool now fills its
  results from a per-board open-card scan with local substring matching, resolving assignee
  rosters only for boards that matched.

## [0.28.2] / mama-core [1.9.0] / mama-os [0.28.2] - 2026-07-24

### Added

- **Live Trello read tools** — `trello_search` and `trello_card` answer current-state card
  questions by reading the live board at question time (current list, labels such as the
  revision round and artist, assignee names, due, checklists), the same pattern as the
  `kagemusha_*` truth reads. The connector change log remains the delta/trigger source and no
  longer serves state questions — the root fix for the projection-loss bug class.

### Fixed

- **First-sight Trello items stamped at observation time** — a fresh install (or poll-state
  reset) no longer emits cards with years-old activity timestamps that sink below every
  retrieval window; the card's own activity time moves to `metadata.lastActivityAt`.

## [0.28.1] / mama-core [1.9.0] / mama-os [0.28.1] - 2026-07-24

### Added

- **Trello labels + assignees in the raw store** — the Trello poller now ingests card labels
  and resolves member ids to display names, so "who owns this card and which revision round is
  it in" is answerable from connector data. Content lines gain `| labels: ...` and
  `| assignees: ...`, and a label/assignee change on an unmoved card now emits as a change
  (with the old → new label transition inline). Existing per-card poll state upgrades silently.

### Fixed

- **Owner-console brief self-update is append-only** — on the loop's first live fire the
  full-replace contract let the model overwrite the entire seeded operating manual (including
  the self-update rule itself) with its one new lesson. `console_brief_update` now takes a
  `lesson` and appends it under `## Lessons` with today's date, preserving everything else;
  a missing brief is re-seeded before appending, and a ceiling-busting brief is refused loudly
  (owner curation, never truncation).

## [0.28.0] / mama-core [1.9.0] / mama-os [0.28.0] - 2026-07-24

### Added

- **Agent-owned owner-console operating brief** — the owner console now carries an evolving
  operations manual at `~/.mama/briefs/brief-owner-console.md`: seeded once with a mechanism
  skeleton (reporting philosophy, procedure recipes, situational awareness, self-update rule),
  injected into every owner-console session, and rewritten by the agent itself via the new
  `console_brief_update` tool whenever the owner corrects its working style. Upgrades never
  overwrite it; the code-owned act-vs-ask discipline floor remains the security boundary.
  Brief changes re-anchor live Codex threads through the policy fingerprint.

### Fixed

- **Per-call session keys** — the agent-loop client wrapper no longer mutates the shared
  AgentLoop's session key before each run. Overlapping runs could race the mutation and land on
  the wrong session lane (observed live as polluted `default:*` zero-tool sessions); the key now
  rides per-call options through both `run()` and `runWithContent()`.

### Removed (breaking)

- **Legacy persona run path deleted** — the Stage-2 workorder pipeline is now the only system
  run path. The `MAMA_STAGE2_WORKORDERS` migration flag is retired: unset or `on` boots
  normally, while an explicit `off`/`shadow` fails the boot loudly instead of silently running
  the pipeline. The legacy `executeValidatedRun` persona runs, legacy dashboard/wiki/promotion
  cron prompts, the shadow capture harness, and the `reportPublisherOverride` plumbing are all
  removed (net −692 lines). Prompt contracts live on in the personas and packaged brief
  defaults.

### Upgrade notes

- If your environment pins `MAMA_STAGE2_WORKORDERS=off` or `shadow`, remove the variable (or
  set it to `on`) before upgrading — the daemon refuses to boot on the retired legacy modes.

## [0.27.6] / mama-core [1.9.0] / mama-os [0.27.6] - 2026-07-23

### Fixed

- **Token telemetry hotfix** — the runtime agent-loop client wrapper was stripping
  `totalUsage` from run results, recording NULL for every workorder completion. The wrapper now
  forwards usage, and a source-guard test pins the contract. First live verification recorded
  real token counts for all completions.

## [0.27.5] / mama-core [1.9.0] / mama-os [0.27.5] - 2026-07-23

### Added

- **Stage-2 token telemetry** — workorder completions now carry the run's total token usage
  end-to-end (WorkerRunner → workerRun → consumer completion event → `agent_activity.tokens_used`).
  Absent usage records NULL, never a fabricated zero.

### Fixed

- **Report-lane Code-Act audit visibility** — host tools invoked inside Code-Act executions are
  now collected and reported in the run's audit summary, removing the false "agent gathered no
  evidence" classification for full reports that gathered via Code-Act.

## [0.27.4] / mama-core [1.9.0] / mama-os [0.27.4] - 2026-07-23

### Fixed

- **Operator report lane tool regression** — the report lane runs under a dedicated built-in
  Code-Act role (`operator-report`) whose allowlist is derived from the report instructions,
  fixing runs that started with zero tools.
- **Codex thread re-anchoring** — `thread/resume` now re-sends base instructions through a lazy
  resume callback, so resumed Codex threads keep their role policy after a daemon restart.

### Added

- **Owner console operating discipline** — a code-owned discipline block in the stable role
  policy: act-by-default with an explicit ask-first boundary for irreversible actions, evidence
  and citation rules, and a ban on closing by offering work the agent could have done.

## [0.27.3] / mama-core [1.9.0] / mama-os [0.27.3] - 2026-07-22

### Fixed

- **Owner-selected Drive delivery parity** — the verified `owner_console` can now resolve and
  upload to the Drive folder explicitly selected for the active owner request, matching
  Kagemusha's proven same-folder delivery behavior. Static envelope destinations and short-lived
  capabilities continue to constrain non-owner and capability-bearing calls; uploads remain
  restricted to files inside MAMA's private workspace.

### Upgrade notes

- This patch bumps only `@jungjaehoon/mama-os` to `0.27.3`; MAMA Core, MCP Server, and the Claude
  Code plugin keep their existing versions.

## [0.27.2] / mama-core [1.9.0] / mama-os [0.27.2] - 2026-07-22

### Fixed

- **Kagemusha-parity media composition budget** — Code-Act now keeps the reference five-minute
  execution budget, allowing one owner turn to compose several bounded Drive downloads and OCR
  calls without the previous 30-second whole-program deadline aborting a healthy workflow. Memory,
  host-call, concurrency, parent-cancellation, and mutation-settlement safety limits remain active.

### Upgrade notes

- This patch bumps only `@jungjaehoon/mama-os` to `0.27.2`; MAMA Core, MCP Server, and the Claude
  Code plugin keep their existing versions.

## [0.27.1] / mama-core [1.9.0] / mama-os [0.27.1] - 2026-07-22

### Fixed — Codex session and Code-Act runtime stability

- **Proactive Codex policy rotation** — durable thread policy compatibility and presence are
  checked before the first model request, so a release, role-policy change, or missing registry
  opens a full current-policy thread directly instead of relying on an error fallback.
- **Bounded concurrent Code-Act isolation** — every QuickJS execution owns an async WASM module,
  preventing cross-lane runtime disposal races. A wall-clock deadline covers host calls, abort is
  propagated to nested tools, browser waits are clamped to the remaining budget, and a process-wide
  eight-module ceiling prevents stalled reads from accumulating memory. Parent-turn cancellation
  removes queued executions immediately; side-effecting calls retain their slot until the
  underlying operation and every sibling mutation settle or a finite settlement grace expires.
  Late or still-unknown writes become structural non-retryable turn failures across native,
  app-server, HTTP, and MCP transports, and workorders do not requeue them automatically. MCP calls
  are serialized and latched after an ambiguous mutation. Drive downloads remove artifacts created
  after cancellation; browser screenshots publish only operation-owned temporary files, reject
  existing destinations, and cannot traverse nested paths or symlinks.
- **Code-Act progress detection** — the repeated-tool guard distinguishes different Code-Act
  programs while retaining the global 50-call ceiling and blocking fifteen identical programs.
- **Shutdown-safe workorder drain** — once shutdown begins, the consumer stops claiming queued
  work and leaves an interrupted active claim for the existing boot-recovery policy instead of
  failing every pending workorder with `Agent loop is stopping`.

### Upgrade notes

- This patch bumps only `@jungjaehoon/mama-os` to `0.27.1`; MAMA Core, MCP Server, and the Claude
  Code plugin keep their existing versions.

## [0.27.0] / mama-core [1.9.0] / mama-os [0.27.0] - 2026-07-22

### Added — Owner-agent execution and Telegram parity

- **Composable owner workflows** — the Telegram owner can freely combine Drive discovery,
  attachment reading, structured OCR, image translation, same-folder upload, and Telegram return
  through one role-scoped Code-Act surface instead of relying on a prebuilt scenario workflow.
- **Local document and image processing** — PDF and Office attachments have bounded local text
  extraction, OCR setup diagnostics, provenance-carrying image regions, and a canonical private
  workspace shared by Drive, browser capture, and image output tools.
- **Durable Telegram delivery** — inbound responses and owner reports persist delivery progress,
  serialize by chat, resume from the first unconfirmed chunk after restart, and retain undelivered
  work when the bounded ledger reaches capacity.

### Fixed

- **Owner report recovery** — on-demand full-report requests are persisted before composition,
  prepared text is persisted before the first send, startup resumes either phase, and a newer
  request cannot silently replace older pending work.
- **Codex session continuity** — continued app-server threads avoid repeated full prompt injection,
  while an explicit policy mismatch replaces the stale thread once with the current bounded owner
  policy and attachment context.
- **Attachment privacy and authority** — custom workspaces replace the logical default capability,
  private attachment paths are shown only to verified owner DMs, Drive descendant destinations use
  envelope-bound authority, and archive-controlled errors never enter model-visible text.

### Upgrade notes

- This minor release bumps only `@jungjaehoon/mama-os` to `0.27.0`; MAMA Core, MCP Server, and the
  Claude Code plugin keep their existing versions.

## [0.26.0] / mama-core [1.9.0] / mama-os [0.26.0] - 2026-07-22

### Added — Telegram media and owner Drive parity

- **Telegram media conversations** — allowlisted chats can send captions, photos, image documents,
  and regular documents through the same message router and single-message response presenter used
  for text conversations.
- **Owner Drive operations** — the verified Telegram owner console can list shared drives, browse
  folders, resolve folder paths, download files into the private MAMA workspace, and upload private
  workspace files to explicitly configured Drive destinations. Claude and Codex use the same
  role-scoped direct-tool and Code-Act surfaces.

### Security and reliability

- **Fail-closed media handling** — Telegram media requires a non-empty `allowed_chats` trust anchor,
  downloads are size- and time-bounded, transient files are removed after safe prompt construction,
  and forwarded image analysis remains wrapped as untrusted content.
- **Drive envelope enforcement** — Drive reads require the enabled connector in the active envelope;
  uploads additionally require a configured non-ignored folder or shared-drive destination and a
  write-capable tier. Drive-derived Code-Act results remain marked untrusted after transformations.
- **Bounded connector polling** — Drive change pagination continues across polling cycles without
  blocking the daemon event loop, and repeated or malformed page tokens fail explicitly.

### Upgrade notes

- This minor release bumps only `@jungjaehoon/mama-os` to `0.26.0`; MAMA Core, MCP Server, and the
  Claude Code plugin keep their existing versions.

## [0.25.0] / mama-core [1.9.0] / mama-os [0.25.0] - 2026-07-22

### Added — Verified temporal owner-task reconciliation

- **Active overdue decisions** — optional temporal workorders now inspect exact-time and date-only
  owner tasks, then atomically resolve, finalize without a workflow change, or defer a bounded
  follow-up from fresh connector evidence.
- **Codex and Claude parity** — both backends use the same host-issued temporal context, role-scoped
  Code-Act surface, trusted receipt contract, retry policy, and owner-visible workorder status.

### Security and compatibility

- **Source-bound evidence** — context packets bind to the active task generation and accept only raw
  references matching that task's source event/channel. Superseded workers lose read and write
  authority before any further gateway result is returned.
- **Conservative receipt migration** — receipts from older binaries remain quarantined at
  attestation version 0; only the current source-bound transaction writes authoritative version 1.
- **Mixed-version task safety** — legacy deadline, status, and content writes advance revision/epoch
  state through compatibility triggers, while SQLite foreign keys reject orphan generations and
  effects.
- **Bounded shutdown** — temporal admission stops and open attempts are durably paused before the
  runtime waits for an in-flight worker to drain.

### Upgrade notes

- This minor release bumps only `@jungjaehoon/mama-os` to `0.25.0`; MAMA Core, MCP Server, and the
  Claude Code plugin keep their existing versions.

## [0.24.2] / mama-core [1.9.0] / mama-os [0.24.2] - 2026-07-22

### Fixed — Workorder forward compatibility

- **Version-owned workorder reads** — older MAMA OS binaries now count, claim, recover, and cancel
  only the workorder kinds they understand. Rows written by a newer version remain untouched,
  preventing downgrade crashes and preserving future work for the binary that owns it.

### Upgrade notes

- This patch bumps only `@jungjaehoon/mama-os` to `0.24.2`; MAMA Core, MCP Server, and the Claude
  Code plugin keep their existing versions.

## [0.24.1] / mama-core [1.9.0] / mama-os [0.24.1] - 2026-07-21

### Fixed — Codex report recovery and tool parity

- **Durable thread recovery** — an exact Codex app-server policy mismatch now triggers one bounded
  reset with a freshly rebuilt full policy prompt. Replacement sessions are invalidated on retry
  failure and released by their current owner ID after later failures, avoiding stale claims and
  five-minute channel stalls.
- **Operator report reliability** — report and workorder workers receive the same native Code-Act
  host bridge as Claude, with role-specific tool surfaces for board, wiki, and memory-curation
  jobs. Empty worker responses remain explicit failures instead of silent reports.
- **Connector least privilege** — Trello raw access is limited to board workorders. Owner guidance
  advertises Trello only when the current route envelope grants it, while wiki, memory-curation,
  and report routes keep their narrower connector scopes.
- **Untrusted evidence boundary** — connector and compiled evidence is treated as data rather than
  instructions before any report, wiki, task, or memory write is allowed.

### Upgrade notes

- This patch bumps only `@jungjaehoon/mama-os` to `0.24.1`; MAMA Core, MCP Server, and the Claude
  Code plugin keep their existing versions.

## [0.24.0] / mama-core [1.9.0] / mama-os [0.24.0] - 2026-07-21

### Added — Codex app-server backend parity

- **Native Codex app-server transport** — MAMA now runs Codex through one managed,
  multiplexed `codex app-server --stdio` process with durable thread IDs, explicit fresh-session
  handling, and a current runtime bootstrap after daemon restarts.
- **Native MAMA host tools for Codex** — Codex receives the same role-scoped gateway and memory
  tools as Claude, including MAMA-owned connector surfaces such as Trello. Tool calls flow through
  MAMA's canonical host bridge rather than a separate Trello app or a text-parsed MCP workaround.
- **Code-Act parity** — `code_act` is available to Codex and reuses the same role, tier, runtime,
  channel, and Reactive-envelope authorization gates as direct host-tool calls.
- **Codex configuration and UI support** — the default Codex model is `gpt-5.4`, custom model IDs
  remain selectable, and stored `codex-mcp` backend values migrate to `codex` automatically.

### Fixed

- **Turn isolation and recovery** — timed-out or late Codex turns are reconciled without cancelling
  unrelated confirmed conversations; unresolved starts trigger a bounded process recovery, and
  cancellation stops new tool callbacks and reconciles callbacks that already started before the
  turn failure is surfaced.
- **Managed runtime integrity** — Codex auth and managed configuration are repaired only when their
  content changes, instruction sources are constrained to managed roots (including symlinks), and
  external MCP secret changes safely refresh the process without leaking values in errors.
- **Fail-closed backend handling** — unknown backend names are rejected instead of silently falling
  back to Claude, while the single supported legacy alias is migrated explicitly.

### Upgrade notes

- This release bumps only `@jungjaehoon/mama-os` to `0.24.0`; MAMA Core, MCP Server, and the Claude
  Code plugin keep their existing versions.
- Existing Codex users do not need to rewrite configuration. Authenticate with `codex login`; MAMA
  synchronizes the credentials into its managed Codex home and migrates legacy backend values.

## [0.23.0] / mama-core [1.9.0] / mama-os [0.23.0] - 2026-07-18

### Added — Owner console (PR #153, Stage 0+1)

- **`owner_console` role with trust-conditional escalation** — granted per
  message ONLY when telegram + `allowed_chats` locked + 1:1 private DM all
  hold; groups never escalate; a static sourceMapping to owner_console is
  downgraded at runtime and flagged MAJOR by the code audit. `allowed_chats`
  is now the owner trust anchor (documented in the security guide).
- **Artifact hub tools** — `board_read` and `audit_findings_read` let the
  owner console answer status questions from operational artifacts instead of
  stale memory; `report_request` routes owner intent into the REAL report
  machinery (fire-and-forget on the operator lane, consume-the-hour semantics).
- **Report context carry** — the last delivered full report persists (0600,
  atomic) and is injected into owner-console turns, so the chat agent knows
  what its own system last reported.
- **Owner directive persistence** — directives stated in owner chat are
  detected and saved as memory with imperative-form Korean patterns
  (config-externalizable keywords).
- **`workerRun` primitive + `operator` global lane** — briefed fresh-session
  lane runs for host code; all operator work (reports + workers) serializes
  away from the chat lane. Per-run state moved off instance fields (RunScope).
- **Role-filtered tool advertising** — each role's prompt advertises exactly
  the tools it can execute (advertised set == executable set, tested).

### Security — PR #153

- **Memory-write secret inviolability** — `mama_save`/`mama_update`/
  `mama_add`/`mama_ingest` refuse secret-shaped content (API keys, bot
  tokens, credentials) with `secret_material_refused`; shape-based scanner
  with a fail-closed recursion depth cap; patterns assembled at runtime so no
  secret shapes exist at rest.
- **Forwarded-message provenance** — telegram forwards are wrapped as
  untrusted content with a trusted gateway metadata flag (in-band markers are
  never a trust boundary); the extractor and sensitive-wall strip gated on
  that flag.
- **Sensitive-config wall + tripwires** — sensitive config questions from
  non-owner surfaces are walled with record-only telemetry
  (observability-over-restriction; no incident-pipeline pollution).
- **Config roles hygiene** — additive default-role merge at load + prune-at-
  save (canonical compare) in both config-manager and graph-api paths, so
  persisted roles neither disable new defaults nor freeze old ones.

### Fixed — PR #154 (live-proven small repairs)

- **Korean topic slugs** — `buildDecisionId` collapses underscore runs and
  falls back to a stable topic hash for pure-non-ASCII topics (was
  `decision_______<ts>` unreadable/near-colliding ids).
- **Dual-save dedup** — when the chat agent already persisted memory in a turn
  (gateway `mama_save` in the reasoning header), the extractor safety net
  skips instead of writing a duplicate record.

### Added — Stage 2: workorder ownership (trigger-loop → operator transfer)

- **Durable workorder ledger** — the system runs (board/wiki/memory promotion)
  now flow through `operator_tasks` workorder rows (`kind='system'`, payload,
  per-occurrence idempotency keys) instead of fire-and-forget timers: a failed
  or crashed run leaves a requeueable row, never silent loss. Guarded copy-swap
  migration (BEGIN IMMEDIATE, sequence preserved, busy_timeout on both
  construction sites); owner surfaces (board/REST/gateway/badge/verifier hash)
  are kind-filtered and tamper-guarded (system rows host-managed; `failed`
  rejected externally).
- **Single consumer** — `workorder-consumer.ts`: dedicated 60s host-code timer
  (independent of `MAMA_TRIGGER_LOOP`), serial claim→await→next with tick
  re-entrancy guard, per-kind retry policy (wiki retries once; board/promotion
  self-heal on the next cycle), boot recovery for crash-stale claims, and a
  3-surface failure alarm (loud log + owner notice queue + active telegram via
  `MAMA_OPS_ALERT_CHAT`, per-kind 6h dedup). Per-kind completion hooks re-home
  the legacy post-run effects (board reconcile bracket verification re-keyed to
  the worker identity, promotion `PROMOTED` parse → `memory:promoted` chain,
  wiki NO_UPDATE reading).
- **Tri-state migration flag** — `MAMA_STAGE2_WORKORDERS=off|shadow|on`;
  `shadow` dual-runs the board only with a capture publisher
  (`reportPublisherOverride` threaded through the full execution-context chain;
  capture runs can never touch the live report store).
- **Owner visibility tools** — `workorder_request` (enqueue+ack, priority
  high) and `workorder_status` (per-kind last run/failures) on the owner
  console; code-audit warns when a customized persisted `owner_console`
  definition lacks new default tools.
- **Briefs** — worker procedure knowledge seeded to `~/.mama/briefs/`
  (`ensureBriefs()`, user edits win, no auto-upgrade — agent/user-owned after
  seeding); missing brief fails the workorder loudly.
- **Store canonicity** — owner-console instructions + tool descriptions now
  declare kagemusha as read-only project-task truth vs the native ledger, and
  `kagemusha_tasks` results carry a status-vocabulary annotation (no more
  "blocked tasks are missing" hallucinated contradictions).

### Upgrade notes

- `MAMA_STAGE2_WORKORDERS` unset = `off` = **zero behavior change**; a
  malformed value **fails the boot** (no-fallback by design). Briefs are
  seeded to `~/.mama/briefs/` only when the flag is `shadow|on`.
- The `operator_tasks` table is migrated in place on first boot (guarded
  copy-swap inside a transaction; idempotent across the daemon's two DB
  connections).
- Users who previously saved API keys/tokens into memory will now see
  `secret_material_refused` — intentional (secrets never enter memory).

## [0.22.1] / mama-core [1.8.1] / mama-os [0.22.1] - 2026-07-17

### Security

- **Telegram inbound allowlist** — the bot no longer silently accepts messages
  from any Telegram user when `telegram.allowed_chats` is unset: startup emits a
  loud SECURITY WARNING, dropped messages from non-allowlisted chats are logged
  (rate-capped per chat), and the deterministic audit flags an open inbound as
  MAJOR.
- **Untrusted-content wrapping** — connector-derived text (third-party chat
  messages) now embeds into operator report prompts and history-extractor
  passes inside explicit untrusted-content delimiters with a treat-as-data
  preamble (indirect prompt-injection mitigation).
- **Parse-error sanitization** — config parse failures reported by the audit
  carry only the first line of the error (js-yaml exceptions embed config
  source snippets, which must never reach alert payloads).

### Fixed

- **Hourly audit is deterministic code, not an LLM loop** — lands the
  2026-04-22 read-only code-audit decision: read-only checks (config parse, WAL
  and log sizes, health endpoint, persona files, alert-channel hygiene), 24h
  MAJOR-alert dedup preserved, MINOR never alerted, no auto-fix, no shell.
  MAJOR alerts flow through a direct dispatch path that cannot fabricate
  incident/denylist/RDAP artifacts, awaits delivery, and retries on the next
  run after total delivery failure. The historical manual audit route returned the
  full report (runs in ~100ms vs the prior 150-210s LLM burn per hour).
- **Security telemetry test pollution** — `MAMA_SECURITY_LOG_DIR` redirects all
  security telemetry (events, incidents, denylist artifacts); the test suite
  pins it plus `MAMA_SECURITY_ENRICHMENT=false`, so fixture events (TEST-NET
  IPs, `test-session`) never land in live logs or generate live RDAP lookups
  again.
- Security alert sender now propagates total delivery failure (all targets
  rejected) instead of resolving silently; alert messages no longer reference
  incident artifact paths for self-generated events that never wrote them.

## [0.22.0] / mama-core [1.8.1] / mama-os [0.22.0] - 2026-07-16

### Fixed

- Persona-lane agents (operator reports, chat) no longer fail with "Task ledger/Report publisher/... not configured" — the daemon persona now shares the boot-wired gateway executor (root fix for the dual-executor wiring class).
- Main-persona CLI sessions no longer expose Claude Code native built-in tools; gateway tools are the only surface (`MAMA_PERSONA_NATIVE_TOOLS=1` re-enables).
- System prompt for spawned/continued runs is now deterministic per call on BOTH backends (claude spawn, codex thread-start developer-instructions) — previously any lane's new process could inherit the last caller's prompt.
- Operator report envelopes now budget the full multi-turn run (`MAMA_REPORT_WALL_SECONDS`, default 900s, min 60, max 1800); runs whose envelope expires mid-run abort loudly (operator lane) or log loudly (chat) instead of silently losing every end-of-run write.
- Operator reports run STATELESS (fresh session per run) — the previous continuous session accumulated gather context until runs outlived their envelope (measured 146s→521s growth). The heavy message gather is delta-anchored at the last successful report (`report-schedule-state.json`).
- Concurrent lanes can no longer cross-route prompts or wipe each other's pending tool results (per-call session routing replaces shared setSessionId mutation).
- The memory agent shares the boot executor and the boot MAMA API instance (no second API/adapter stack against the same DB).

## [0.21.0] / mama-core [1.8.1] / mama-os [0.21.0] - 2026-07-12

### Added

- **Operator board at `/ui`** — New Kagemusha-style React viewer served next
  to the legacy `/viewer`: agent-published report slots render live over SSE
  (DOMPurify + `script-src 'self'` CSP), with trigger stat cards and an owner
  veto tray backed by the new `/api/operator` endpoints. Report slots now
  persist across daemon restarts (`~/.mama/report-slots.json`).
- **Task truth on the board** — The dashboard agent reads real task lifecycle
  state (`pending`/`in_progress`/`review`/`done`) through the kagemusha bridge
  query tools instead of guessing status from message archaeology. Badges map to
  the actual status, and the kagemusha query tools are exposed to tier 2/3
  code-act sandboxes.
- **Four-slot board authoring** — The dashboard agent publishes all four slots
  (briefing, action required, decisions, pipeline) in one `report_publish` call
  using a shared card/badge HTML vocabulary; the scheduled full report publishes
  the same slots (Kagemusha's dual-output mechanism).
- **Wiki v5: daily journal + lessons** — The wiki's purpose narrowed to what the
  board cannot do: an append-only daily note per day (`daily/YYYY-MM-DD.md` with
  Progress/Decisions/Issues/Lesson-candidates sections, every bullet cited) and
  durable lesson pages (`lessons/clients|process|system`) that accumulate
  evidence on recurrence and get superseded instead of deleted. Obsidian CLI
  calls are pinned with `vault=<name>` so wiki writes can never land in a
  personal vault, and nested pages use the `path=` contract.
- **Scheduled memory promotion** — A curation pass (default every 6h, manual
  `POST /api/memory/promote`) has the memory agent promote durable judgments
  (pricing/scope agreements, standing client preferences, process rules) from
  recent channel data into decisions. Task lifecycle states never become
  memories. A successful run emits `memory:promoted`, which triggers the wiki
  compile — reviving the poll → promote → wiki chain.
- **Trigger success circuit** — Owner reports now name the fired triggers they
  actually drew on (machine trailer, stripped before delivery and validated
  against the window); cited triggers earn a `succeeded` outcome only after the
  report is delivered. Evolution is no longer elimination-only.
- **Near-duplicate trigger gate** — The author pass rejects proposed triggers
  whose keyword set is a subset/superset of an existing trigger's or overlaps at
  Jaccard >= 0.6 in the same scope (day-1 live data showed 65% of fires were
  co-fires of overlapping triggers).
- **Audit alert dedup** — The hourly conductor audit diffs findings against
  `~/.mama/state/audit-findings.json` and re-alerts a MAJOR finding only when it
  is new, escalated, or 24h stale; MINOR findings never ping the owner, and the
  audit never writes memory.
- **Unconditional multi-slot report publishing** — `report_publish` is no longer
  gated on the dashboard agent being configured and no longer drops every slot
  except `briefing`; `createReportPublisher` is the single write path (64KB/slot,
  24-slot caps, loud skips) reused by the heartbeat briefing writer.
- **Message-router memory policy opt-ins** — Added `memory_policy.implicit_recall`
  and `memory_policy.implicit_legacy_context_search`, plus matching environment
  variable overrides, so startup-prompt memory recall and legacy context search
  remain explicit local choices instead of default gateway behavior.
- **vNext release-readiness guide** — Added an opt-in rollout checklist that records
  the remaining migration, real local smoke, privacy, dogfood, and review gates
  before vNext can become the default runtime.

### Changed

- **Report attribution discipline** — Both report framings now state that a room
  is never a person and a sender is never a room; unclear identity is written as
  "(sender unclear)" instead of guessed.
- **Wiki novelty check is recency-based** — The wiki decides "is anything new"
  from the no-query recency list instead of a semantic packet, which silently
  dropped cross-language items; `context_compile` stays for enrichment only.
- **PII check branch-diff mode** — Added `scripts/check-pii.sh --base <ref>` so
  release-readiness PRs can scan committed branch diffs, not only staged pre-commit
  changes.

### Removed

- **vNext runtime stub** — The opt-in vNext rebuild was removed; the trigger
  loop (agent-authored triggers, fire → recall → situation reports) is the
  operator runtime. Earlier Unreleased notes about keeping vNext opt-in are
  superseded by this removal.

### Security

- **Public-tree PII scrub and history rewrite** — Personal identifiers were
  removed from the working tree and the entire git history was rewritten
  (filter-repo) so the public repository carries no personal or project data;
  personal configuration lives only under `~/.mama`.

## [0.20.1] / mama-core [1.7.0] / mama-os [0.20.1] - 2026-05-04

### Added

- **Context Compile V0 release surface** — Added append-only `context_packets`,
  deterministic source readers/policy, `context_compile` gateway/API surfaces, and the
  `@jungjaehoon/mama-core/context-compile` package export so workers can compile
  selected/rejected/missing evidence for a task
- **Managed agent context packets** — Default `dashboard-agent` and `wiki-agent` Code-Act
  allowlists, personas, and scheduled prompts now prefer `context_compile` before `mama_search`
  fallback for packet-backed briefings and wiki compiles
- **Trusted context-packet saves** — `mama_save` can now attach a trusted `context_packet_id`
  from the active envelope/model run, preserving source refs from compiled context through memory
  provenance
- **Raw-backed connector memory ingest** — Added deterministic raw-backed memory candidate
  builder and ingest path so connector evidence becomes scope-bound memory without LLM
  extraction, with isolation tests against the case and decision stores

### Fixed

- **Code-Act policy hardening** — `/api/code-act` now fails closed unless the resolved agent exists
  and explicitly opts into Code-Act, and request allow/deny lists can only narrow the configured
  per-agent gateway policy
- **Code-Act allowlist deny-by-default** — Agents that resolve to no allowed tools are rejected
  instead of being widened to wildcard, and `intersectAllowedToolPolicies` distinguishes undefined
  (fallback) from explicit empty arrays (deny-all) so a wildcard request cannot unblock a fully
  restricted policy
- **Context boundary hardening** — Direct compiler/source-reader calls now clamp `as_of` and
  range to active boundaries, preserve tenant boundaries, reject blank `as_of` values, and block
  Tier 3 `context_compile` writes
- **Trusted provenance fail-closed paths** — `mama_save` rejects present-but-invalid
  `context_packet_id` values (non-string, empty, or whitespace) with `context_packet_denied`
  instead of silently dropping provenance, and `context_compile` Tier-3 detection now checks the
  envelope and agent context independently so a non-Tier-3 fallback cannot mask a Tier-3 envelope
- **Source reader consistency** — `readGraphCandidates` fails closed when connectors is an
  explicit empty array, both raw and graph readers run `normalizeTimeFilters` for parity with
  memory reads, and the graph reader trims whitespace-only `source_id` values
- **Global scope id migration** — Memory and raw context readers now match legacy
  `('global', 'global')` bindings alongside the canonical `('global', 'system')` sentinel so
  records written before the alignment remain visible through `context_compile`
- **Wiki-agent feature gating** — `normalizeLegacyMultiAgentConfig` only backfills the built-in
  `wiki-agent` when `config.wiki.enabled` is true, matching runtime provisioning by `runAgentLoop`
  and api-routes-init
- **Connector tenant visibility** — `bindConfiguredScope` now stamps a default tenant alongside
  the project scope so configured-channel raw evidence is no longer filtered out of context
  packets by the default tenant boundary
- **Envelope key TOCTOU** — `loadOrCreateLocalEnvelopeSigningKey` uses an atomic `wx`-flag write
  with EEXIST handling instead of a non-atomic `existsSync`+write, so concurrent processes
  converge on the first key written instead of overwriting each other
- **Raw-backed save validation** — Raw-backed memory ingest now requires an explicit
  `success: true` and non-empty `id` from `saveMemory` before counting a row as saved
- **Managed dashboard persona broader fallback** — Dashboard persona v8 now falls back to
  `mama_search` on any non-success `context_compile` result, not only when the worker envelope is
  missing

## [0.20.0] / mama-core [1.6.0] / mcp-server [1.14.0] / plugin [1.10.0] - 2026-05-01

### Added

- **Reactive runtime envelopes** — Gateway and worker tool calls now carry signed runtime
  envelopes, scope snapshots, and mismatch audit rows so agents operate inside an explicit
  permission boundary instead of relying on prompt-only intent
- **Memory provenance foundation** — Memory writes can preserve trusted origin metadata including
  agent id, envelope hash, gateway call id, model run id, source refs, scope bindings, and
  provenance audit/backfill helpers
- **Model run and tool trace ledger** — Added adapter-scoped model run stores, tool trace stores,
  replay compatibility helpers, and lifecycle hardening for reconstructing what an agent did
- **Worker context APIs** — Added unified raw search, agent situation packets, and worker graph/entity
  APIs so subordinate agents can read bounded evidence without manually stitching DB internals
- **Twin edge ledger** — Added first-class twin edges with ref validation, visibility rules, and
  graph provenance tests for durable relationships between memory, raw, entity, and case refs
- **Strict memory search controls** — `mama_search`, MCP search, and `mama.suggest()` now accept
  `strict`, `strictness`, `threshold`, `disableRecency`, `includeRelated`, `topicPrefix`,
  `minLexicalSupport`, `diagnostics`, and `scopes` so agents can choose recall-friendly,
  balanced, or strict retrieval per request
- **Retrieval diagnostics** — Search results can now expose lexical/entity/scope/graph support,
  vector-only status, strictness rejection counts, and contributing-leaf diagnostics so operators
  can see why a result was included instead of trusting a broad vector match

### Changed

- **North Star shifted toward bounded context** — MAMA now treats memory as one substrate inside a
  larger local runtime for permission-scoped, provenance-backed agent context
- **Standalone gateway execution** — Gateway tool execution and delegation were split into clearer
  pipeline modules, with envelope context propagated through internal calls and Code-Act paths
- **Raw connector indexing** — Connector raw stores now keep unified indexes and provenance so raw
  rows can be queried and traced as evidence, not just treated as ingest byproducts
- **Search quality pipeline** — Strict search options now flow through MCP and standalone handlers
  into `mama.suggest()` and `recallMemory()`, including the memory_v2 fusion/rollup path, wiki
  hits, graph-expanded hits, and learned-ranker metadata
- **Standalone search scope handling** — `mama_search` now defaults to the active envelope scopes
  and rejects out-of-envelope caller scopes before they reach core memory search

### Fixed

- **Envelope and provenance review gaps** — Hardened reactive envelope issuance, public health vs
  authenticated status separation, gateway scope mismatch logging, model-run replay contracts,
  situation packet visibility, graph visibility, alias replay, and graph API internal error
  sanitization
- **Vector-noise leaks in strict search** — Strict and balanced modes no longer allow vector-only
  fallback, wiki vector hits, or graph-expanded rows through without independent relevance
  confirmation
- **Persistent CLI process buildup** — Standalone now reclaims idle persistent Claude processes,
  preserves active tool-result leases, and makes `mama stop` process discovery safer under large
  process tables

## [0.19.1] / mama-core [1.5.0] / mcp-server [1.13.0] - 2026-04-20

### Added

- **Case-first memory substrate** — Added the case-first schema, write paths, timeline range reader, freshness sweeper, merge/split flows, corrections, composition overrides, and MCP case timeline tool for bounded case narrative access
- **Canonical entity substrate foundation** — Added first-class entity types, errors, normalization,
  persistence, candidate generation, resolution rules, recall bridge wiring, and audit metrics for
  multilingual canonical identity handling across MAMA core
- **Entity review and audit APIs** — Added standalone candidate review flows, entity audit queue and
  runner paths, and authenticated `/api/entities/candidates*` and `/api/entities/audit/*` routes
- **Entity benchmark and synthetic audit fixtures** — Added gold canonical identity fixtures,
  cross-language alias fixtures, perturbation/replay samples, and benchmark coverage for entity
  candidate and audit quality gates
- **Entity operations runbook and viewer design** — Added the entity substrate operations runbook
  plus a dedicated operations-viewer design for Feed, Lineage, Entities, Review, Integrity, and
  Memory surfaces

### Changed

- **Learned ranker + suggest integration** — `mama.suggest()` now exposes learned-ranker metadata, respects `rerankWithLearned`, preserves memory source types for fallback rows, and keeps graph expansion counts aligned with the returned result set
- **Standalone Claude auth detection** — standalone install/init/setup/run/status flows now prefer `claude auth status` for Claude Code login detection, while preserving the legacy `~/.claude/.credentials.json` fallback for older environments
- **Slack-to-entity ingest path** — Connector ingestion now preserves raw provenance into
  `entity_observations` so connector evidence can be traced from raw rows through observations and
  downstream entity workflows
- **Canonical recall integration** — `recallMemory()` now probes canonical entities through the
  recall bridge under `MAMA_ENTITY_PROJECTION_MODE`, keeping `off`, `shadow`, and `dual-write`
  modes distinct and reviewable
- **Entity audit runtime packaging** — Standalone audit runs now resolve packaged runtime fixtures by
  default instead of depending on test-only paths

### Fixed

- **Review follow-up hardening** — Membership unpin now clears manual-pin metadata, freshness writes refresh `freshness_checked_at` without mutating stable scores, drifted-case listings exclude terminal rows, and exact-merge lineage adoption no longer floats async work inside sync transactions
- **Standalone auth UX** — postinstall and setup no longer falsely warn about missing Claude Code auth when `claude auth status` is valid, and release/setup docs now describe the actual login path (`claude auth login`)
- **Entity review follow-up hardening** — Review handlers now prefer stable actor UUID identity,
  validate byte-sized request bodies, resolve alias-backed evidence correctly, and fail loudly on
  malformed persisted audit metrics
- **Observation row validation** — Entity observation parsing now rejects missing or malformed
  optional columns instead of coercing undefined values into silent fallbacks
- **Embedding-backed candidate preservation** — Zero-score blocked pairs are no longer discarded
  when an embedding scorer is available, allowing cross-language recovery during candidate ranking

## [0.19.0] - 2026-04-12

### Added

- **Managed agent lifecycle foundation** — Added DB-backed `agent_versions`, `agent_metrics`, and `agent_activity`, plus managed-agent CRUD/version/metrics APIs for create, update, compare, archive, and history flows
- **Agents viewer surface** — Added the Agents tab with list/detail flows for Config, Persona, Tools, Activity, Validation, and History, including deep links, create modal, status badges, and activity summary integration
- **Agent to Viewer command channel** — Added UI command queue, page-context reporting, `viewer_state`, `viewer_navigate`, and `viewer_notify` so the frontdoor agent can inspect and steer the same Viewer surface the user is using
- **Validation session system** — Added validation session migrations, store/service APIs, summary/history/session detail/compare/approve routes, and Viewer baseline approval flows
- **Agent testing and runtime sync** — Added `agent_test` scoring, validation-session linkage, managed-agent runtime sync helpers, and config/persona hot-reload wiring for `agent_create` and `agent_update`
- **OS Agent same-view groundwork** — Exposed `os-agent` as a managed system agent and expanded Viewer context for agents, wiki, dashboard, feed, settings, and other same-view surfaces
- **Mobile daemon CLI coverage** — Added regression coverage for the mobile Claude daemon stream-json spawn flags and UUID session handling

### Changed

- **Frontdoor alignment** — Viewer-facing traffic now prefers `os-agent` as the user-facing frontdoor while conductor remains the system audit/background role, with viewer/system lanes separated to prevent audit traffic from blocking the frontdoor
- **Validation contract hardening** — Validation summary/history/compare/approve flows now validate agent ownership, trigger compatibility, baseline selection, session scoping, and API error handling against the shipped store shape
- **Viewer context and routing** — Dashboard, Agents, Memory, Wiki, Feed, Logs, Settings, and chat-shell flows now publish clearer page context and route selection so agent replies can stay grounded in the user’s visible state
- **Agent activity and telemetry** — Scheduled audit, wiki, dashboard, memory, delegate, and agent-test flows now record activity/validation data through the shared agent telemetry path
- **Viewer build hygiene** — Standalone build now clears stale `public/viewer/js` outputs before recompiling, preventing deleted modules from shipping accidentally
- **Release docs alignment** — README, roadmap/design docs, viewer docs, and landing-page copy now describe the shipped agent-management, validation, and post-playground viewer model

### Fixed

- **Agent backend and tool handling** — Managed-agent backends now support `claude`, `codex`, `codex-mcp`, and `gemini`, viewer-only mutations are guarded consistently, and alias/canonical agent ids resolve correctly during updates and tests
- **Validation and telemetry resilience** — Agent tests, delegations, and scheduled runs no longer fail just because telemetry persistence fails, and started validation sessions are cleaned up or finalized more consistently
- **Activity and metrics correctness** — Version writes are serialized, response averages aggregate instead of overwrite, terminal outcomes drive summaries, audit failures count toward error streaks, and activity rows preserve run metadata
- **Viewer state and safety** — Fixed stale detail/list context races, approval refresh issues, page-context leakage, keyboard accessibility gaps, wildcard tool-permission preservation, and multiple XSS-prone unescaped render paths
- **Same-view wiring** — Wired the active UI command queue into the executor path actually used by OS agent flows so page lookup, navigation, and same-view context operate through the live Viewer channel

### Removed

- **Legacy viewer surfaces** — Deleted the old Playground/Skills viewer modules, removed playground template assets, and stopped serving legacy root viewer asset aliases such as `/manifest.json`, `/viewer.css`, and `/js/utils/*`
- **Legacy playground runtime artifacts** — Archived the old user playground skill/workspace assets out of the active runtime path to stop stale prompt injection and viewer references

## [0.18.2] - 2026-04-10

### Fixed

- **Cloudflare Tunnel auto-trust** — Requests through Cloudflare Tunnel with CF Access identity headers are now automatically trusted without requiring `MAMA_TRUST_CLOUDFLARE_ACCESS` environment variable. Peer must be localhost (tunnel by definition)

## [0.18.1] - 2026-04-10

### Fixed

- **Config migration** — Existing users with `e5-small` (384-dim) config are automatically migrated to `e5-large` (1024-dim) on startup. Added `configVersion` field with versioned migration framework
- **npx install** — `npx @jungjaehoon/mama-os init` now works. Added `mama-os` bin alias to match scoped package name

## [0.18.0] - 2026-04-10

### Added

- **Knowledge Agents** — Conductor orchestrates Dashboard Agent (project briefings), Wiki Agent (Obsidian knowledge compilation), and Memory Agent (automatic decision extraction). Agents delegate via `delegate()` gateway tool with optional skill injection (`~/.mama/skills/{skill}.md`)
- **Viewer redesign** — Dashboard (project intelligence), Feed (connector stream), Wiki (Obsidian editor), Memory (1000+ node graph with neighbor expansion, hover labels), Logs (full-featured daemon viewer with stats/pins/export/WebSocket), Settings (connectors, agents, cron, token budget). Floating chat on all tabs
- **Delegate gateway tool** — `delegate(agentId, task, background?, skill?)` replaces DELEGATE:: text parsing. Retry with exponential backoff (3 attempts), channel history injection on crash recovery, tier-based permission control
- **OS Agent mode** — Conductor delegates specialized work to sub-agents. Sub-agent tools (report_publish, wiki_publish, obsidian) blocked on Conductor to enforce delegation
- **Obsidian wiki integration** — Wiki agent compiles knowledge into Obsidian vault via CLI. Search-before-write prevents duplicates. Change detection skips compilation when no new information
- **Agent audit system** — Hourly audit cron job, agent activity timeline in Logs tab, agent notices API
- **Kagemusha query tools** — `kagemusha_overview`, `kagemusha_entities`, `kagemusha_tasks`, `kagemusha_messages` for progressive business data exploration
- **Claude Code connector** — Plugin hooks feed coding session context into the connector framework
- **Graph improvements** — 1000 node limit, neighbor expansion on click, zoom-independent hover labels, physics optimization
- **start.ts refactoring** — Extracted into 14 focused modules under `src/cli/runtime/` (agent-loop-init, api-routes-init, api-server-init, connector-init, daemon, gateway-init, gateway-wiring, mama-core-init, memory-agent-init, metrics-init, scheduler-init, server-start, shutdown, utilities)

### Changed

- **Playground system removed** — Playground tab, CRUD API, template seeding, playground_create tool all deleted. Log viewer moved to `/viewer/log-viewer.html` (full 1399-line feature set preserved)
- **SQLite driver unified** — Standalone migrated from `node:sqlite` to `better-sqlite3`, aligning with mama-core. Node.js 22.13+ no longer required
- **Source code English conversion** — 230 → 93 Korean lines in source. Pre-commit hook blocks new Korean in .ts files
- **Multi-agent handlers simplified** — Removed DELEGATE:: text parsing, delegation-format-validator, multi-agent-base. Delegation now routes through gateway tool exclusively
- **Plugin mama-core dependency** — Changed from `"^1.3.0"` (npm registry) to `workspace:*` (local build). Fixes stale e5-small model resolution

### Fixed

- **mama_save null ref** — `agent-loop-init.ts` was creating AgentLoop without passing `executorOptions` (4th arg), leaving `GatewayToolExecutor.mamaDbPath` undefined
- **Logs tab iframe** — Empty `src=""` attribute caused browser to resolve current page URL, making the load check always fail
- **Dashboard/Wiki agents not delegatable** — Were created as separate AgentLoops in api-routes-init instead of being registered in multi-agent config

### Security

- **All API routes protected** — 7 previously unprotected routes (`/api/sessions`, `/api/logs/daemon`, `/api/workspace/skills`, etc.) now require `requireAuth`
- **IP ban on honeypot hit** — Probes to `.git`, `.env`, `wp-login.php`, `mama-memory.db` trigger immediate 15-minute IP ban + tarpit
- **IP ban on auth failure** — 5 authentication failures within 5 minutes → automatic 15-minute IP ban
- **Banned IP rejection** — Enforced at both security middleware and requireAuth levels
- **X-Frame-Options hardened** — Only `/viewer/log-viewer.html` allows SAMEORIGIN; all other paths DENY

## [0.17.0] - 2026-04-07

### Added

- **Connector Framework** — plugin-based architecture for connecting MAMA OS to external data sources. `IConnector` interface, `ConnectorRegistry` (dynamic loading), `PollingScheduler` (batch polling with state persistence), `RawStore` (per-connector SQLite evidence storage). Source role classification: truth, hub, deliverable, spoke, reference. Shared `gws-utils.ts` utility for Google Workspace CLI commands (Gmail, Calendar, Sheets, Drive)
- **13 Connectors** — Slack (Web API), Telegram (Bot API), Discord (REST API), Chatwork (API), iMessage (local DB), Gmail (gws CLI), Calendar (gws CLI), Notion (API), Obsidian (local vault), Kagemusha (kagemusha.db reader), Sheets (gws CLI, truth source), Trello (REST API, truth source), Drive (gws CLI, deliverable tracking)
- **Truth-first 3-pass extraction** — Pass 0: structured data (spreadsheet/kanban) → `ProjectTruth` snapshot (no LLM). Pass 1: cross-source activity merged by timestamp + truth context → LLM extraction. Pass 2: spoke channels linked to projects via context. Functions: `buildProjectTruth`, `buildActivityExtractionPrompt`, `buildSpokeExtractionPrompt`
- **Batch polling** — `PollingScheduler.pollAll()` collects from all connectors, classifies by source role, and feeds unified 3-pass pipeline
- **CLI: `mama connector`** — `add/remove/list/status` commands for managing connectors. Config at `~/.mama/connectors.json`
- **Memory kinds: task, schedule** — `mama-core` MEMORY_KINDS extended to support project task tracking and schedule events from connectors
- **DB migration 025** — adds `kind` CHECK constraint for `task` and `schedule` values in the decisions table

### Changed

- **search_decisions_and_contracts** — migrated from inline handler in `server.js` to `src/tools/search-decisions-and-contracts.js` (single source of truth)

## [0.16.1] - 2026-04-07

### Fixed

- **Telegram gateway: 0 vulnerabilities** — migrated from `node-telegram-bot-api` (8 vulnerabilities via deprecated `request` chain) to `grammY` (1.42.0). Zero npm audit issues. Package count reduced 372 → 244
- **MCP protocol scopes wiring** — `server.js` inline tool definitions were missing `scopes` and `event_date` parameters. `src/tools/` files had them but were not connected to the MCP protocol handlers. Now `save` and `search` MCP tools correctly pass scopes + event_date to mama-core
- **Default embedding model** — changed from `Xenova/multilingual-e5-small` (384-dim, ~113MB) to `Xenova/multilingual-e5-large` (1024-dim, ~560MB) to match production usage across all packages, docs, and tests

## [0.16.0] - 2026-04-06

### Added

- **MemoryBench benchmarking framework** (`packages/memorybench/`) — pluggable provider/benchmark/judge framework for objectively measuring memory retrieval quality. Supports MAMA, Mem0, SuperMemory, Zep, filesystem, and RAG providers against LongMemEval (500 questions, 6 categories). Pipeline: ingest → index → search → answer → evaluate → report with checkpoint/resume. Web UI for real-time visualization and run comparison. MemScore composite metric (accuracy / latency / context tokens)
- **Vector-first recall with lexical augmentation** (`mama-core`) — `recallMemory()` now uses vector search as primary retrieval path instead of truth text matching. Added FTS5 BM25 lexical search with `lexicalScoreToConfidence()` normalization for hybrid vector+lexical ranking. Fixes the root cause of near-random retrieval when conversations were stored as single blobs
- **Claude CLI extraction pipeline** — benchmark uses `ingestConversation()` with Claude CLI for typed memory extraction (fact/preference/decision/lesson/constraint), giving each fact its own embedding for precise retrieval. No API key needed
- **Memory core infrastructure** — scoped memory system with typed records (preference, fact, decision, lesson, constraint), truth projection for recall filtering, evolution engine with automatic graph edge resolution, and channel summary state management. SQLite migrations 014-023. 16 test files, 59 tests.
- **Candidate-driven memory writer agent** — when you say "기억해" or "we decided X," MAMA now reliably catches and saves it. A deterministic `SaveCandidateExtractor` pre-filters turns for durable memory candidates (Korean + English), then a writer-only memory agent searches related memories, resolves topic relationships, and saves with scope bindings. Replaces the previous audit-only flow that could silently skip explicit decisions.
- **Memory agent dashboard API** — `/api/memory-agent/stats` and `/api/memory-agent/dashboard` expose candidate lifecycle metrics (turnsObserved, acksApplied/Skipped/Failed), channel tracking, and recent extraction activity
- **Scoped memory saves** — `mama_save` now forwards scope refs (project, channel, user, global) through the full chain from agent persona to mama-core `saveMemory()`, preventing cross-scope pollution
- **Strongly-typed scope refs** — `ScopeRef` type with `MemoryScopeKind` union replaces bare `{ kind: string; id: string }` across standalone types, catching invalid scope names at compile time
- **event_date temporal tracking** — `decisions` table now stores when events actually occurred (migration 024). Threaded through `ingestConversation(sessionDate)` → `saveMemory(eventDate)` → DB. Search API returns `event_date` in results
- **Tool-use answer phase** (`memorybench`) — LLM re-searches via `mama_search` gateway tool when initial results are insufficient. Question-type-specific prompts. LongMemEval 100Q: 78% (static) → 93% (tool-use)
- **Memory agent persona v5** — temporal marker extraction: relative time (yesterday, last week) → ISO 8601 `event_date` in `mama_save`
- **MCP v2 API integration** — all MCP tools (`save_decision`, `recall_decision`, `suggest_decision`, `list_decisions`) now accept `scopes` parameter for scope-based memory isolation. `save_decision` also accepts `event_date`. New `ingest_conversation` MCP tool for importing conversations. Plugin `save_decision` updated with scopes + event_date

### Fixed

- **Vector search blocked by text matching** — `recallMemory()` used `queryRelevantTruth` as primary path which returned all decisions by update time, not query relevance. Vector search is now primary with truth status as post-filter
- **Similarity scores hardcoded to 1** — `suggest()` now returns actual cosine similarity instead of hardcoded value, enabling meaningful ranking
- **Extraction CLI session ID** — Claude CLI requires UUID format for `--session-id`; was using string `'extraction-cli'` causing silent extraction failures

### Changed

- **Graph API pagination** — `/api/graph` now returns `decision_preview` (220 chars) instead of full decision text, with `?limit=N` (default 300, max 1000) and `?full=true` for unbounded fetch. Viewer disables physics simulation above 400 nodes for performance
- **Memory agent persona** — rewritten from auditor to writer role; resolves "save when in doubt" vs "prefer quarantine" contradiction; now instructs agent to parse and include scopes when calling `mama_save`
- **Memory agent isolation** — `blockedTools` expanded to include Grep, Glob, Edit alongside Read, Write, Bash for defense-in-depth
- **Search quality overhaul** — LongMemEval benchmark 58% → 88% (static) → 93% (tool-use, 100Q) via RRF fusion, FTS5 BM25, event_date tracking, tool-use answer with entity-broadening search, question-type prompts, and session boundary isolation
- **better-sqlite3 restored for FTS5** — `node:sqlite` (introduced in 0.14.0) lacked FTS5 support needed for BM25 lexical search; better-sqlite3 was rolled back as the SQLite runtime to enable hybrid vector+FTS5 retrieval
- **GitHub Actions runtime refresh** — CI, publish, release, pages, and marketplace sync workflows now use current `actions/checkout`, `actions/setup-node`, and `pnpm/action-setup` releases; GitHub release creation moved from `softprops/action-gh-release` to `gh release create` to avoid deprecated Node 20 action runtimes in future runs

## [0.14.5] - 2026-03-24

### Fixed

- **npx broken in pnpm workspace** — removed `.npmrc` settings (`script-shell`, `unsafe-perm`, `enable-scripts`, etc.) that were added for native module builds no longer needed, which broke `npx` bin resolution and prevented MAMA MCP plugin from connecting when Claude Code was opened in the MAMA project directory

## [0.14.4] - 2026-03-24

### Added

- **Telegram gateway integration** — production-ready Telegram bot support ported from internal project with full platform parity alongside Discord and Slack (#58)
  - **2-stage message dedup** — message_id (60s TTL) + content signature (5s TTL) prevents duplicate processing on polling reconnect
  - **Group chat filtering** — bot only responds to @mentions, /commands, and reply-to-bot in group chats
  - **Sticker support** — receive stickers as `[sticker: emoji]` text; send stickers via `telegram_send(sticker_emotion)` with emotion-to-emoji mapping and sticker set cache
  - **ToolStatusTracker streaming** — real-time tool progress display using the same PlatformAdapter pattern as Discord/Slack
  - **Typing indicator** — 4-second refresh interval during message processing
  - **`telegram_send` tool** — agents can send messages, files, and stickers to Telegram chats
  - **Platform parity** — health check, security alert delivery, and CronResultRouter all include Telegram
  - **Polling hardening** — IPv4 forced, polling_error handler, periodic dedup cleanup timer, bot cleanup on start failure
  - **Markdown fallback** — retries as plain text on 400 errors only

## [0.14.2] / mama-core [1.3.2] / mcp-server [1.9.2] / plugin [1.8.2] - 2026-03-14

### Fixed

- **Cloudflare Access external auth** — Standalone now supports an explicit `MAMA_TRUST_CLOUDFLARE_ACCESS=true` mode so trusted Cloudflare Tunnel/Access requests with validated Access identity headers can reach protected `/api/*` routes without also requiring a separate Bearer token; direct remote requests and untrusted forwarded headers remain blocked

## [0.14.3] / mama-core [1.3.3] / mcp-server [1.9.3] / plugin [1.8.3] - 2026-03-14

### Fixed

- **Cloudflare Access WebSocket trust** — external chat sessions behind Cloudflare Zero Trust now apply the same trusted Access identity checks to `/ws` upgrades that were added for `/api/*`, so viewer chat no longer fails with repeated `1006` reconnect loops after Access login
- **Cloudflare Access operator guidance** — security, deployment, standalone setup, mobile access, and standalone README docs now explain when to use `MAMA_TRUST_CLOUDFLARE_ACCESS=true` versus `MAMA_AUTH_TOKEN`

## [0.14.0] / mama-core [1.3.0] / mcp-server [1.9.0] / plugin [1.8.0] - 2026-03-14

### Security

- **Default-deny external API hardening** — sensitive `/api/*` reads now require auth consistently, non-local WebSocket upgrades are rejected, and trusted proxy checks prevent spoofed `cf-connecting-ip` / `x-forwarded-for` attribution
- **Security event pipeline** — unauthorized requests, SSRF blocks, risky Bash patterns, honeypot hits, and WebSocket violations now write structured JSONL events with client IP metadata, alert fan-out, incident summaries, and abuse-report drafts
- **Tarpit + honeypot response** — repeated probing and known trap paths now trigger delayed responses, evidence retention, and denylist candidate generation for Cloudflare/WAF workflows

### Changed

- **SQLite runtime** — all shipped packages now use Node's built-in `node:sqlite`; `better-sqlite3` support and prebuild handling were removed
- **Node.js baseline** — all public packages now require Node.js 22+
- **Plugin/MCP install path** — first-run setup no longer depends on compiling SQLite native addons; Codex and Claude clients use the same shared SQLite file through `node:sqlite`
- **Codex MCP bootstrap** — Standalone now bootstraps its internal `CODEX_HOME` from `~/.codex/auth.json` when needed, so `codex-mcp` startup works on fresh MAMA installs without manual copy steps

### Fixed

- **Codex MCP backend startup** — fixed `Process not running` failures caused by missing internal `CODEX_HOME`
- **Daemon shutdown path** — `mama stop` now completes the embedded server shutdown flow, cancels the initial heartbeat timeout, drains in-flight agent work, and avoids the previous `libc++abi` abort from forced shutdown on pending SQLite/fs cleanup
- **Live database compatibility** — Codex-installed MCP server verified against the existing `~/.claude/mama-memory.db` for search, decision save, checkpoint save, and checkpoint load without `better-sqlite3`

## [0.13.3] - 2026-03-12

### Fixed

- **Setup wizard stuck on onboarding screen** — After onboarding completed, browser stayed on `/setup` instead of redirecting to `/viewer`. Now detects onboarding completion by checking for `USER.md` + `SOUL.md` files and sends redirect
- **Remove dead custom tool handlers from setup wizard** — CLI handles all tool execution directly; removed unused `createAllOnboardingToolsWithHandlers` and `createSetupTools` references

## [0.13.2] - 2026-03-12

### Fixed

- **Onboarding prompt leaking into OS agent** — `COMPLETE_AUTONOMOUS_PROMPT` was injected into the OS agent's system prompt when persona files were missing. Onboarding is now handled exclusively by the Setup Wizard (`/setup`)
- **Setup wizard config alignment** — Setup wizard now reads `model`, `dangerouslySkipPermissions`, and `requestTimeout` from `config.yaml` instead of hardcoding, matching the agent loop's config path

## [0.13.1] - 2026-03-12

### Fixed

- **Setup wizard authentication failure** — Setup wizard was the only component using OAuth direct API (`ClaudeClient`), causing "credentials not found" errors when `~/.claude/.credentials.json` was missing. Replaced with `PersistentCLIAdapter` (CLI subprocess) to match agent loop behavior

## [0.13.0] - 2026-02-26

### Added

- **Cron worker isolation** — cron jobs now execute in a dedicated `CronWorker` (separate `PersistentClaudeProcess` with Haiku model), completely decoupled from the OS agent. Eliminates 300s session timeout when OS agent is busy with long-running tasks
- **CronResultRouter** — delivers cron results directly to gateways via EventEmitter, bypassing the OS agent entirely. Supports `discord`, `slack`, and `viewer` channel routing
- **Job channel configuration** — new `channel` field in cron job config (`discord:channelId`, `slack:channelId`, `viewer:sessionId`) for result delivery routing
- **Cron API security validations** — channel format validation (known gateways only), prompt length limit (10,000 chars), and tool restriction (`Bash`, `Read`, `Write`, `Glob`, `Grep` only)

### Changed

- **Cron lane removal** — removed cron-specific lane logic from `agent-loop.ts`; cron jobs no longer flow through the lane system
- **Scheduler callback signature** — `CronScheduler.setExecuteCallback()` now receives `(prompt, job)` instead of a single string

### Security

- **CronWorker tool restriction** — `allowedTools` limits cron execution to safe tools only, preventing RCE via prompt injection
- **Channel IDOR prevention** — API validates channel format and rejects unknown gateway names

## [0.12.2] - 2026-02-26

### Fixed

- **Viewer conversation history loss on refresh** — user messages now saved to DB immediately before agent loop; streaming responses flushed every 5 seconds via `flushStreamingResponse()`; session lock released only after final persistence to prevent out-of-order turns
- **localStorage key tied to sessionId** — changed to channel-based fixed key (`viewer_mama_os_main`); history survives server restarts and session ID changes
- **Server history replacing local history** — `displayHistory()` now merges server + local history by timestamp instead of full DOM replacement
- **isAlive check preventing session resume** — viewer now uses server session regardless of `isAlive` flag
- **localStorage history limit** — increased `maxHistoryMessages` from 50 to 200; `displayHistory()` merge respects cap to prevent overflow

### Improved

- **Gateway tools discoverability** — `gateway-tools.md` now explicitly connects `mama_save`/`mama_search` ↔ `code_act`, with usage examples and callouts that these are NOT direct MCP tools

## [0.12.1] - 2026-02-26

### Added

- **Dashboard agent restart/stop** — per-agent Restart and Stop buttons in dashboard agent cards with `POST /api/multi-agent/agents/:id/restart` and `POST /api/multi-agent/agents/:id/stop` endpoints (auth-guarded)
- **MCP tool access for Codex agents** — `codex-mcp-process.ts` now receives filtered tool list via `--tools` flag based on ToolRegistry permissions
- **Plugin skill loader** — `skill-loader.ts` supports `.claude-plugin/` directory structure with `skills/` sub-directories and `SKILL.md` files, symlink-safe path traversal guard via `realpathSync`
- **Configurable workflow timeouts** — `workflow_step_ms` (default 10min) and `workflow_max_ms` externalized to `config.yaml` with Settings UI controls
- **System reminder cross-platform routing** — batch key scoped by `source:channelId` to prevent Discord reminders leaking to Slack and vice versa

### Fixed

- **Queued workflow execution** — `sendQueuedResponse()` now calls `tryExecuteWorkflow()` and strips plan JSON; previously workflow plans were sent as raw text to chat
- **Queued delegation parsing** — delegations parsed from `workflowResult.directMessage` only, not the concatenated display string containing workflow output
- **Message queue drain lock** — per-agent `draining` Set prevents concurrent `drain()` calls from idle event + `tryDrainNow()` race
- **Message queue atomic re-queue** — busy-agent re-queue creates queue array if concurrent `clearExpired()` removed it
- **Agent process timeout** — extracted `_getRequestTimeoutMs()` helper with `try/catch` + `Math.max(0, ...)` safety, used in both `sendMessage` and `sendToolResults`
- **Council step timeout** — passes `workflow_step_ms` override to `getProcess()` during council/workflow execution
- **Slack duplicate cleanup interval** — removed redundant `mentionCleanupInterval` (base class `cleanupInterval` already handles `clearExpired` + `cleanupProcessedMentions`)
- **Empty catch blocks** — added `DebugLogger`-based logging to previously silent catch blocks in skill-loader, workflow model resolution, and message queue

### Security

- **Auth guard on agent control endpoints** — `isAuthenticated(req)` check on restart/stop API routes
- **Symlink escape prevention** — skill loader uses `realpathSync` to block symlink-based path traversal attacks

## [0.12.0] - 2026-02-25

### Added

- **Layered config system (STORY-001)** — externalized 26 hardcoded constants into `~/.mama/config.yaml` with env override support (`MAMA_*`), deep merge for nested sections, and sync `getConfig()` accessor
- **Token accuracy & skill loading (Sprint 2)** — per-model token budget with fail-closed enforcement, prompt size monitor migrated from char-based to token-based, semantic skill truncation in agent loop
- **IModelRunner interface (Sprint 3)** — unified CLI backend abstraction for Claude/Codex with consistent streaming, tool dispatch, and error handling
- **ToolRegistry SSOT (Sprint 4)** — centralized tool permission source of truth with per-agent MCP tool filtering, gateway tool generation from registry
- **Observability stack (STORY-019)** — SQLite-backed MetricsStore with WAL mode, batch recording, time-range queries, label filtering, aggregation, and automatic cleanup
- **HealthScoreService** — composite health score (0-100) computed from metrics window with configurable weights
- **Connection-based health check (STORY-022)** — 4-tier check system (critical: gateway/embedding, warning: cron/metrics) with `/api/metrics/health` endpoint
- **Viewer UI improvements** — unified dark mode cards, multi-agent settings panel with tier badges, metrics/token budget config sections

### Fixed

- **Daemon restart loop** — `process.exit(1)` on shutdown timeout caused systemd `Restart=on-failure` loop; changed to `exit(0)`, added `SO_REUSEADDR`, `closeAllConnections()` on stop
- **Server fd leak in retry loop** — failed server instances now properly closed with `removeAllListeners()` before retry
- **setTimeout retention in stop()** — guard timer cleared when `s.close()` completes to prevent event loop retention
- **setInterval cleanup on shutdown** — metrics and health warning intervals captured and cleared during graceful shutdown
- **JSON.parse safety in metrics query** — label filter wrapped in try/catch for malformed data
- **Unsafe type casts** — replaced `Record<string, unknown>` cast with typed `ApiMetricsConfig`, `embeddingServer` typed as `HttpServer`
- **Config initialization order** — `daemon` command now uses `initConfig()` to populate cache before `getSessionPool()` accesses it
- **systemd service** — moved `StartLimitIntervalSec`/`StartLimitBurst` to `[Unit]` section, added `ExecStop` directive

### Changed

- **Periodic logs** — metrics summary and health warning intervals use `DebugLogger` instead of `console.log/warn`
- **healthService.compute()** — wrapped in try-catch with error logging in `/api/metrics/health` endpoint
- **ApiServer.server type** — corrected from Express return type to `HttpServer | null`

## [0.11.1] / mama-core [1.2.1] - 2026-02-24

### Added

- **Quantized embedding model (q8)** — default `dtype: 'q8'` for Transformers.js pipeline; 75% smaller model (449MB → 113MB), 36% faster cold start, <1% quality loss
- **`quantized` config option** — configurable via `~/.mama/config.json` (`true`=q8, `false`=fp32)
- **`getQuantized()` API** — exported from mama-core for runtime config access

### Fixed

- **Documentation model name** — corrected all references from `all-MiniLM-L6-v2` to actual model `multilingual-e5-small` across 13 files

## [0.11.0] / mama-core [1.2.0] / mcp-server [1.8.0] - 2026-02-24

### Removed

- **openclaw-plugin** — extracted to standalone repo ([openclaw-mama](https://github.com/jungjaehoon-lifegamez/openclaw-mama))
- **sqlite-vec** native extension — replaced with pure-TS brute-force cosine similarity (no native dependencies)
- **better-sqlite3 prebuild** dependency from mcp-server (now only in mama-core)

### Fixed

- **vectorSearch dimension guard** — skip rows with mismatched embedding dimensions instead of throwing
- **Architecture diagram** — corrected client→server flow (Claude Desktop connects directly to MCP Server, not through Embedding Server)
- **Tier 2 fallback description** — clarified trigger: `vectorSearch()` throws when `embeddings` table is missing
- **Stale test count** in deployment guide (removed hardcoded "597")
- **Package count** in README (five→four after openclaw-plugin extraction)

### Changed

- **CI pnpm version** — removed hardcoded `version: 9` from all workflows; auto-detected from `packageManager` field
- **sqlite-adapter migration** — `_migrateFromVssMemories()` called unconditionally (not gated by table check)

## [0.10.4] - 2026-02-23

### Fixed

- **Type safety**: Removed all `callbacks as any` casts by unifying `PromptCallbacks` interface into `types.ts` — single source of truth across Claude CLI, Codex MCP, and Persistent CLI backends
- **Type drift prevention**: Consolidated duplicated `ToolUseBlock` definitions from 3 files into canonical `types.ts` export
- **`StreamCallbacks` duplication**: Replaced identical interface with `type StreamCallbacks = PromptCallbacks` alias

### Changed

- **`PromptFinalResponse`**: New shared type `{ content: string; toolUseBlocks: ToolUseBlock[] }` normalizes `onFinal` callback across all backends
- Codex MCP `onFinal` now emits `{ content, toolUseBlocks: [] }` instead of `{ response }` for backend consistency

## [0.10.3] / plugin [1.7.14] - 2026-02-23

### Fixed

- **4-layer agent isolation** — prevents ~50K token/turn waste from global config injection:
  - `cwd` scoped to `~/.mama/workspace` (blocks `~/CLAUDE.md` auto-load)
  - `.git/HEAD` boundary (stops upward CLAUDE.md traversal)
  - `--plugin-dir` empty directory (blocks global plugin skill loading)
  - `--setting-sources project,local` (excludes `~/.claude/settings.json` enabledPlugins)
- **Watchdog restart loop** — removed `killProcessesOnPorts()` from daemon startup that was killing sibling daemons; added PID file adopt + health check fallback
- **Zombie process cleanup** — `handleTimeout()` now kills timed-out claude processes (SIGTERM → SIGKILL) instead of only resetting state
- **turnCount reset** — `resetSession()`/`setSessionId()` now re-inject system prompt for new sessions
- **Detached process removal** — `ClaudeCLIWrapper` no longer spawns with `detached:true` (prevents orphan processes)

### Added

- **New documentation guides:**
  - `docs/guides/playgrounds.md` — Playground usage, built-in 4 types, sendToChat API
  - `docs/guides/codex-backend.md` — Codex CLI backend setup, Claude vs Codex comparison
  - `docs/guides/multi-agent-advanced.md` — Council, Dynamic Workflow, Swarm DB, personas
  - `docs/guides/code-act-sandbox.md` — QuickJS/WASM sandbox, HostBridge, security model
- **CLAUDE.md agent isolation section** — documents 5 prohibited modifications with rationale

### Changed

- **mama-os.md** — complete rewrite of tab documentation to match actual Viewer UI (5 tabs + floating chat), updated architecture diagrams, gen-4.x model list
- **Plugin SKILL.md** — UserPromptSubmit is Claude Code host-side (no plugin script), PreToolUse/PostToolUse marked disabled, teaser format 40 tokens
- **Plugin README.md** — agents marked as planned (not yet registered), test count 328, version 1.7.14

## [0.10.2] / mama-core [1.1.5] - 2026-02-22

### Added

- **Code-Act sandbox tool visibility**: Viewer reasoning header now shows which tools Codex used (e.g., `mama_search`, `Read`, `Bash`) via `onToolUse` callbacks from HostBridge
- **Shared MAMA tool handlers** (`mama-tool-handlers.ts`): Extracted `handleSave`, `handleSearch`, `handleUpdate`, `handleLoadCheckpoint` — eliminates duplication between `MCPExecutor` and `GatewayToolExecutor`
- **Type interfaces**: `SemanticEdgeItem`, `DecisionEdgeRow`, `ConversationMessage`, `RecallGraphResult`, `GatewaySessionStore` — replacing `any`/`unknown[]` throughout

### Changed

- **Codex streaming optimization**: Simplified system prompt loading, removed `state.json` dependency, conditional `ONBOARDING.md` loading
- **Multi-agent system prompt**: `buildToolsSection()` now uses full `gateway-tools.md` instead of hardcoded 5-tool subset — fixes Codex OS agent not knowing available tools on startup
- **Context injection**: Skip `getRelevantContext()` on CONTINUE turns for lower token overhead
- **Gateway tools cache**: Cache `getGatewayToolsPrompt()` in production, hot-reload in dev
- **`formatContextForPrompt` hoisted**: 3 calls → 1 call per message route

### Fixed

- **mama_save checkpoint crash**: `sessionStore.getRecentMessages()` didn't exist — `any` type hid the error at compile time. Replaced with `getHistory('current')`
- **vectorSearch feature detection**: `getPreparedStmt('vectorSearch')` passed non-SQL to SQLite causing syntax error warnings on every search. Replaced with `adapter.vectorSearchEnabled`
- **checkpoint search**: `mama_search(type='checkpoint')` returned 0 results because it queried decisions table. Now routes to `loadCheckpoint()` for correct checkpoints table
- **Gateway tool result consistency**: `updateOutcome()`, `saveCheckpoint()`, `loadCheckpoint()` now all return `{ success: true }` — prevents HostBridge from treating valid results as failures
- **loadCheckpoint HostBridge compatibility**: Added `success` field to raw DB checkpoint results
- **Type safety**: Removed `any`/`unknown[]` casts throughout `mama-core` — `SemanticEdges`, `addEdge`, `querySemanticEdges` usage, `RawSemanticEdge` eliminated
- **PR #41 code review fixes** (4 rounds):
  - `esc()` quote escaping for attribute injection safety
  - Stale pin/selection indices after log trimming
  - `postMessage` targetOrigin scoped (was wildcard `'*'`)
  - `in` operator guard against non-object primitives
  - CONTINUE path dropping skill injection
  - `savePins()` sync to localStorage on clear
  - `isSearchResultItem` type guard for runtime validation
  - `diffTailLines` optimization (removed intermediate array)

### mama-core 1.1.5

- **`SemanticEdgeItem`**: `SemanticEdges` 배열 타입을 `unknown[]` → `SemanticEdgeItem[]`로 교체
- **`DecisionEdgeRow`**: `DecisionRecord.edges` 타입을 `unknown[]` → `DecisionEdgeRow[]`로 교체
- **`ConversationMessage`**: `CheckpointRow.recent_conversation` 타입을 `unknown[]` → `ConversationMessage[]`로 교체
- **`RecallGraphResult`**: `recall()` 반환 타입을 `unknown` → `string | RecallGraphResult`로 교체
- **vectorSearch feature detection 수정**: `getPreparedStmt('vectorSearch')` → `getAdapter().vectorSearchEnabled`
- **`RawSemanticEdge` 제거**: `SemanticEdgeItem`으로 통합, `as unknown as` 캐스트 제거

## [0.10.1] - 2026-02-22

### Added

- **Watchdog auto-restart**: Daemon process is now monitored by a watchdog that checks `/health` every 30s and auto-restarts on failure (max 10 restarts with exponential backoff)
- **`mama status` watchdog display**: Shows watchdog PID and active status
- **`mama stop` watchdog cleanup**: Watchdog is terminated before daemon shutdown to prevent restart during stop

### Changed

- **Timeout tuning**: Rebalanced all timeout values based on actual usage patterns
  - MCP request: 15min → 3min (single LLM call doesn't need 15min)
  - Agent response: 15min → 5min
  - Council round: 2min → 3min (prevent mid-discussion timeout)
  - Workflow step: 10min → 5min
  - Workflow total: 10min → 30min (multi-step DAG needs more headroom)
  - UltraWork total: 30min → 60min (autonomous work sessions need time)
  - UltraWork max steps: 20 → 50 (delegation + council consume steps fast)

## [0.10.0] - 2026-02-22

### Added

- **Code-Act Sandbox**: QuickJS WASM-based JavaScript sandbox engine
  - LLM agents can invoke gateway tools via code execution
  - Host Bridge: sandbox ↔ MAMA gateway tool bridge with Tier 1/2/3 permission differentiation
  - MCP Server: stdio `code_act` tool for direct use from Claude CLI
  - Type Definition Generator: auto-generates `.d.ts` per tool
- **MAMA Log Viewer**: Built-in HTML playground for real-time daemon log viewing
- **Daemon Log API**: `GET /api/daemon/logs` endpoint with `since` parameter and 304 support
- **Slack Send API**: `POST /api/slack/send` — Slack file/message sending parity with Discord
- **Backend-specific AGENTS.md**: Separate `AGENTS.claude.md` / `AGENTS.codex.md` injection per backend
- **Playground file_path**: Added `file_path` parameter to `playground_create` for large HTML support

### Changed

- **Tier differentiation**: Tier 2 = read-only + memory-write (`mama_save`/`mama_update`), Tier 3 = strictly read-only
- **Code-Act API**: Restricted to Tier 3 (read-only) permissions, authentication required
- **ESLint**: `no-explicit-any` rule enforced as error across all packages

### Fixed

- **Claude API contract**: `continue` no longer skips `results.push`
- **Tier Leak**: Missing `currentTier=1` reset in `else` branch
- **Path Traversal**: 4-layer validation on `/api/slack/send` to prevent directory traversal
- **Sensitive Files**: Block sensitive file types (`.db/.key/.pem/.env/.sqlite`) in Slack send
- **Resumed Sessions**: Prevent duplicate gateway tools injection on resumed sessions
- **Backend Fallback**: Sync `process.env.MAMA_BACKEND` on fallback
- **returnType accuracy**: Fixed 17 host-bridge tool returnTypes to match actual executor return shapes

### Dependencies

- `quickjs-emscripten@^0.32.0`
- `@jitl/quickjs-wasmfile-release-asyncify@^0.32.0`

## [0.9.5] - 2026-02-20

### Added

- **Playground Integration**: Skill Lab ↔ Skills Tab bidirectional integration
  - Playground viewer module with iframe embedding and Skills Tab sync
  - 3 built-in playgrounds: Skill Lab, Cron Workflow Lab, Wave Visualizer
  - Skill Registry API (`/api/skills/list`) for playground consumption
  - "Open in new tab" support for full-screen playground editing
- **Built-in Skill Templates**: 4 new skill templates (frontend-design, multi-agent-collab, playground, scheduling)
- **Tool Status Tracker**: In-place tool execution status updates in Viewer chat
  - Real-time tool progress display (running → completed/failed)
  - Gateway tool executor backend integration
- **Slack File Upload**: Shared attachment utilities for Discord/Slack file handling
  - `attachment-utils.ts` with `downloadAttachment`, `compressImage`, `detectImageType`
  - Deduplicated file upload logic across gateways

### Changed

- **Fail-Fast Policy**: Removed silent fallbacks, added explicit permission gates across standalone
- **AgentProcessPool Removed**: Simplified to direct process management (no pool_size)
- **Port Cleanup**: `mama start` ensures clean port release to prevent EADDRINUSE crashes

### Fixed

- **Timeout Propagation**: Agent timeout correctly passed through CLI wrapper
- **System Prompt Truncation**: Long system prompts no longer silently truncated
- **EADDRINUSE**: Restart no longer crashes when previous daemon port not released

## [0.9.4] - 2026-02-19

### Added

- **BMAD Workflow Integration**: Conductor PLAN mode generates BMAD-compliant workflow DAGs
  - Brainstorm, PRD, Architecture, Sprint Planning flows via `workflow_plan`
  - BMAD template engine with project-level awareness and output path computation
  - `is_planning_agent` flag for opt-in/opt-out BMAD injection per agent
- **Workflow Concurrency Limit**: Semaphore-based `max_concurrent_steps` (default 3) prevents rate limit hits
- **Backend Round-Robin Balancing**: Automatic claude ↔ codex-mcp load distribution across workflow steps
  - `backend_balancing` config option (default true)
- **Workflow Failure Feedback**: Conductor receives `[SYSTEM]` error message when plan validation or execution fails, enabling plan adjustment
- **Slack `slack_send` Gateway Tool**: Agents can send messages/files to Slack channels directly
- **Effort Level Support**: Claude 4.6 adaptive thinking effort (`--effort` flag) for Conductor and agents
- **Zombie Daemon Cleanup**: `killAllMamaDaemons()` kills orphaned daemon processes on start/stop

### Changed

- **Conductor Merge Policy**: Conductor no longer auto-merges PRs — must report verification results and await human `!merge` approval
- Hardcoded model IDs replaced with dynamic config resolution
- `--thinking-effort` CLI flag renamed to `--effort`
- `max_ephemeral_agents` default raised to 20

### Fixed

- **Raw JSON Leak**: Workflow plan JSON no longer leaks to Slack/Discord when plan execution fails
  - `extractNonPlanContent` now strips unfenced JSON plans
  - Fallback path in Slack/Discord handlers strips plan JSON before display
- **Codex MCP**: Spawn error fast detection + retry on failure; tilde expansion in `codexCwd`
- **BMAD Opt-Out**: Explicit `is_planning_agent: false` now correctly suppresses BMAD injection
- **Disabled Agent Skip**: `hasCodexBackendConfigured` skips disabled agents
- **YAML Error Handling**: `loadYamlFile`/`tryReadFile` throw on non-ENOENT errors instead of silent null
- **Slack Ghost Responses**: Message subtype events filtered to prevent duplicate responses
- **Settings UI**: Removed redundant `as any` casts in agent rendering

## [0.9.3] - 2026-02-18

### Added

- **UltraWork 3-Phase Loop (Ralph Loop)**: Restructured UltraWork from freeform loop to Plan→Build→Retrospective
  - Phase 1 (Planning): Lead agent creates implementation plan, optionally runs Council discussion
  - Phase 2 (Building): Executes plan via delegation loop, records each step to disk
  - Phase 3 (Retrospective): Reviews completed work, Council discussion for quality check
  - RETRO_INCOMPLETE triggers Build phase re-entry (max 1 retry)
  - File-based state persistence: `~/.mama/workspace/ultrawork/{session_id}/`
  - New `UltraWorkStateManager` class for session/plan/progress/retrospective CRUD
  - Config: `persist_state` (default: true), `phased_loop` (default: true)
  - Backward compatible: `phased_loop: false` preserves legacy freeform behavior
  - 24 new tests (8 phased loop + 16 state manager)
- **Council Engine**: Multi-round structured debates among named agents
  - Conductor outputs `council_plan` JSON block to initiate Council discussion
  - Configurable rounds (1-5), agent list, synthesis toggle
  - Progress updates in Slack/Discord per round
- **Onboarding multi-agent sync**: Phase 7b introduces all 5 agents + 4 coordination modes
  - Quick-start guide includes Multi-Agent System section
  - `handleSaveMultiAgent` auto-provisions persona files from templates
  - `provisionDefaults` copies missing persona files without overwriting existing ones

### Changed

- **Conductor persona**: Lead orchestrator renamed from Sisyphus to Conductor
  - Auto-migration: `sisyphus` config entries automatically converted to `conductor`
  - `default_agent: conductor` added to default multi-agent config
  - Updated metaphor from "roll the boulder" to orchestra/conductor theme
- Default agent model updated to `claude-sonnet-4-5-20250929`

### Fixed

- **Security**: Path traversal protection in UltraWork session IDs
- **Race condition**: TOCTOU fix in UltraWork state read-modify-write
- **Memory leak**: Lock cleanup comparison fix in UltraWorkStateManager
- **Retrospective validation**: isRetroComplete regex word boundary added
- **Workflow progress**: `completedSteps !== null` → `!== undefined` (Discord/Slack)

### Removed

- **PR Poller**: Removed ~1,200 lines of legacy PR polling code

## [0.9.2] - 2026-02-17

### Added

- **Dynamic Workflow Orchestration**: Conductor dynamically generates multi-step workflow DAGs from user requests
  - Ephemeral agents are spawned on-demand with custom system prompts, backends, and models
  - DAG-based execution with topological sort, parallel execution per level, and result interpolation
  - No pre-defined agents needed — Conductor designs the team for each request
  - Progress messages in Slack/Discord show agent name, model, and duration per step
  - Automatic cleanup of ephemeral agent processes after workflow completion
  - 30 unit tests for workflow engine (parsing, validation, cycle detection, execution)
- **Image type detection**: Discord gateway detects actual image media type from magic bytes
- **Configurable image analysis model**: ImageAnalyzer reads model from config instead of hardcoded value

### Fixed

- **Slack null message crash**: Fixed `Cannot read properties of undefined (reading 'replace')` in cleanMessageContent
- **Workflow timer leak**: Clear timeout after Promise.race settles in workflow step execution
- **Workflow duration measurement**: Capture full workflow execution time, not just Conductor response time
- **Workflow validation**: Add `display_name` validation and NPE guard in topologicalSort
- **Code style**: Add braces to single-line control statements, use DebugLogger instead of console.log

## [0.9.0] - 2026-02-15

### Added

- **Codex MCP backend**: New `codex-mcp` backend using MCP protocol instead of CLI wrapper
  - Proper threadId-based session management
  - compact-prompt parameter for context compaction control
  - Token usage tracking from MCP response metadata
- **Session busy queue**: Messages wait when session is processing, with `onQueued` notification
- **CI/CD improvements**: Turborepo for package-scoped builds and tests
  - Path-filtered test jobs (only run affected package tests)
  - Husky pre-commit uses turbo for faster checks

### Changed

- **Backend simplification**: Reduced to 2 backends (`claude` | `codex-mcp`)
  - Removed legacy `codex` CLI wrapper
  - Mixed agent support (Claude + Codex MCP in same conversation)
- **Session pool token tracking**: Disabled 160K threshold reset for Codex MCP (handles own compaction)
- **Viewer settings**: Added effort level selector for Codex models
- **WebSocket safety**: All `ws.send()` calls now use `safeSend()` helper with readyState check

### Fixed

- **MCP server startup**: Fixed timeout issue by using simple sleep instead of stdout wait
  - MCP protocol requires client to send first request
  - Added proper cleanup on initialization failure
- **PreToolUse hook**: Fixed decision display using `exit(2)` + stderr (additionalContext not supported)
- **Plugin hook search**: Simplified buildSearchQuery to filename tokens only (reduced noise)

## [mama-core-1.1.4] - 2026-02-15

### Added

- **safeSend helper**: WebSocket send with readyState guard and try-catch for race conditions
- **onQueued callback**: MessageRouter process() now supports busy queue notification

## [plugin-1.7.13] - 2026-02-15

### Changed

- **PreToolUse hook**: Use exit(2) + stderr for decision context (additionalContext not supported)
- **Search query**: Simplified to filename tokens only for better embedding relevance

### Removed

- **POC files**: Removed haiku-agent-poc.js and mcp-direct-poc.js

## [0.8.6] - 2026-02-14

### Changed

- **Viewer TypeScript migration**: Converted all viewer modules (chat, dashboard, graph, memory, settings, skills) from JavaScript to TypeScript
- **Typed API client**: New fully-typed API module with proper error handling
- **Plugin hook redesign**: PreToolUse triggers on Read (decision context), PostToolUse shows lightweight reminder

### Added

- **Viewer utilities**: DebugLogger, DOM helpers, format helpers, markdown renderer with DOMPurify
- **Test utilities**: `@jungjaehoon/mama-core/test-utils` export for isolated test databases
- **Session state**: Hook session isolation via SESSION_DIR environment variable

### Fixed

- **URL encoding**: All API path parameters now use encodeURIComponent
- **Hook performance**: Simplified hook logic, removed pattern detection

## [0.8.4] - 2026-02-14

### Fixed

- **Configuration loading diagnostics**: On startup, `~/.mama/config.yaml` parsing now surfaces a clear
  hint when cron expressions like `*/10 * * * *` are provided without quotes, avoiding silent
  startup failure and reducing recovery time.
- **Standalone/core API compatibility hardening**: Added startup-time normalization around `mama-core`
  memory API adapters used by context injection and scheduled jobs to guard against export-shape drift.

## [0.8.3] - 2026-02-14

### Fixed

- **Security: Symlink escape prevention** in `graph-api.ts` persona_file validation
  - Now uses `fs.realpathSync` to resolve symlinks before path validation
- **Security: MAMA_TRUSTED_ENV guard** enforced consistently in `discord.ts` setMultiAgentConfig
- **PR Review Poller**:
  - Fixed immediate reminder firing after initial report (`lastUnresolvedReminderAt` timing)
  - Added hot-reload support via `configurePrPoller()` helper
  - `sendMessage` now throws Error instead of silent return when sender is missing
- **Array input validation** in `normalizeDiscordGuilds` to prevent numeric key coercion

### Changed

- **DebugLogger migration**: Replaced `console.log/warn/error` with DebugLogger in:
  - `discord.ts` (init/permission diagnostics)
  - `multi-bot-manager.ts` (all logging)
- **ESM import**: Replaced `require()` with ESM import for DebugLogger in `start.ts`
- **Code style**: Added braces to all single-line if statements per coding guidelines
- **Test performance**: Added `MAMA_FORCE_TIER_3=true` in orchestrator tests to skip embeddings

## [0.8.2] - 2026-02-13

### Changed

- **LLM backend strategy updated (cost-aware)**:
  - Standalone onboarding/init now supports backend-agnostic selection (`auto | claude | codex`).
  - Motivation includes rising premium model operating costs (including Opus 4.6 tiers), so runtime
    backend choice is now user/environment-driven instead of vendor-fixed defaults.
  - New users can start with whichever authenticated CLI is available and switch later without
    architecture changes.
- **Embedding server ownership clarified**:
  - Standalone (`@jungjaehoon/mama-os`) is now the default owner of HTTP embedding runtime.
  - MCP server no longer starts HTTP embedding by default; legacy opt-in via
    `MAMA_MCP_START_HTTP_EMBEDDING=true`.
- **Port model unified**:
  - API/UI: `3847`
  - Embedding/chat runtime: `3849`
  - `MAMA_EMBEDDING_PORT` is primary; `MAMA_HTTP_PORT` remains backward-compatible alias for
    embedding runtime paths.
- **Dependency ownership cleanup**:
  - Direct `@huggingface/transformers` dependency removed from `mcp-server`,
    `claude-code-plugin`, and `openclaw-plugin`.
  - Embedding warmup and checks now go through `@jungjaehoon/mama-core` exports.

### Fixed

- **MCP legacy embedding port parsing**:
  - Invalid embedding port env values no longer produce `NaN` runtime behavior in
    `packages/mcp-server/src/server.js`; fallback to `3849` is enforced.
- **Docs/runtime command drift**:
  - Mobile/security/troubleshooting docs now consistently use `mama start` for MAMA OS runtime
    workflows and align systemd/PM2 examples with current startup model.

### Documentation

- Updated architecture, performance, reference, tutorial, installation, and troubleshooting docs
  to match current runtime boundaries and port responsibilities.

## [mama-core-1.1.0] - 2026-02-13

### Changed

- **TypeScript Migration**: Complete rewrite of all 30+ JS files to TypeScript
  - All source files now `.ts` with strict type checking
  - Exported type definitions for downstream consumers
  - Proper interface definitions for all public APIs
  - `tsconfig.json` added with strict mode configuration
  - CommonJS compatibility maintained via named exports

### Added

- **Type Interfaces**: 50+ new type definitions
  - `DecisionRecord`, `CheckpointRow`, `PreparedStatement`
  - `DeprecateAutoLinksResult`, `ScanAutoLinksResult`, `DeleteAutoLinksResult`
  - `CreateLinkBackupResult`, `RestoreLinkBackupResult`, `VerifyBackupResult`
  - `SaveParams`, `SaveResult`, `SearchResult`, `RecallResult`, `UpdateResult`
  - `SuggestOptions`, `SuggestResult`, `QualityReport`, `QualityRecommendation`
- **Runtime Validation**: Type guards for LLM response parsing
  - `isDecisionAnalysisResult()`, `isQueryIntentResult()` validators
- **Safety Guards**:
  - Cycle detection in supersedes chain walks (prevents infinite loops)
  - Nullish coalescing (`??`) for values where `0` is valid
  - Depth limits (MAX_CHAIN_DEPTH=1000) for graph traversals

### Fixed

- **WebSocket Security**: Internal error details no longer exposed to clients
- **Interval Leak**: try/finally now properly wraps interval lifetime
- **Cron Race Condition**: Graceful handling when job removed during execution

### Technical Debt

- Removed duplicate `PreparedStatement` interfaces (consolidated to `db-adapter/statement.ts`)
- Removed duplicate `DecisionRecord` interfaces (consolidated to `db-manager.ts`)
- Async/await annotations retained for future-proofing (sync SQLite adapter today)

## [0.8.0] - 2026-02-12

### Added

- **Webchat Media Upload**: Image/PDF upload with drag & drop, preview thumbnails, and Claude Vision integration
  - Supported formats: JPEG, PNG, GIF, WebP, SVG, PDF (20MB max, auto-compress >5MB)
  - `/api/upload` and `/api/media/:filename` endpoints
  - WebSocket `attachments` protocol for real-time image processing
- **TTS (Text-to-Speech)**: Auto-read assistant responses with voice
  - Toggle via speaker icon, speed control 0.5x-2.0x (default 1.8x for Korean)
  - Markdown/emoji stripping for clean speech output
  - Hands-free mode: auto-start STT after TTS completes
- **STT (Speech-to-Text)**: Voice input with auto-silence detection (2.5s)
  - Continuous recognition for multiple sentences
  - Auto language detection (Korean/English)
- **Image Analysis**: Claude Vision API integration via `ImageAnalyzer`
  - Singleton client caching for performance
  - Prompt injection sanitization (`sanitizeUserPrompt`)
  - Path validation to prevent LFI attacks
- **Hybrid MCP+Gateway Mode**: Both MCP servers and gateway tools can run simultaneously
  - `--mcp-config` and `--strict-mcp-config` flags passed to Claude CLI
  - Gateway tools (browser, media, PR review) available alongside MCP tools
  - Enables rich ecosystem: external databases, APIs via MCP + MAMA-native tools
- **Cron Job Lock Timeout**: 10-minute default lock timeout prevents stuck jobs
- **Dashboard Reorganization**: Agent selection in floating chat, session improvements
- **BaseGateway Abstract Class**: Deduplicated common gateway logic (Discord, Slack, Telegram)
- **Graph API**: `/api/graph/decisions`, `/api/graph/checkpoints` endpoints for decision visualization
- **Browser Tools**: `browser_open`, `browser_screenshot`, `browser_click` in gateway-tools.md
- **Lightbox Viewer**: Click images in chat to view full-size with zoom/pan

### Changed

- **Session Reset Warning**: Now bilingual (English + Korean)
- **System Prompt Optimization**: Gateway tools embedded directly to prevent truncation
- **DebugLogger**: Consistent logging across all modules (no more console.log)
- **Multi-Agent Free Chat**: Only responds to explicitly mentioned agents

### Fixed

- **Double Image Analysis**: Discord gateway now always clears contentBlocks after analysis
- **Port Conflict**: Stale process cleanup on startup
- **Prompt Overflow**: Enforced system prompt truncation and auto-session reset
- **Safari Compatibility**: Removed lookbehind regex patterns for iOS support
- **ESM Import**: Fixed `matchAll` with proper import syntax

### Security

- **LFI Prevention**: Server ignores client `filePath`, reconstructs from `filename` only
- **Filename XSS**: Sanitization with `escapeHtml` and `escapeAttr` for attribute contexts
- **Prompt Injection**: `sanitizeFilenameForPrompt` and `sanitizeUserPrompt` guards
- **Path Traversal**: `allowedBase` validation on all file operations
- **MCP Args Masking**: Sensitive arguments redacted in logs
- **MAMA_TRUSTED_ENV**: Hard gate for dangerous operations

### Removed

- **Gemini Workflows**: Removed unused `.github/workflows/gemini-*.yml` and `.github/commands/gemini-*.toml`

## [0.7.1] - 2026-02-12

### Fixed

- **Config preservation**: Custom config sections (scheduling, etc.) no longer lost on restart
- **Cron job persistence**: Jobs created via Settings UI now saved to config.yaml and survive restarts
- **Cron job loading**: Config-defined scheduling.jobs now loaded into scheduler on startup
- **Setup auth error**: Local requests no longer require MAMA_AUTH_TOKEN for config updates
- **Zombie process cleanup**: `mama stop` now kills processes holding ports 3847/3849

## [0.7.0] - 2026-02-12

### Added

- **Skill System**: Unified skill registry with 3 sources (MAMA, Cowork, External GitHub repos)
  - Skills Marketplace UI in Viewer (browse, install, toggle, search)
  - Agent auto-detects installed skills by keyword matching in system prompt
  - `mama init` copies default skill templates to `~/.mama/skills/`
  - Path traversal protection (`validateSkillName`) on all skill endpoints
- **Cron Scheduler**: Dashboard + Settings UI for scheduled job management
  - Create/edit/delete/toggle cron jobs from Viewer
  - Agent knows cron API via `gateway-tools.md` documentation
- **Token Tracker**: Per-agent token usage tracking with cost breakdown
  - Dashboard cards (today/week/month) with agent breakdown bars
  - `/api/tokens/summary` and `/api/tokens/by-agent` endpoints
- **Floating Chat**: Draggable/resizable chat panel overlay on all Viewer tabs
- **Codex Backend**: OpenAI Codex CLI as alternative agent backend
- **PR Review Workflow**: Multi-agent autonomous PR review with LEAD delegation
  - `pr_review_threads` gateway tool for agent autonomy
  - Background task delegation (`DELEGATE_BG`) with workspace isolation
  - Auto-checkout PR branch, parallel delegation, busy retry
- **Gateway Tools**: `pr_review_threads`, `pr_review_reply` for PR interaction
- **Work Tracker**: Agent task tracking across multi-agent delegation chains
- **Ecosystem Support**: Anthropic Cowork plugins, MCP servers, GitHub repos all installable via agent or UI

### Changed

- `SkillRegistry` constructor no longer requires `builtinSkillsDir` parameter
- `dangerouslySkipPermissions` defaults to `false` in Discord gateway
- Agent system prompt now includes all installed skill directives
- `console.*` replaced with `DebugLogger` in viewer modules and multi-agent-base
- README rewritten: removed "vibe coding" section, added skill/cron/ecosystem showcase

### Fixed

- `isAuthenticated(req)` check added to `POST /api/restart` and `PUT /api/config`
- `JSON.parse` wrapped in try/catch for `gh` CLI output in gateway-tool-executor
- PR review poller: `L` prefix formatting when line number is null
- PR review poller: `resolvedCount` accuracy with filtered thread subsets
- Lone surrogate stripping before sending to Claude API
- Multi-agent: prevent hallucinated file paths in delegation
- Agent message queue: drain on enqueue, correct agent cwd
- Stop command: properly kill lingering daemon processes

### Security

- Path traversal validation on all skill name inputs
- Source validation on DELETE/PUT skill endpoints
- CSRF protection via `isAuthenticated` on state-changing endpoints
- `dangerouslySkipPermissions` default hardened to `false`

## [0.6.1] - 2026-02-10

### Fixed

- Gateway Read tool file size guard (200KB limit) preventing 10MB+ prompt overflow from large files (e.g. daemon.log)
- Gateway Read tool parameter flexibility: accept `path`, `file_path`, and `file` to prevent agent hallucination from failed tool calls
- Gateway tools system info: replaced incorrect `systemctl` commands with `mama status/stop/start`
- Added tool call rules to prevent agent fabrication when tools fail

## [0.6.0] - 2026-02-10

### Added

- ESLint TypeScript support with `@typescript-eslint/parser` and `@typescript-eslint/eslint-plugin`
- TypeScript override in `.eslintrc.json` with `no-unused-vars`, `no-explicit-any` (warn), `no-require-imports` (warn)
- Typed Graph API (`graph-api.ts`) with `graph-api-types.ts` for all handler types
- `ContentBlock` interface for Claude stream protocol (`text`, `tool_use`, `tool_result`)
- `MultiAgentHandlerBase` abstract class extracting shared Discord/Slack infrastructure
- Authentication guard (`isAuthenticated`) on config-writing endpoints (`PUT /api/config`, `PUT /api/multi-agent/agents/:id`)
- Timing-safe token comparison (`crypto.timingSafeEqual`) to prevent side-channel attacks
- Input validation for agent config fields (tier, enabled, cooldown_ms, can_delegate)
- `safeParseJsonArray` for defensive JSON.parse on DB data

### Changed

- Lint scripts now include `.ts` files (`--ext .js,.mjs,.ts`)
- `lint-staged` unified to `*.{js,mjs,ts}` with eslint + prettier
- `format`/`format:check` scripts include `.ts` files
- `maskToken` standardized to `***[redacted]***` format with consistent `isMaskedToken` detection
- `dangerouslySkipPermissions` default changed from `true` to `false` in Discord gateway
- `body.confidence || 0.8` changed to `body.confidence ?? 0.8` (preserves zero)
- `body.outcome` uses `String()` instead of unsafe `as string` cast
- `start.ts` migrated `require('../../api/graph-api.js')` to ES import
- Redundant `require('fs'/'path'/'os'/'http')` calls removed across agent-loop.ts and start.ts
- `onboarding-state.ts` uses top-level `unlinkSync` import instead of inline `require`

### Fixed

- 70+ ESLint errors (no-unused-vars, prefer-const, no-useless-escape, no-empty, no-control-regex)
- 208 ESLint warnings (no-explicit-any, no-require-imports) suppressed with targeted disable comments
- Token masking mismatch: `isMaskedToken` regex now matches `maskToken` output format
- CORS headers centralized in `createGraphHandler` instead of per-route duplication
- `req.url` null guard before URL construction in graph handler
- Missing `afterEach` import in content-dedup.test.ts
- Missing `vi` import in yaml-frontmatter.test.ts
- Explicit `ChainState` return type on `MultiAgentHandlerBase.getChainState()`
- Pre-existing postinstall.test.js failure (empty config.json JSON.parse)

### Removed

- Outdated architecture docs (`docs/architecture-current-state-2026-02-08.md`, `docs/architecture-mama-swarm-2026-02-06.md`)
- Legacy `graph-api.js` (replaced by TypeScript `graph-api.ts`)

## [0.5.1] - 2026-02-09

### Fixed

- Plugin load error from agents entry in plugin.json

## [0.5.0] - 2026-02-08

### Added

- Multi-agent swarm system with 6-phase architecture
- Plugin hooks streamlining, OMC overlap removal
