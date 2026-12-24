# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- Claude sees the whole action list. Claude Code passes the model 4096 characters of a tool
  description by default, which cut the list in `code_act`; its sessions now allow 32,000.
- A signed-out or rate-limited Claude login pauses delivery, as a Codex one does: messages wait
  unspent, the owner is told once, and the same messages run when the login answers again. Before,
  each message that met it was parked as uncertain and never ran.
- One source that cannot start no longer stops MAMA from starting, and boot does not wait for the
  sources' network work. Each connector loads, signs in and polls on its own; a failure is logged,
  kept as that source's error and shown by `mama status`, and tried again at its next interval.
  A configuration that is wrong (an unknown source, a bad interval, a vault that holds the wiki)
  still stops boot, and a stop waits for the work in flight.
- Chatwork no longer skips a message sent in the second a poll starts, after its room was read: a
  room's new messages are told by message id, and by whole seconds, with the boundary second
  included, only while no id is known. Found by reading the code, not observed.
- A Trello board that cannot be read no longer discards the other boards' changes. They are stored,
  and the failed board is the source's error and is read again from where it failed.
- A Kagemusha source reports a tasks table it cannot read, and keeps its messages, instead of
  hiding the error. A source database without that table is still fine.
- A lesson search that does not complete no longer fails a member's message. It is logged and the
  turn goes on with the lessons the other searches found, as in the common conversation.

- The Viewer's timeline, similar records and memory search show replaced and retired records again,
  as its detail view does. The limit to current records that the agent reads under applied to them
  too, although 0.86.0 said the Viewer reads saved history.

### Changed

- The common conversation, a person's DM and a room are built by one constructor from a profile
  that states what differs, and one registry serves, resets and stops them. Session keys, access,
  denied paths, tools and prompts are as before, so running conversations continue.

## [0.86.0] - 2026-12-21

### Fixed

- Messages are no longer given up on while the model backend is down. A record order whose turn
  failed before the model answered (a usage limit, an outage) used one of the three attempts, so
  an hour without the backend lost every message that came in. Only answered orders count now;
  messages kept by failed turns wait for up to a day, and ones already logged as
  `record order lost` within that day are ordered again at the next start (#599).
- Backups and restores use tar 8.0.5, which fixes the archive path and symlink escapes in 7.x.
  Hard-linked files are still stored as separate whole files (#598).
- Slack, Discord, Telegram (grammy), YAML and the Viewer's sanitizer move to patched releases.
  Host commands still work for a Telegram bot that reports no username (#598).
- better-sqlite3 is pinned at 12.8.0, as in mama-core (#598).

### Added

- When the backend login reaches its usage limit or is signed out, MAMA pauses instead of
  failing every message: inputs wait unspent, and the owner is told once when delivery pauses
  and once when it resumes. On 2026-12-11 a usage limit failed 282 turns in a row and nobody was
  told. The owner is also told when a reported limit window passes 80%. Codex refusals are
  recognised; Claude's are not yet.
- A reminder or full report whose hour passed while it waited (behind a pause, for example) is
  skipped without a turn, and the current hour's report runs instead (owner, 2026-12-20: only
  the latest). Daily pages are always written.

### Changed

- On Codex, every session starts a new thread after 30 idle minutes, as on Claude, and when
  the last call read more than `agent.codex_thread_token_cap` tokens (default 150,000). Every
  Codex call re-reads its whole thread: in December one stayed near 250,000 tokens a call until
  the usage limit refused its compaction. The new thread starts with the same session-start
  block a new Claude session gets.

## [0.85.0] - 2026-12-20

### Added

- A person's DM can run its own backend and model (`agent.member_models`); shared rooms keep the
  agent defaults.
- Owner turns in Telegram show a progress message that is edited as tools run. Its wording is
  English by default and set in `delivery.progress_text`.
- `work.list` accepts `status: open` for all open work.

### Changed

- The agent's memory reads leave out superseded and stale records.
- An owner message header names where it was written: the configured `common channel`, another
  `group`, or a `private DM`.
- The Viewer still reads saved history (archive, timeline, detail and evidence); a replaced
  record asked for by id answers as an unknown one.
- `trello.read` search results name card members instead of showing their ids.
- A personal agent handing work to a new session keeps the goal in view.

### Fixed

- `work.list` reads each page of 100 work items in a few statements instead of one per revision
  and link (about 2.8 s to under 1 s per call on 854 items).

## [0.84.0] - 2026-11-23

### Fixed

- Installing on Linux x64 works again. The embedding library (onnxruntime-node 1.21.0) tried to
  download GPU files from a release that now answers 404, and the whole install failed. MAMA
  embeds on the CPU, so the install command and `mama update` now skip that download. The owner
  setup guide shows the same setting for installs with your own Node.js.

### Added

- Personal sources. An owner-role person connects their own Chatwork, Slack, Discord, Notion,
  Trello, Telegram bot or iCal source from their DM with `source.connect`: the credential is a reply
  to the host's prompt, taken before anything records it. `source.channels` lists what it can read,
  `source.bind` picks what to collect, and MAMA collects it for that person only (first poll 7 days
  back), stored as `personal-<kind>-<person hash>` with their scope; the common session and other people never
  read it. A new batch starts no turn: the agent agrees a report cadence with the person and creates
  a personal job. `source.list` and `source.disconnect` manage them; disconnecting, offboarding and
  erasure delete what was collected, and the personal export includes it. Migration 006.

### Added

- Personal accounts. An owner-role person connects their own Chatwork or Slack account from their
  DM: the agent calls `account.connect`, the host asks for the token as a reply in that DM, takes
  the reply before anything records it, deletes it from the chat and checks it with the service.
  Every reply to an account prompt stays with the host: one that comes late, after a restart or
  as a caption is deleted and the person is asked to start again.
  A person's personal-records export includes the writes they proposed from their DM, and
  erasing their records deletes them.
  Messages proposed from that DM then post as that person, and only that person approves them.
  Cards name the account; the proposal keeps its id and the run posts only while the same account
  holds the credential. `account.list` and `account.disconnect` manage them; offboarding removes
  them. Calendar writes stay in the common group until a person can connect their own Google
  login.

- Chatwork and Slack messages through approvals: `chatwork.message.send` and `slack.message.send`
  post in a room or channel the source reads, only after an owner approves the card, in an
  owner's own turn too. The card shows the room by name, the account it posts as (the install's
  Chatwork account, the Slack bot) and the whole message. A room the source does not read is
  refused when proposed, and so is a room the source ignores. A refused post (a Slack rate limit
  included) says it was not posted. A post whose answer was lost, timed out after 30 seconds or met
  a server error is stored as unknown, never as failed, so it is not approved and sent twice.
  Slack posts go through a client that never retries.
  A proposal whose card would be too long for Telegram is refused with how much to shorten it,
  instead of being stored with no card.
  Slack needs the bot's `chat:write` scope.

## [0.83.0] - 2026-11-17

### Added

- Approvals in Telegram. The agent proposes a write it may not run in the turn with
  `approval.propose`; the host stores it and posts a card made from the stored input, with Approve
  and Reject buttons, to the common group, where any owner-role member decides. DMs do not propose
  yet: a DM's write will run on that person's own connected account, which cannot be connected
  yet. `google.calendar.write` leaves owner-role DM grants for the same reason. An approved card runs the stored write once and shows the
  result; a card expires after 24 hours. A write that was running when MAMA stopped is marked
  unknown and never run again. `google.calendar.write` is the first action behind it, so a meeting
  found in a source can be booked once an owner approves.
  Cards and the conversation name the person who decided, as registered; the record keeps their
  id.

- The common session on Codex can read through the account's Codex apps (Google Calendar,
  Gmail, Drive); their write tools are not offered. Each call is
  recorded in `tool_traces` as `codex_apps:<tool>`. Member sessions keep them off.
- `google.calendar.write`: the owner agent creates, changes or deletes an event in the owner's
  Google Calendar, with a Google Meet link when asked and invitations sent to its attendees, on
  any backend (Claude included). Same grants as `google.read`, and only in a turn an owner
  started with their own message, so text from a source cannot book or cancel; not in a replay.

### Changed

- The Google login's calendar scope is `calendar` (read and write) instead of
  `calendar.readonly`. An install signed in before this release signs in again with the line
  `mama doctor` prints; until then a calendar write is refused with that instruction. With no
  Calendar source on, that line has no calendar scope: add
  `https://www.googleapis.com/auth/calendar` to its `--scopes`.

## [0.82.0] - 2026-11-16

### Added

- Usage and the backend's limit. `mama status`, the viewer and `/status` show each person's runs
  and tokens, today and over seven days, per session, and the backend login's limit as its CLI last
  reported it during a turn. In `/status` an owner's DM shows every person, a member's DM their
  own, and a group none.
- The viewer's Runtime page shows the service, the boot stage, the last boot and error, the limit,
  and each person's usage and actions by name; Connectors shows each source's last poll and error.
- The release process states what a 1.x upgrade keeps (data, config, commands, the update path)
  and what needs a 2.0.

### Removed

- The viewer's `/api/tokens/*` routes, which always answered empty; usage is in
  `/api/runtime/status`.

### Fixed

- One failing Slack channel no longer fails the whole poll, the same fix as Chatwork's. The
  channels that answer are recorded, each from its own last success; the failed channel is named,
  with its reason, as the source's error and in the log, and is read again from where it failed
  once it answers. A channel the bot cannot read (not a member, removed or archived) is reported
  without holding the others back. A failed name lookup now fails its channel for the next poll
  instead of recording the user id as the author.
- One failing Chatwork room no longer drops the whole poll. The rooms that answer are recorded;
  the failed room is skipped, named in the source's error (reports list it with the failing
  sources) and the log, and read again from where it failed once it answers, also after a restart. A room that got more than 100 messages between polls is reported
  (the Chatwork API cannot page back to the older ones) instead of losing them silently.
- On Linux, `mama tools install` names the exact command when LibreOffice or the Noto CJK fonts
  are missing: `sudo apt-get install -y libreoffice-writer libreoffice-calc libreoffice-impress
fonts-noto-cjk` where apt exists.

### Changed

- Discord and Slack owner messengers and members without the owner role are marked
  experimental: they have not run live yet. `mama init --section discord` or `slack` says so when
  one is turned on, the enrollment action tells the agent to say so, and the README and guides
  label them.
- The people guide marks the parts never used live as experimental: owners suspending each
  other, erasing a person's records, enrolling from a DM and a rule change asked in a DM.
- The README and the docs front page say Docker and Windows are not supported, and the README's
  1.0 progress counts what is done today (47 of 47, Docker left out of 1.0).
- The setup guide and README list Linux (Ubuntu 24.04) as supported. A fresh install from the docs
  on Ubuntu 24.04 reached a DM reply, a source recorded as work and an answer citing it.

## [0.81.1] - 2026-11-16

### Fixed

- Direct messages are written in Telegram's format from the first reply. Member sessions, which
  answer every DM including the owner's, now get the same Telegram format guide as the common
  session; before, a fresh install answered DMs in Markdown, shown as literal `**` and `#`, until
  the owner corrected it.
- The setup guide's first line names Ubuntu 24.04 (in testing) beside the Mac, and the note that the
  document tools could not be installed no longer ends in a doubled period.

## [0.81.0] - 2026-11-15

### Added

- `document.render` works on Linux. Each render step (LibreOffice and the toolkit's Python) runs
  under `bwrap` with the same limits as macOS's `sandbox-exec` profile: no network, the system
  read-only, private empty `/tmp` and `/run` (so no D-Bus bus or agent socket is reachable), every
  denied folder and file hidden, and only the render's folders writable; `bwrap` runs by its
  absolute path. `mama tools install` smoke-renders on Linux too; it needs LibreOffice and the
  Noto CJK fonts from the system packages. Proven on Ubuntu 24.04: an owner DM made a two-slide
  Korean PPTX, rendered and fixed it, and sent it.

### Changed

- On Linux the install command's one administrator step also installs `bubblewrap`, `socat` and
  `python3-venv` where apt exists (after `apt-get update`, waiting up to five minutes for apt's
  lock), and runs through `pkexec` in a desktop session, so a password window opens and the person
  types nothing in a terminal (owner, 2026-11-15); elsewhere it uses `sudo` as before. It reports
  the folders and linger apart from the packages, so a failed apt no longer reads as nothing done.
- iMessage is a source on macOS only: setup does not offer it elsewhere, refuses it before saving
  anything, and the connector names the reason if a hand-edited config enables it on Linux.

### Fixed

- `mama update` and `mama service install` find the backend the service already runs on
  `start.sh`'s PATH when the shell running them lacks it. Before, an update from a non-login shell
  (an SSH session without `~/.local/bin`) stopped at the service files and rolled back.
- `mama doctor` over SSH on macOS says the session cannot read the login keychain, where Claude
  keeps its login, instead of telling you to sign in again to a service that is signed in.
- Setup's sandbox refusal names the PATH it read ("this PATH"), and on WSL a `wslpath` failure is
  named as such, with the file to open, instead of "explorer.exe is not installed".

## [0.80.0] - 2026-11-14

### Added

- When MAMA starts after being down, the owner is told when it stopped and started and which
  report hours passed with nothing sent: the full reports by hour and the number of reminder
  hours. The report schedule writes `runtime/report-schedule-alive.json` every minute for this,
  and keeps a notice there until it is delivered, trying again each minute and after a restart. A
  restart that passes no report hour, such as an update, sends nothing. Before, a 29-hour stop
  (2026-11-12) left the owner with no notice at all.

- `mama init --section <part> --non-interactive` for every part, not only `connectors`, so the
  person's agent changes the setup without a terminal. The answers that are not secret come from
  the environment: `MAMA_INIT_BACKEND` and `MAMA_INIT_MODEL` (`model`, which names a signed-out
  backend's login instead of running it), `MAMA_INIT_TIMEZONE`, `MAMA_INIT_DISCORD` or
  `MAMA_INIT_SLACK` (`on` or `off`, with `_CHANNEL_ID` and `_USER_ID` when on) and `MAMA_INIT_JEV`.
  Each secret is entered on the setup page: a new bot token (refused tokens are asked for again on
  the page), the Discord and Slack tokens and the Jev key. A stored Discord or Slack token is kept
  unless `MAMA_INIT_REPLACE_SECRETS` names it, which now replaces the Slack app token too; a name
  the part does not ask for is refused.
- `mama secret set <NAME> --non-interactive`, with the value on the setup page.
- `mama uninstall --data --confirm-home <path>`: without a terminal, the MAMA home's path given by
  the person's agent, after it has shown the plan, confirms the removal in place of typing it back.

### Fixed

- Linux, found on the first run on Ubuntu 24.04 (WSL2):
  - A member's shell runs. Claude's Linux sandbox binds its bridge sockets in `TMPDIR`, and a
    member's was under its workspace, a 151-byte socket path past the 108-byte limit, so every
    member Bash failed with "Failed to create bridge sockets". A member's Claude now gets its short
    private temporary folder; the sandboxed shell's own `TMPDIR` is unchanged.
  - Init refuses a Claude backend whose shell sandbox cannot start (no `bwrap` or `socat`) before
    anything is written, with the command to run (`sudo apt-get install -y bubblewrap socat` where
    apt exists); doctor names the same command. Before, the service started and every turn failed.
  - An update no longer rolls back on systemd. A stop exits 143 by design, which the unit counted
    as a failure, so the update's doctor step read the service as failed; the unit now has
    `SuccessExitStatus=143`, and a stop or a rewritten unit clears a failed state an older unit left.
  - On WSL, init opens the setup page in the Windows browser through `explorer.exe`.
- A member's shell runs MAMA's Node.js. Members are denied the home directory, so the install's
  `~/.mama/node` could not run there, and `node` in a member's shell was whatever came next on
  PATH: Homebrew's v25 on the test Mac, nothing on a host without another Node. Boot now gives
  sessions the daemon's own Node at `<tools_root>/node/bin`, ahead of the host PATH: a copy of a
  Node under HOME (the official single-file build the install uses, checked to run before it is
  kept), or a link to one outside HOME, such as Homebrew's, which needs the libraries beside it.
  Only `node` is given; npm and npx would need the network the shell is refused. Boot logs
  `members' node: <version> at <path> (copied|linked|unchanged)`, and `mama uninstall --data`
  removes the folder (owner, 2026-11-14).
- A source-change notification whose send may not have arrived is sent again on each later pass,
  from the first unconfirmed chunk, until a send is confirmed, on Telegram, Discord and Slack.
  Before, the pass asked for the send every five seconds and the delivery ledger refused it each
  time, so the notification never arrived and its input never closed. A notification can now
  arrive more than once, when a send that reported a failure did reach the messenger (owner,
  2026-11-13). Reports and files are unchanged.

## [0.79.1] - 2026-11-01

### Fixed

- Enabling a source no longer asks again for a token `auth.env` already holds, so it cannot
  switch a messenger to another bot (#552). The Slack and Discord sources read the same token as
  the Slack and Discord messengers (`MAMA_SLACK_TOKEN`, `MAMA_DISCORD_TOKEN`). Before, enabling
  the source, even to add a channel, asked for that token on the setup page, and a token entered
  there became the messenger's at the next start. Now
  `mama init --section connectors --non-interactive` keeps a stored token and prints that it did;
  a blank value counts as missing, as it does for boot and `mama doctor`, and is asked for. It
  asks for a stored token again only when `MAMA_INIT_REPLACE_SECRETS` names it, on a field that
  says which messenger that is on also reads it, and refuses a name that no source being enabled
  reads, before it looks for the sources' tools. At a terminal, `--section connectors`,
  `--section slack` and `--section discord` ask before replacing a stored token, naming the
  sources and messengers that are on and also read it; Enter keeps it. `--section connectors` no
  longer asks for the Slack app token, which only the messenger reads. For a source whose stored
  token is refused, `mama doctor` names `MAMA_INIT_REPLACE_SECRETS`.
- `mama uninstall --data` removes the MAMA home entry by entry, goes on past one it cannot
  remove, and names each one. Before, on Node 22 (the Node the install command installs), the
  first failure stopped the removal, so later entries stayed, credentials among them, and only
  that failure was reported (#540).
- When anything before the MAMA home cannot be removed (a person's folder or temporary files, a
  retired folder, the common skills or a toolkit version), `mama uninstall --data` keeps the MAMA
  home and the program, names what could not be removed, and ends with the command to run again
  once it is cleared, with `--toolkit` when it was given. That rerun finds what is left through
  the kept config and database, a person's temporary files included after `member_root` went.
  Before, the home went with the config and database that name those folders, so the rerun did
  not find them and their data stayed with nothing pointing to it (#541).

## [0.79.0] - 2026-11-01

### Added

- `google.read`: the owner agent reads Gmail, Calendar and Sheets, and a Google Doc, Sheet or
  Slides file as text, live through `gws`, which the daemon runs with its own sign-in. The agent
  names the method as gws takes it (`service`, `argv`, `params`); read methods only, and no gws
  flag is an input, so nothing is sent or uploaded. Each call runs in a directory of its own that
  is removed after it, and a response gws writes to a file instead of printing (a parameter such
  as `alt` or `callback` asking for another format) is refused, never left on disk. A list
  returns one page with its `nextPageToken`; a result over 100,000 characters is refused with how
  to narrow it. A replay turn cannot use it: Google read now is past the replay's window. A missing `gws`, no sign-in, a sign-in without the service, an API not enabled in
  the client's Cloud project, and a rate or quota refusal each come back saying what to do. The
  result is quoted as external evidence and each call is in `tool_traces`. The common session has
  it in chat, source changes and reports, and an owner-role person in their own DM; members
  without the role and room sessions do not. Drive files are still found with `drive.read` and
  fetched with `drive.download`.
- Closing summaries for finished work. Every hour MAMA orders the work it saw closed or cancelled
  since its first start with this version, ten items at a time. For each, the agent writes one
  summary: the rounds, the points of outside feedback, who did what, and how it ended. Then a
  later question reads one place. The order is checked item by item: a revision from the order's
  run that leaves a description counts, as does a `work.no_update` naming an item whose summary
  is already current. A status-only revision does not count. An item that
  stays unchecked is ordered again, and after three orders it is logged as lost. `work.no_update`
  can now name work items (`commitmentIds`) as well as observations.
- A daily board check. Once a day, before the first full report, MAMA orders work items to
  compare with the board: up to ten open items whose Trello card moved after the item was last
  revised, and up to ten items in progress or in review with no source event in over 30 days,
  oldest first. The agent reads each card live and either revises the item with the reason or
  says why it stays. Each item is checked like the closing summaries. An item that was kept, or
  given up on after three tries, comes back only after it is revised again. The stale-work step
  leaves the daily page, since this order now does it.
- Telegram commands MAMA answers itself, without a model turn, listed in the bot's command menu:
  `/whoami` (your Telegram ID and whether MAMA knows you as an owner or a member), `/status`
  (MAMA's version, whether a turn is running in this conversation, what waits; owners, in their
  own DM, also see every conversation and the sources), `/new` (starts the conversation over;
  refused while MAMA still works on something of that person's or a message of theirs waits) and
  `/help`. In the common group an owner's commands act on the common session and a member's on
  their own group conversation. Unregistered senders still get no answer, a command addressed to
  another bot is left alone, and any other command goes to MAMA as a message.
- `mama init` sets up a new install and starts it:
  - **Checks first, before writing anything:** the backend is installed, at least the verified
    version, and signed in; Telegram accepts the bot token; the member and tool folders stay
    outside HOME. Those folders default to a folder of the user's (`Shared/mama-<user>/…` in the Shared folder beside the home folders
    on macOS, `/var/lib/mama/<user>/…` on Linux), and init refuses one another account owns or can
    write.
  - **Sign-in:** init signs nothing in. A backend that is not signed in stops it before anything
    is written, and init names the login with the backend's full path (`claude auth login`, or
    `codex login` in MAMA's Codex home, which init creates), for the person's agent to run.
    `mama init --section model` runs that login on its terminal, and offers the only backend on
    PATH as the default answer (#539).
  - **Then in order:** writes the setup, registers the person running it as the first owner,
    installs the document tools, installs and starts the service through `mama service`, and
    waits until the daemon reports it is running and the viewer answers `/health`. Last, the
    daemon runs one real backend turn in a session of its own, so the login is proven as the
    service runs it; a failure names `mama logs` and `mama doctor`, and the install command run
    again checks it after a fix.
  - **Repeat-safe:** a failed run continues from its last finished step.
    On a finished setup, init says so, names `mama doctor`, `mama service restart` and
    `mama update`, and exits 0 (#538, #539).
  - **No typed Telegram IDs:** last, the bot sends a six-digit code to whoever messages it
    privately, and the code entered on the setup page names the first owner; that owner's
    `/bind` in a group names the common channel. Messages the bot held from before are dropped, a
    bot another program already reads is refused, and no `/bind` within 15 minutes stops setup
    with the way to continue.
  - **One part again:** `mama init --section <part>` asks one part of a finished setup again
    (`telegram`, `model`, `timezone`, `connectors`, `discord`, `slack`, `jev`) while MAMA is
    stopped. The answers get init's checks, the result must pass the checks MAMA runs at boot
    (delivery routes included) before anything is written, tokens go only to `auth.env`, and the
    other parts stay as they were. A new bot must already be in the common group.
  - **Without a terminal:** `mama init --non-interactive` reads `MAMA_INIT_*` variables, and takes
    the bot token and the pairing code on its setup page.
  - **No longer offered:** the Kagemusha bridge, which a fresh install cannot use, and the
    launch-agent question, since the service is installed for you.
- `/stop` in Telegram stops the turn running in that conversation and keeps the conversation: the
  message it was answering is told it was interrupted and is not run again, and messages sent
  after it still run. In the common group an owner stops the common session's turn and a member
  their own.
- A daily release check. Once a day the daemon asks npm for the latest MAMA OS release and keeps
  the answer. `mama status` and `mama doctor` show it without a network call of their own: a newer
  release and how this install updates (`mama update`, or the git commands for a checkout), that
  this version is current, or when the last check failed (#534).
- `mama update` updates an npm install to the latest release, or to the version you name:
  - **Nothing changes first:** it asks the registry npm uses and shows the plan (`--dry-run`
    stops there). It installs the new version next to the old one, so a failed download changes
    nothing. A version older than the running one is refused (#535), and so is a release whose
    Node.js range (`engines`) leaves out the Node that MAMA runs on (#539).
  - **Then the swap:** it lets running turns finish as `mama stop` does, stops MAMA, takes a
    backup with credentials and swaps the two versions. The new version writes `start.sh` and the
    service file, checks the install, and starts with new work held. Once it runs and its viewer
    answers, the held work runs, and the backup and the old version are removed (#535).
  - **A failed step puts the old version back** with its own `start.sh` and service file, and
    starts it. A check that newly fails under the new version counts as a failed step. The
    database comes back from the backup only when the new version changed its schema, and the
    report says how many inputs that arrived after the backup were dropped (#535).
  - **Cut off:** if `mama update` itself is killed, `mama doctor`, and `mama status` on a stopped
    install, name the `mama update --rollback` command that resolves it. `mama restore` refuses
    until then (#535).
  - **A git checkout** gets the commands that update it instead: stop, `git pull`,
    `pnpm install`, `pnpm build`, `service install` and `service start` (#535).
  - **The first update** needs a `start.sh` that this version's `mama service install` wrote, and
    says so otherwise (#535).
  - On an install the install command made, the report ends by naming the install command when
    the new release pins another Node.js (#539).
- `/update` in Telegram updates MAMA. Only an owner can run it, in their own DM or in the common
  group. It runs `mama update` as a job of its own, with no model turn, so it works even when the
  backend does not. Progress comes back to the same chat: versions, steps and error codes, never a
  path. While an update runs, another `/update` says only since when. A git checkout answers with
  the commands that update it; asked in the group, those go to the owner's DM, since they name
  folders on MAMA's machine. `/update` is in the bot's command menu (#536).
- An install command, `install.sh`, attached to each MAMA OS release starting with this one
  (#538):
  - It runs on macOS and Linux, on x64 or arm64, and reads no terminal. A new install is given
    its backend (Claude Code or Codex) with `--backend`, and `--non-interactive` or `--no-init`.
  - It puts Node.js in `~/.mama/node`, at a version it pins and checks by hash, MAMA OS in
    `~/.mama/npm`, and a `mama` command in `~/.mama/bin`. The backend is installed with its
    vendor's installer when none that runs is on PATH.
  - It adds `~/.mama/bin` to PATH in a marked block of your shell's startup file (for fish it
    prints the line instead), then runs `mama init --non-interactive`.
  - On Linux it shows one `sudo` command and runs it: MAMA's folders under `/var/lib/mama`, and
    linger, so the service keeps running after you log out. If sudo is refused, it prints the
    command and goes on.
  - Run again, it skips what is already in place. It will not take over a MAMA home that another
    install set up.
  - When a release pins another Node.js, running it again moves MAMA to that Node with
    `mama update --node` (#539). That lets running turns finish, stops MAMA, swaps the Node in and
    checks that MAMA starts on it. A new major version first rebuilds the installed packages for
    that Node, before anything stops. If a step fails, the old Node is put back and started. If
    the move is cut off, the next run of the install command finishes or undoes it, and
    `mama status` and `mama doctor` say so.
  - `mama doctor` warns when such an install runs another Node.js than its release pins (#539).
- How to get `gws` when a Google source needs it (Calendar, Gmail, Drive, Sheets). `mama init`,
  `mama init --section connectors` and `mama doctor` look for it where MAMA's service runs it: on
  start.sh's PATH, or, before `mama init` has written start.sh, on the PATH it will write, which
  carries the folder where the terminal finds `gws`. When the service would not find it, they
  print how to install it and how to sign in. On an install the install command made, both
  commands use MAMA's own Node and put `gws` where the service finds it:
  `PATH="$HOME/.mama/node/bin:$PATH" ~/.mama/node/bin/npm install -g --prefix ~/.mama/npm @googleworkspace/cli`,
  then `PATH="$HOME/.mama/node/bin:$PATH" ~/.mama/npm/bin/gws auth login --scopes <scopes>`.
  Other installs get `npm install -g @googleworkspace/cli` or `brew install googleworkspace-cli`,
  then `gws auth login --scopes <scopes>`. The login names the OAuth scope of every Google source
  that is on (see Changed), since one login serves them all. Before it, `mama init` and
  `--section` name the OAuth client gws signs in through: a Desktop app client from Google Cloud
  Console, saved as `~/.config/gws/client_secret.json`. When only the terminal finds `gws`, they
  say that `mama service install` adds its folder. MAMA's service does not start while such a
  source is on and `gws` is missing, and they say so: `mama init`, continuing a setup that
  stopped, names `gws` again and says to install it now and run the install command again, and
  `--section` no longer enables the source (below). Doctor's fix for a source that does not
  start, or whose sign-in is refused, names the same login command, and the sources' own errors
  point to `mama doctor` for those commands instead of a bare `gws auth login` (#543).
- `mama init --section connectors --non-interactive` enables sources without a terminal, for the
  person's agent, while MAMA is stopped:
  - It reads `MAMA_INIT_CONNECTORS`, a JSON object of `connectors.json` blocks keyed by source
    name, checked as boot checks `connectors.json`. A source name or setting MAMA does not read is
    refused.
  - The tokens the sources read, as each source names them (Trello's key too), are entered on the
    setup page, one field each, and go only to `auth.env`.
  - The other parts of `mama init --section` still need a terminal.
- A source is enabled only once its tool is installed where MAMA's service finds it and signed
  in, from either form of `mama init --section connectors`. With a Google source and `gws`
  missing from start.sh's PATH, boot stopped; signed out, every poll failed. The section saves
  nothing and prints how to install `gws`, or the OAuth client file and the login
  (`gws auth login --scopes <scopes>`, naming the OAuth scope of every Google source that is on,
  since one login serves them all), then "Then run this again." The sign-in is each source's own check, run in the
  environment start.sh gives the daemon: one read with that source's own scope (Gmail its
  profile, Drive `about`, Sheets its first spreadsheet, Calendar the calendar), so a sign-in made
  for other services is refused too, with gws's reason.
- Each refusal of `mama init --section`, an expired setup page included, ends by saying MAMA is
  still stopped and how to start it (`mama service install` first while no service is
  installed). On an install the install command made, the section's lines
  name `~/.mama/bin/mama`.
- An enabled source already in `connectors.json` that boot cannot build refuses the section, which
  names it and says how to turn it off: its block with `"enabled": false` in
  `MAMA_INIT_CONNECTORS`.
- `mama init --non-interactive` opens a setup page on this machine for the bot token and the
  pairing code, once every other answer has been checked:
  - The page listens on 127.0.0.1 at a path of 32 random bytes, and answers only a request whose
    one Host header names `localhost`, `127.0.0.1` or `[::1]`, on any port. The address goes
    only into `open.html`, a 0600 file in a 0700 folder, which init opens with `open` or `xdg-open`;
    the address is never printed or passed as an argument, and the folder goes with the page. If
    no browser opens, init prints the file's `file://` path.
  - It takes the token, checked with Telegram, then the code the bot sent, by form POST. A refused
    token or a wrong code is shown with its form again. After one token and one code it closes.
  - Unused, it closes after 15 minutes, and setup stops without writing the setup; only the two
    folders it made before the page opened stay. Neither the token nor the address appears in a
    printed line or on the page.

### Changed

- The Google login MAMA prints (setup, `init --section connectors`, `mama doctor`) asks for
  explicit scopes, `gws auth login --scopes <scopes>`: read-only for Gmail, Calendar and Sheets,
  and full Drive access, which `deliver.drive.file` needs to upload into the owner's folder and
  set its readers. It was `-s <services>`, which in a terminal opened gws's scope picker and
  otherwise asked for gws's defaults (`gmail.modify`, full Calendar and Sheets). An existing
  sign-in keeps working; signing in again with the printed line narrows it.
- A closing summary, once checked, is not ordered again even if a later write clears or replaces
  it. Before, an order was placed again when that happened within a week.
- `mama stop` lets running work finish first. MAMA claims nothing new: messages, source changes
  and reports that arrive wait for the next start, and Telegram commands such as `/stop` still
  answer. The stop waits until running turns finish and their replies are delivered, and prints
  what it waits for. It gives up after one `agent.max_turn_ms` for each turn that may still run,
  plus a minute, or when the daemon stops answering; then nothing changes and it exits 1.
  `mama stop --now` stops at once, as before. `mama service stop`, `mama service restart`,
  `mama uninstall` and, on macOS, `mama service uninstall` stop the same way, and `mama status`
  shows while a stop holds new work. A daemon older than this version refuses to drain, and
  `mama stop` then names `--now` (#533).
- `mama backup --restart` stops a running install the same way, backs it up and starts it again
  through its service, also when the backup fails. Without an installed service it refuses before
  it stops anything (#533).
- `mama status` shows the Node.js version the daemon runs (#539).
- `mama uninstall --data` also removes the program the install command put in the MAMA home
  (Node.js, MAMA OS and the `mama` command), after everything else. Without `--data` it names that
  program as staying. Both name the startup files that hold the install command's PATH block, for
  you to remove. `mama backup` no longer lists that program as left out, since the install command
  makes it again (#539).
- `mama service install`, for an npm install, also puts the npm prefix's `bin` folder on
  `start.sh`'s PATH, where npm puts commands installed beside MAMA (#539).
- The install script asks nothing and runs from an agent's shell. A found backend must run before
  the installer is skipped: its `--version` must exit 0 and print a version, so a shim with no
  backend behind it gets the vendor's installer. A set-up install needs no flags: it runs
  `mama init --non-interactive`, and without `--backend` it keeps the backend it has.
- Slack, Chatwork and Trello sources read only `MAMA_SLACK_TOKEN`, `MAMA_CHATWORK_TOKEN` and
  `MAMA_TRELLO_TOKEN`, so the setup page never takes another secret, such as the owner bot's
  token or `MAMA_AUTH_TOKEN`. A block without `auth.tokenName` reads that name. A Slack or
  Chatwork block without one read `SLACK_BOT_TOKEN` or `CHATWORK_API_TOKEN` before; it now needs
  `MAMA_SLACK_TOKEN` or `MAMA_CHATWORK_TOKEN` in `auth.env`, and doctor names the one missing. A
  block that names any other variable stops boot until it is corrected, and doctor names it.
- `mama doctor`'s fix for a source token that is missing or refused names
  `mama init --section connectors --non-interactive` with that source's block, whose setup page
  takes the token, instead of `mama secret set`, which needs a terminal. A messenger's token
  still names `mama secret set`.
- The package README and the install guide (`docs/start/owner-setup.md`) describe setup through
  the person's agent: the sentence to give it, naming this repository, and the install command it
  runs, with `npm install -g` for a person who keeps their own Node.js. The guide lists the
  supported versions of Node.js, Claude Code, Codex and macOS with their sources, what the install
  command makes, how a new Node.js release is moved to, and the known limits: no setup path yet for
  Linux over SSH or without a desktop, and the document tools on a Mac account without its own
  Homebrew.

### Removed

- The interactive whole setup: bare `mama init` is now a usage error. `mama init --non-interactive`
  is the setup, run by the person's agent ("Set up through your agent" in
  `docs/start/owner-setup.md`), and its messages say to run the install command again. The tunnel
  settings are read from the environment: `MAMA_CF_ACCESS_ISSUER`, `MAMA_CF_ACCESS_AUD` and
  `MAMA_VIEWER_HOSTNAMES` together, and optionally `MAMA_VIEWER_OWNER_EMAILS`. Sources, Discord,
  Slack and Jev are set up with `mama init --section`.
- The init variables `MAMA_INIT_OWNER_TELEGRAM_ID` and `MAMA_INIT_COMMON_CHAT_ID`, and
  `MAMA_TELEGRAM_TOKEN` as an init variable (the secret name stays): the setup page takes the token,
  and the bot's pairing code and `/bind` name the owner and the common group.
- The package no longer installs Express. Its only use was an old report router with write routes
  that nothing ever served.

### Fixed

- A Notion, Discord or Telegram source whose block names another token than its own is refused
  when the source is built, in the section, doctor and boot; before, only its start in boot
  refused it.
- Gmail, Drive and Sheets' sign-in check is a read with the source's own scope. It ran
  `gws auth status`, which exits 0 signed in or not and does not say which services a sign-in
  grants, so doctor reported a signed-out source, or one without its scope, as signed in.
- Calendar starts as the other Google sources do, when `gws` runs. Its calendar read is its sign-in
  check, so a sign-in that ended (a testing-mode client's, after 7 days) fails its polls and
  doctor's check instead of stopping MAMA at boot.
- A backend failure such as a signed-out Claude CLI or an API error no longer arrives as MAMA's
  answer. The turn fails, its message is told it was interrupted, and `daemon.log` names the
  error. Before, the CLI's error text was sent as the reply and the run was recorded as committed
  (mama-core).
- A scheduled full report or reminder that a newer report already covered is no longer sent.
  Before, a report whose first send failed stayed queued and kept being retried, so it could still
  go out days late; one had waited 13 days. Reports already stuck this way close after the next
  full report is sent (#542).
- After a report's send fails, MAMA no longer writes the same hour's report again every minute
  (#542).
- If the clock is behind the latest report sent, MAMA queues no report and logs an error each
  minute naming that report's time, until the clock passes it (#542).
- `mama stop` no longer refuses a MAMA that is just starting. In its first moments MAMA holds the
  install before it can answer the stop or say which process it is. The stop used to report
  "does not answer on its control socket" and leave it running, or report "unknown (pid 0) holds
  the install" as still running after it had already stopped it (macOS). It now waits up to 5
  seconds for MAMA to answer, then lets it finish what runs and stops it as usual. `mama stop
--now` waits the same way, only while the holder is still unnamed, before it stops the service.
  Running the install command again right after a Node move was cut off hit this: the install
  command stopped with "MAMA on it did not stop" and changed nothing (#546).

### Security

- gws's credential store is now closed to the agents' own file reads and shell, as MAMA's own
  credentials are (owner, 2026-10-31): its config directory (`~/.config/gws`, the legacy
  `~/Library/Application Support/gws`, or the one `GOOGLE_WORKSPACE_CLI_CONFIG_DIR` names) and a
  `GOOGLE_WORKSPACE_CLI_CREDENTIALS_FILE`. MAMA's Google sources and `google.read` run on that
  sign-in, and an agent that could read it, or run `gws auth export` against it, could carry the
  refresh token, with Drive write access, out in a reply or a fetched URL. Claude's Read rules
  and shell sandbox and the Codex permission profile all deny it; the daemon's own gws calls are
  unaffected. Other tools' credential stores stay as they were.
- Another website open in your browser can no longer read through MAMA's viewer in your name.
  Before, a link or a page your browser had allowed onto this machine could make one viewer
  request, such as a memory search with words it chose. MAMA ran that search as yours and kept
  the words in its record of your actions. The viewer now answers such a request with 403 and runs
  nothing. It records the request in `security-events.jsonl` as `cross_origin` and alerts you as
  for other viewer security events. A page on another port of this machine counts as another
  website. The viewer itself, a link or bookmark that opens it, curl and local tools work as
  before. Through the tunnel, a bookmark to an `/api` address opened after your Cloudflare Access
  sign-in expired comes back from the sign-in page as another website's request and gets 403;
  open the viewer instead.
- The board's live updates allow 8 open connections at once. Another connection is refused with
  503 and a line in `daemon.log`, instead of each one adding memory without limit. The browser
  does not retry a refused connection: that board keeps its content and its refresh button but
  shows no live updates until the page is reloaded. A connection whose browser left while MAMA
  was still checking its Cloudflare Access sign-in is no longer kept open for good.

## [0.78.0] - 2026-10-16

### Fixed

- A generated `start.sh` keeps the package manager's tool folders on PATH (`/opt/homebrew/bin`,
  `/usr/local/bin`), when they exist, ahead of the system's. The agent's shell runs
  the tools the owner installed there, such as python3 with its packages; they had been dropped.

- `member_root` and `tools_root` are compared by their real letter case, so on a case-insensitive
  disk a root written as HOME in another case (`/USERS/name`) is refused as overlapping HOME,
  instead of being accepted and placing member workspaces inside the owner's home.

### Added

- `mama uninstall [--dry-run] [--data [--toolkit]]` stops whatever holds the install and removes
  the service. With `--data`, once the MAMA home's path is typed back on a terminal, it also removes
  the MAMA home, each registered person's folder under `member_root` and the retired ones, and the
  common skills under `tools_root` (`--toolkit`: the toolkit's versions too); `member_root` and
  `tools_root` go only once empty, so a misconfigured root loses nothing but MAMA's entries. Paths
  the config sets outside the MAMA home are listed as staying. `--dry-run` lists it all.

- The daemon writes its own output to `daemon.log` (`logging.file`), rotated at 10 MB with five
  compressed archives; `security-events.jsonl` rotates at 5 MB the same way. The service manager
  keeps only what comes before the daemon reads its config, in `logs/crash.log`, which `start.sh`
  empties at start past 1 MB (`mama service install` rewrites the launch files). Writes stay
  synchronous, so no line is lost or reordered across a rotation, and the file is emptied in place,
  never replaced, so a launch file that still redirects into it keeps working. A rotation that
  fails is written to the log and tried again after another limit's worth.
- `mama logs [-n <lines>] [--follow]` prints the daemon log's last lines and follows it across a
  rotation.

- MAMA OS refuses to open a database a newer version migrated, before anything writes to it, and
  the daemon stops with a clean exit so its service does not restart into the refusal; other
  commands print the refusal's own text. `mama doctor` checks the schema read-only against what this version knows, per migration source:
  a newer one fails (install the version that wrote it, or restore a backup taken with this one),
  an older one reports that the next start migrates it, and an unreadable file is reported.

- `mama restore <archive>` puts a `mama backup` archive onto a stopped install. The manifest is
  read as untrusted: only the names a backup keeps, nothing beneath a link, credentials only in a
  backup that says it holds them. Files are extracted and checked against their hashes, links
  are made from the manifest (absolute ones too), and modes are set as recorded. The restored
  config keeps the backup's settings with this install's paths, and each part goes where that
  config puts it, folder by folder. Attachment paths in mailbox inputs and the connector event
  index move to this install's roots in one pass, with the tables' update triggers set aside so
  no event is renumbered and delivered again; raw stores and evidence keep theirs. Each
  destination goes aside while its copy takes its name, under a write-ahead journal: a failure
  puts everything back, and after an interruption the daemon and `mama doctor` refuse until
  `mama restore --rollback` resolves it. The target keeps its credentials when the archive has
  none, and its `start.sh`; the owner's Codex threads start over. While a restore is unfinished
  the daemon, `register-owner` and `mama backup` refuse with a clean exit, so a service does not
  restart into it.
- `mama backup` archives the wiki on its own wherever it is, so a restore puts it where that
  install keeps its wiki.

- `mama backup [--include-secrets] [--logs]` writes one archive of a stopped install to
  `~/.mama/backups/` (0600), the one folder the agents cannot read: the database copied with
  SQLite's backup and checked with `integrity_check`, the raw stores checked too, the MAMA home's
  state, the workspace, every person's folder under `member_root`, the published common skills,
  the wiki MAMA writes and Jev's vocabulary, each where config puts it. A manifest records each
  entry's mode, symlink target and SHA-256 and every configured path as written and as it really
  is, and the archive is read back against it before it is kept. Credentials (auth.env, the Codex
  login, the Jev key, an MCP configuration with servers besides MAMA's, and a config or start.sh
  that holds a token) go in only with `--include-secrets`, logs only with `--logs`; Codex homes
  and their sessions never (sessions start over after a restore). It names everything it left out,
  and it is refused beside a running daemon and for a kept file or folder that is a link.

- `mama doctor` checks an install as its service would run it, without changing it: config and
  `connectors.json` as boot loads them, `member_root`, the Node in `start.sh` (present, outside one
  version's folder, and able to load MAMA's SQLite module), the backend on that script's `PATH`
  with the daemon's environment (its version against the oldest one MAMA was verified on, Claude
  Code 2.1.299 and Codex 0.160.1, and whether it is signed in), the shell sandbox (it starts one),
  the secrets each enabled messenger and source needs and each source started as boot starts it and
  asked whether its credentials work, the Telegram token and whether the bot is in the common group
  and reads it, the toolkit, the daemon (answering, booted, each source's last poll) or the port it
  would bind, the service manager and each log past its cap. Each problem names what to do, and it exits
  1 when a check fails. `--json` for scripts, `--offline` makes no network call (Telegram and the
  sources are not asked), and `--report` prints a summary for a bug report: versions, platform,
  setting and source names, the checks in doctor's own words, the last boot's stages and recent
  errors reduced to failed stages, connector names and error codes. Paths, values, ids and message
  text never enter it.

### Changed

- The agents can no longer read `~/.mama/backups/`, which can hold every MAMA credential.
- Poll state is written to a temporary file and renamed into place; an unreadable one is kept as
  `poll-state.json.corrupt-<time>-<pid>` with an error in the log, where it used to be dropped
  without a word.

- A daemon that fails to boot prints the stage that failed and points to `mama doctor`.
- The Chatwork and Slack sources name the token they read (`auth.tokenName`) when asked what they
  need; they named the default.
- The iMessage source opens `chat.db` read-only and only when it exists; a missing database used
  to be created empty.
- `init` and `service install` write Homebrew's stable `opt/node` path into `start.sh` instead of
  the versioned Cellar path that an upgrade removes. `service install` reads `$HOME`, `${HOME}` and
  `~` in the old `PATH` as the home folder, so it no longer reports them as dropped.

- The daily page closes the day: the daily turn fixes what it got wrong (a revision with its
  evidence for a wrong or stale item, a saved or revised lesson), saves an owner correction that
  was only promised as a lesson (a standing rule is listed for the owner to confirm in the common
  channel), settles up to ten items in progress or review whose latest source event is over 30
  days old, and checks the previous day's lessons against what it can read. It had listed its
  misses on the page only, and the next day repeated one.
- `work.list` takes `lastEventBefore`: items whose latest source event is before a time, for stale
  work that a backfill or correction rewrote later (`changedBefore` compares write time).
- One process holds an install at a time. The daemon, a replay or backfill, and `register-owner`
  take an exclusive lock on `~/.mama/runtime/daemon.lock` before they open the database, so a
  second one is refused before it changes anything (a second daemon used to migrate the live
  database, rewrite the workspace settings and reset the web fetch mode before failing). The
  operating system releases the lock when the process ends; a failed stop keeps it until then. A
  refused daemon exits cleanly.
- `mama status` asks the running daemon through `~/.mama/daemon.sock` and shows its version,
  boot stage, running turns, waiting inputs, connectors and last error (`--json` for scripts); it
  exits 0 when running and 3 when stopped, and it works on Linux, where it used to fail because it
  called `launchctl`. `mama stop` unloads the LaunchAgent that runs the daemon or asks the daemon to stop, waits up to
  two minutes until the install is released, and says when something else holds it or started in
  its place.
- A stop during boot unwinds what has started; signals were handled only after boot.
- `mama service install|start|stop|restart|status|uninstall` writes and runs the service: a
  LaunchAgent on macOS, a systemd user unit on Linux (`--enable-linger` keeps it running after
  logout). Both restart the daemon only after a failure, so a stop or a refused second daemon stays
  stopped; the LaunchAgent used to restart on every exit. The unit signals the daemon alone
  (`KillMode=mixed`), so it stops its children in order. `install` regenerates `start.sh`, carries
  its `export` lines over verbatim, names what else it does not reproduce and every change to what
  the daemon runs (exec target, PATH, log level), keeps the replaced files under `runtime/`, and
  refuses to replace a `start.sh` that mama did not write without `--replace`, or to write one when
  the backend cannot be found. `start` starts a loaded LaunchAgent whose daemon has exited; on
  Linux `mama stop` and `mama status` go through the unit.
- A daemon stopped by a signal exits 128 plus the signal's number (143 for SIGTERM), as a killed
  process would, so its service brings it back; a stop asked for through `mama stop` exits 0.
- The generated `start.sh` exports `MAMA_LOG_LEVEL` from `config.yaml`'s `logging.level`. The core
  logger reads only that variable, so a fresh install logged at `ERROR` whatever the config said.

## [0.77.0] - 2026-10-15

### Upgrading

- Run `mama tools install` again to get numpy, pandas and matplotlib in the document toolkit.
- Turns with no person in them stop opening web pages. If a report or job needs a site, list its
  host in `agent.autonomous_web_fetch`.
- After the restart each session starts a new thread, because its standing text changed.

### Added

- The document toolkit adds numpy, pandas and matplotlib, so sessions can analyse tables and draw
  charts with Korean and Japanese labels (Agg backend, the toolkit's Noto CJK font). Run
  `mama tools install` again after upgrading to get them. The lock is generated from
  `toolkit/requirements.in` with the command in its header and covers every Python the installer
  accepts (3.10 and newer), with older numpy, pandas and matplotlib pins on 3.10 and 3.11.

### Changed

- An owner's DM reads the owner policy as the common session's working rules, read-only, with
  work items, reports, the board, the wiki and the policy left to the common channel. Asked what
  it could do, a DM had listed the common session's duties as its own. Every session is also told
  that its workspace `.git` only bounds settings lookup: the Claude CLI reports it as a repository.
- A turn with no person in it (source changes, record orders, reports, notices, personal jobs)
  fetches web pages only from the hosts in `agent.autonomous_web_fetch` (none by default, `*` for
  all). It keeps web search, and turns where a person speaks keep web fetch. Choosing a page is a
  judgment, and a page address can carry text to any host (owner, 2026-10-15).

### Fixed

- `deliver.*.file` reads a relative path (`files/...`, as `document.render` returns it) in the
  caller's own workspace. It resolved against the daemon's working directory, so the first send
  of a rendered file failed with a missing file under HOME.
- `document.render` finishes again under the daemon. Its sandbox denies the host render root, as
  every agent's does; LibreOffice stats that root and waited until the two-minute timeout, so
  every office render failed with `sandbox-exec timed out`. The render may now read the root's
  metadata only.
- An owner's DM can open a Google Drive file, such as a sheet: `drive.download` saves it in that
  person's own downloads, where the DM reads it. The DM found the file with `drive.read` but could
  not fetch it.
- Member management, enrollment, the time zone and common skill publishing change only from the
  common channel (`owner_chat_id`) or a person's own DM, as owner policy already did. An owner's
  message in another allowed group was accepted for them too.
- A `code_act` script whose first call failed while another call was still running returned
  `write EPIPE` instead of the failure. The host's answer to a worker that already finished no
  longer replaces the script's own result.

## [0.76.0] - 2026-10-14

### Added

- Personal jobs (`schedule.job.*`), in a person's own DM turn only. A job is a 5-field cron with
  an IANA time zone and an instruction. Runs must be at least an hour apart across a year of
  daylight-saving shifts, and at most ten jobs may be active. Each due run is a stateless turn
  under the person's current access. `[ack]` sends nothing; any other result goes to the DM once
  and is archived as a job exchange (#481, #482).
- Event notices: from a record order, the common session names a member with `member.notice`
  (refs only). The member's own stateless turn re-reads the refs under its current access and
  decides whether to tell it. Nothing returns to the common session (#483).
- A managed document toolkit, installed by `mama tools install` under `tools_root` (on macOS
  also the last step of `mama init`; elsewhere set `tools_root` first):
  - a hash-pinned Python environment with python-pptx, python-docx, openpyxl, PyMuPDF,
    pdfplumber, reportlab and Pillow;
  - LibreOffice;
  - Noto Sans and Serif CJK fonts.

  Every session gets it first on its shell PATH. On macOS, `document.render` turns a workspace
  document into a PDF and page images under a sandbox, with no network and with size and time
  limits (#484).

- Skills per person (#485):
  - A workflow record saved in a DM is that person's skill; one saved in the common channel is a
    common skill.
  - `skills/<name>/SKILL.md` folders are a person's file skills.
  - `skill.publish` and `skill.unpublish` publish common file skills from the common channel.
  - `skill.list` and `skill.read` serve the common session and every member's DM, not a group
    room session. Nobody reads another person's skills.
- `manage.member.name`: owners name members, and every session shows the names (#479).
- Members in the common channel (#489):
  - A member without the owner role works in the group in a session of its own for that room,
    under its granted partitions, with no personal records and no skills.
  - Its chat reads start at its enrollment, and its records are bound to it.
  - A queued group message whose sender lost the owner role moves once to that member's room
    session.

### Changed

- Owners manage members from their DMs and suspend and resume each other. Self-suspend,
  offboarding an owner and grant changes on an owner are refused (#478).
- Each person has its own turn chain, so a DM no longer waits for the common session or another
  person's turn. Directory changes take one exclusive lane (#480).
- Restart recovery is per person: a ready outbound message to an active member's DM recovers
  after a restart, and an uncertain personal input closes or gets one interruption notice (#477).
- Erasure is a durable job (#486):
  - It resumes after a stop or crash.
  - Nothing is erased until Telegram confirms the export, and only what the export held is
    erased.
  - Only the erasing member waits.
  - The receipt is recovered after a restart.

  Shutdown stops intake first, lets running work finish or reach a resumable point, then closes
  the transports and the database last.

- An owner's DM reads the owner rules, names its person and has web search and fetch. A personal
  session no longer gives the model the owner's account email (#475, #476).
- A DM is told where its readable sources live, with each source's chat families, on a new session
  and on the first turn after each start. A wrongly named source is refused without reading as a
  permission problem, and `trello.read` names boards next to their keys (#487, #488).
- Owner policy and rule writes need a message in the common channel, from an owner's turn there
  or from a member's room session, recorded with the member. Another allowed group, a DM, Slack
  and Discord cannot change them (#489).

## [0.75.0] - 2026-10-12

### Changed

- Owners are members. Telegram admits a private chat by the registry into that member's own
  session, also when the chat is listed in `allowed_chats`; a group in `allowed_chats` admits only
  active members with the `owner` role, into the common session, with the sender stored on the
  input and the chat item. DM attachments go to the sender's downloads folder, and DM replies,
  interruption notices and their recovery go to that person's DM and chat (#473).
- An owner's DM session is a member session with no web tools; the `owner` role adds reads of the
  common scopes, connectors and channels (never another person's DM), `drive.read`, all Trello
  boards, `report.read` and the help topics. Common changes are refused there and made in the
  common channel. `manage.member.*` refuses owner-role targets; enrollment is unavailable for now
  (#473).
- Breaking: `telegram.owner_user_ids` is refused and `telegram.owner_chat_id` must be a group or
  supergroup id; `mama init` asks for the common group. `mama register-owner <telegram id>` (daemon
  stopped) registers each owner as a member with the `owner` role, moves the first owner's DM chat
  and checkpoints to that person and resets the common Codex thread (#473).

## [0.74.0] - 2026-10-11

### Added

- `records.export` and `records.erase` for members (own message turn only; no principal input;
  owner, delta, scheduled, replay and subagent turns are denied). An export runs after its turn and
  sends one zip to the member's registered DM (50 MiB): the member's core and chat records and the
  files of its runtime, temp and retired trees, never credentials or host account files; links that
  leave the member's trees are named and left out; one export per member at a time. `records.erase`
  previews counts and issues a single-use token; a later member message confirms it. After that turn
  settles the host retires the member, sends the export and, once Telegram accepts it and the files
  are unchanged, deletes the member's trees, chat index, core records (B1), chat raw rows and DM
  ledger entries, then serves the member again and records a plain receipt in its chat. Failed,
  oversized or uncertain deliveries erase nothing (#471).
- Host receipts to a registered member DM (`TelegramGateway.sendMemberText`) (#471).
- Dependency `fflate` 0.8.3 for the export zip (#471).

### Changed

- The owner's conversation record keeps each enrollment selection and its receipt (#468).
- `manage.member.list` returns `recentEnrollments` (#469) with owner-local times and the zone
  named (#470).
- The shared turn chain can run host work next and hold its slot until an input settles; only an
  erasure pauses claims while it runs (#471).

## [0.73.0] - 2026-10-10

### Added

- Owner member management (owner message turn only; targets must be registry members, so the owner
  and co-owners are refused; refused without `member_root`): `manage.member.grant` and `.revoke`
  (project-partition memory reads; reset the member's session, keep its files), `.suspend` and
  `.offboard` (cancel queued inputs, reset and stop the session, set the runtime directory aside
  under `member_root` and the temp directory under the member temp root), `.resume` (fresh
  environment with the remaining grants) and `.list` (principal, status, grants; no transport id).
  Retries finish an interrupted cleanup (#466).

### Changed

- The enrollment keyboard prompt says where the button is; an id in `owner_user_ids` is refused as
  an owner (#465).

## [0.72.0] - 2026-10-10

### Added

- `manage.member.enroll` in the owner role: callable only in the owner's own message turn (delta,
  scheduled, report, replay, member and subagent turns are denied); takes no person, chat or
  grants; refuses without `member_root`. The Telegram gateway sends the owner's DM a one-time
  `request_users` keyboard, matches the `users_shared` reply in memory, and the host completes the
  enrollment on the serial turn chain: it refuses the owner's own id, ids in `owner_user_ids` and
  inactive members, registers or moves the identity, clears a new member's directory and temp root,
  validates access and paths before commit, serves the member, and sends the owner a receipt
  without the Telegram id (#463).

## [0.71.0] - 2026-10-09

### Added

- `member_root` and a session per principal: each active member gets its own intake, session key,
  agent id, workspace, downloads, Claude config directory and Codex home under `member_root`, on
  the one shared serial chain; boot serves active members; a member session starts from its own
  chat and holds no owner policy; Codex tool calls use the turn's access (#455).
- The member native boundary: Claude Read and Edit rules and the Bash sandbox, and the member's
  Codex permission profile, deny the owner's home, owner data paths and other members' directories;
  each member gets a short Claude temp root of its own. Members sign in with the owner's logins in
  their own homes (#456).
- `deliver.telegram.file` in the member role: the file comes from the caller's own
  `workspace/files` and goes only to the one Telegram DM the registry resolves for it; a hard link
  or a path through a symlink is refused (#458).
- Each Claude member session binds its own deny-all proxy; a member's refused connection is stored
  and alerted as principal, host and time only, grouped per member and host, and the security
  viewer shows it as `member_connect` (#461).

### Changed

- Owner rules are recognised by the writing principal, not by a messenger chat ref (#454).
- In a member turn, `memory.save` with `replaces` and `memory.retire` refuse a target not bound to
  the member's personal scope alone (#457).
- The owner's chat reads use its own channels (stored chat channels with rows bound to the owner)
  instead of a connector-wide read; the stored-source reader, `source.recent` and
  `schedule.upcoming` use one access rule instead of owner exceptions; the owner's checkpoint list,
  session-start source inventory and viewer memory stats run under its access (#459).
- The owner's native session denies the product database (with `-wal` and `-shm`), the raw
  stores, `member_root` and the member temp root, logical and physical paths, on both backends;
  boot refuses `agent.codex_cwd` inside the connectors directory (#460).
- A member's shell starts stay in `tool_traces`; they no longer reach the owner's alerts (#461).

## [0.70.0] - 2026-10-08

### Added

- The owner's write scopes include every partition a member grant ever named, re-read on each use;
  `defaultScopes` is `ownerMemoryScopes`, so unscoped owner writes are unchanged for the daemon,
  whose extra `scopes` are that same set. A caller passing other extra `scopes` no longer binds
  them to unscoped writes (#451).
- `memory.share` in the member role (#452).

### Changed

- A member grant is refused against the owner's default scopes (#451).

## [0.69.0] - 2026-10-08

### Added

- `resolvePrincipalAccess`: the owner's access unchanged, and for an active member its own user
  scope, its memory grants as read scopes, chat plus granted sources, its own Telegram DM and the
  member role; a memory grant on an owner scope fails loud. Nothing admits member messages yet
  (#448).

### Changed

- For non-owners, `help` lists only the caller's actions and no owner procedures (#448).
- Model runs record the turn's principal (#449).
- `source.read` of an erased observation fails with `observation_erased`; the viewer shows erased
  stubs; session and report memory leave erased records out (#449).

## [0.68.1] - 2026-10-07

### Fixed

- `mama register-owner` binds every ID in `telegram.owner_user_ids` to the owner principal instead
  of refusing more than one; a conflict on any of them writes nothing.

## [0.68.0] - 2026-10-07

### Added

- `mama register-owner` registers the owner as an active owner principal under the daemon's owner
  id, bound to the one Telegram id config admits as the owner; run once, it prints only the result
  and row counts (#444).

### Changed

- `work.list` returns the caller's visible work instead of failing when some is outside its
  scopes, and `work.create`/`work.revise` need at least one scope when they state scopes (#445).

## [0.67.1] - 2026-10-07

### Fixed

- `work.list` input mistakes return `invalid_input` instead of `internal_error`: an unknown view,
  `ids` without `view=detail` or `view=links`, wrong field types or ranges, times without an
  offset, text with no searchable characters (checked once, so an empty board no longer lets it
  through), and malformed or foreign cursors. Stored-state, visibility and host-invariant failures
  keep their class.

## [0.67.0] - 2026-10-07

### Added

- Each owner model run records its token usage and compaction count (mama-core migration 101).

### Changed

- A source delta carrying `replay` runs under `owner:replay` instead of the owner session;
  finishing a replay resets both sessions, so the next owner turn starts with startup context.
- The knowledge construction names its embedder (mama-core 7.0.0).

### Fixed

- An iCal event without `LAST-MODIFIED` that returns to an earlier version gets an observation
  id and is recorded again, so the iCal poll saves and the event reads as current instead of
  cancelled. State saved before keeps its address until the event changes.

## [0.66.0] - 2026-10-07

### Added

- Owner messages and delivered replies are saved as raw items of a `chat` connector, bound to the
  owner. An owner message is saved before its mailbox row is accepted, and a failed save fails the
  intake. Each messenger saves the text it actually sent when the reply is marked delivered.
- An owner turn passes the message's observation as the session's source ref, so a correction's
  provenance returns the owner's words.
- `manage.policy.read` returns the owner policy, its fingerprint and whether it differs from the
  latest revision. `manage.policy.update`, refused outside an owner chat turn and on a stale
  fingerprint, records the reason and the full text as an owner-scoped revision carrying the owner
  message, then replaces the file. A retry with the same operation id returns the first outcome.
- A memory write that would replace, retire or impersonate a policy revision is refused.

### Changed

- `owner.messages` and the session start read the stored conversation. Replay windows and
  `source.recent`'s default list leave `chat` out; a named chat channel and `source.search` reach
  it.
- The corrections procedure sends a standing correction to the owner policy and a situational one
  to `memory.save`. The full-report and record procedures say the policy carries the standing rules
  and the agent reads situational rules with `memory.search` before writing.
- `manage.wiki.publish` refuses a page without a type instead of filing it as an entity; the
  backfill format requires the type.
- A failed Telegram placeholder send is logged.

### Removed

- The owner rule index on record orders and in `help({topic: 'full-report'})`, and the lessons
  recalled on record orders.
- The call shapes in the corrections and daily procedures; the daily page keeps its path, title
  and type.
- The conversation record and session store, the mailbox-backed exchange readers, and the unused
  Telegram streaming callbacks, queued marker, edit throttle and HTML closer.

## [0.65.0] - 2026-10-05

### Added

- Record orders carry the lessons recalled on their lines and an index of the owner's rules: each
  rule's topic and when it applies. The agent opens the ones that apply with
  `memory.search({topicPrefix})` before it writes.
- `help({topic: 'full-report'})` returns the procedure with the same owner rule index, for scheduled
  and requested reports alike.

### Changed

- The full-report procedure: the owner's rules for reports set its order and wording, and the five
  parts are the layout when no rule does. The board's pipeline is built from `work.list pipeline`,
  one row for every open item; the report names open items by their importance; an item past its
  deadline is settled (done, cancelled or a new deadline) instead of carried; every item waiting on
  an owner decision is listed.
- A turn's time line reads `2026-10-05 Mon 21:18 (Asia/Seoul)`: the year, weekday and time in the
  owner's zone, in place of the ko-KR locale string. Source line stamps keep `MM-DD HH:mm`.

### Fixed

- `work.list` pipeline rows give the due day, in the owner's zone, of an item stated with an exact
  due time (`dueAt`); such items showed no deadline on the board.
- The daily procedure names the page's publish fields (path, title, type `daily`, content and
  `expectedContentVersion`); the first publish of each night was refused for a missing title.
- The corrections procedure gives `memory.save`'s call shape (`source` as an object, `replaces` as
  `[{id, reason}]`); owner corrections were refused on their first call and saved on a retry.

## [0.64.0] - 2026-10-05

### Added

- `deliver.drive.file`: a workspace file up to 2 GiB is uploaded to the owner's Drive folder
  (`delivery.drive.folder`) and shared with the readers in `delivery.drive.readers` (a domain, a
  group or a user). A retry of the same operation finds the earlier upload instead of sending it
  twice, and a checksum mismatch removes the copy and fails the call.
- `manage.wiki.move`: the agent moves wiki pages inside the wiki, up to 500 per call, all or none;
  links are left for the agent to update.
- `file_delivery` (default true) on Telegram and each messenger turns file sending on or off; a
  messenger with it off has no `deliver.<messenger>.file` action.
- Each WebFetch call raises a security alert naming its URL, grouped per host within a minute.
  WebFetch stays allowed.
- The memory graph draws what the filters select: one dot per record, one per work item for its
  updates, faded dots for linked records outside the filter (`/api/memory/links`).
- Memory search finds Korean and Japanese words with a particle attached or inside an unspaced
  sentence (mama-core 5.5.0).

### Changed

- The daily order writes `daily/YYYY-MM/YYYY-MM-DD.md`, and a day counts as written when its page
  is anywhere under `daily/`. Date-named pages keep their exact path in every folder under
  `daily/`.
- The host writes no `index.md`; Home.md is the wiki's table of contents and does not list daily
  pages.

### Fixed

- The viewer serves its built files under `/viewer/b/<stamp>/`, a stamp of the build, so an edge
  cache holding the old scripts no longer leaves the page blank after a deploy.

## [0.63.0] - 2026-10-04

### Added

- The viewer's memory tab is a timeline of what was saved. Pick a period (today, 7 days, 30 days
  or one day, in the owner's time zone); the list goes by day, then kind (owner rules, learned
  rules, decisions, facts, work updates), then work item with its updates (opened, updated,
  withdrawn). Kind chips keep their counts while one kind is shown, the text search runs on the
  server, and each record says which turn wrote it: owner chat, source update or report. Served by
  `/api/memory/timeline`; an explicit window covers at most 31 days.
- Picking a record draws that record and its direct links only (`/api/graph/neighbors`): the
  source messages it rests on, what it builds on and what it replaced. The legend names every dot
  and line in plain words with counts, and the detail panel shows the text and its evidence.
- The owner agent has `memory.read:timeline` (mama-core 5.4.0), so "what did you save this week"
  can be answered in chat.

### Changed

- The turn reminder and the record order name open work by the statuses `work.list` accepts
  (pending, in_progress, review or blocked). Waiting on an owner decision is judged from each
  item's latest record, since no status marks it. The words "open" and "waiting" read as statuses,
  and `work.list` refused them.
- A refused tool call names the allowed fields and the expected shape (mama-core 5.4.0).

### Removed

- From the memory tab: the whole-graph load (up to 2,000 nodes), the topic and outcome filters,
  graph search, the Save outcome control (the read-only viewer refuses its route), the Export
  buttons (no route served them), and the confidence and similar-decision rows.

### Fixed

- The memory list on a desktop window no longer keeps the full width set by the phone layout.

## [0.62.0] - 2026-10-04

### Added

- Backfill a past period as complete history. `mama-backfill/1` is the file format: items with
  their revisions in event order, each citing exact source ids, plus mentions grouped by their
  stated reason, links (also from existing work), lessons and wiki pages. `mama backfill <file>`
  pushes it through the owner actions with the daemon stopped and judges nothing; a re-run replays
  its receipts and an edited payload is refused. Existing work is bounded by its first revision
  after the period, so the later state stays current and `asOf` inside the period answers from the
  backfill. An existing wiki page takes section appends and keeps its evidence ids. Guide:
  `docs/guides/backfill.md`.
- `work.revise` accepts `appliesUntil`. The full report picks changes by event time and names
  work written since the last report about earlier events as late recordings. `mama replay` takes
  `--from` and `--until`.
- `trello.read` reads the current Trello state live, from granted boards only: boards, cards (a
  board or one list), one card with its checklists and latest actions, and search. A Trello failure
  is the action's error; nothing is cached.
- `drive.read` reads Google Drive live (shared drives, browse, a file by id or link, name and
  content search) and `drive.download` saves a file, exporting Docs, Sheets and Slides as docx,
  xlsx and pptx. Nothing from Drive is stored and the Drive change poller stays off.
- `delivery.interrupted_notice` gives the notice for a cut-off owner turn in the owner's words.
  Telegram posts it as a reply to the message that was cut off.
- `agent.max_turn_ms` (default one hour) caps a whole owner turn.

### Changed

- An owner turn stops only after `agent.timeout` without progress (default ten minutes) or after
  `agent.max_turn_ms` in all. Every CLI event and tool use counts as progress, and a long turn keeps
  its session. It used to stop at a fixed limit however much work was still arriving.
- The Trello poller stores every board action, in the same shape as the history import, instead of
  diffing open-card snapshots, so comments, attachments, due dates, copies and archive reach the
  history. An edited comment becomes its action's next revision. The snapshot state file is gone.
- Imported Trello actions are stored as readable lines (card, list, who and what changed) instead
  of their JSON. The whole action stays in the item metadata. The replay window shows the stored
  line.
- `source.recent` and `source.search` return the stored channel value as `channel` and the
  display name as `channelName`, so a listed channel works as the `source.search` filter.
- The record procedure takes a work item's project name from its project page, written exactly; a
  channel says where a message came from, not which project it is about.
- The Tasks page is read-only, as the viewer is: it shows the status as a badge and says that
  changes go through the messenger.
- Memory search keeps short Korean, Japanese and Chinese words, counts and acronyms, and ranks the
  strongest text match first (mama-core 5.3.0). It used to drop every word of two characters or
  fewer and list its weakest text matches first.

### Fixed

- Slack replies posted only in a thread are collected. The poll read the channel history only, so
  such a reply was never seen. It now reads replies for threads with new activity in the last 30
  days.
- An input parked uncertain after a cut-off turn is closed once what it still owes has a place:
  an answer delivered for an owner message, a record check for a delta or record order, the next
  report tick for a report. It used to stay claimed forever.
- Startup no longer fails when `delivery.interrupted_notice` is set. Route validation treated
  every key under `delivery` as a messenger route.

### Security

- An agent's outbound attempts reach the owner as security alerts. A shell call that runs a
  network client, a package install, a git remote operation, an upload tool or an HTTP or socket
  script is recorded in `security-events.jsonl` and sent through `delivery.security_alerts`. A send
  always alerts; plain attempts within a minute are grouped. Nothing is blocked, and web fetch and
  web search stay open.
- The Claude owner's shell sandbox network goes through a proxy MAMA runs on loopback. It refuses
  every connection, as the empty sandbox allowlist did, and reports each attempt with its
  destination. A direct socket that ignores the proxy is still refused by the sandbox, and only the
  command layer reports it: a script that opens a socket inside its own code, behind a command that
  is not recognised as outbound, reaches the owner with no alert and no destination.
  `docs/rebuild/egress-alerts.md` lists each path out and what sees it.
- `mama replay` and `mama backfill` refuse to run while the daemon runs.

## [0.61.2] - 2026-10-01

No changes. The release tag follows the mama-os version, and v0.61.1 exists; this release ships
plugin 2.1.5.

## [0.61.1] - 2026-10-01

### Fixed

- A stimulus parked uncertain is reported once, when it is parked. Reconciliation threw again for a
  row that was already uncertain, and the runtime remembers reports only per process, so every
  daemon start logged the same rows again (11 lines at each start, the oldest from 2026-09-27) and
  `daemon.log` could never be clean. The rows stay uncertain; only the repeat is gone.
- Chatwork and Trello poll errors name the cause of a failed fetch, as
  `fetch failed: other side closed`. Node's fetch keeps the reason outside the message, so the
  intermittent Chatwork failures in `daemon.log` (one room at a time, recovered on the next poll)
  and the Trello `fetch failed` ones could not be told apart. A Trello transport error now names
  its board, as an HTTP error already did.
- The recent decisions at an owner session start leave out records that only amend another (a
  retirement or an outcome change), as recall does. A retirement was the newest active record
  right after it was made, so it could take a place in the list as "Status 'stale' applied to …".
  None was in the list yet (26 among 934 active records, none in the newest 10).

## [0.61.0] - 2026-10-01

### Changed

- Only the owner changes an owner rule (owner, 2026-10-01). A rule (lesson, preference, constraint,
  workflow) written in an owner-chat turn is an owner rule. `memory.save` replacing one and
  `memory.retire` of one are refused in any other turn: a source-change turn, a subagent, a replay.
  Rules learned in other turns are memory too, and any turn may add or change them. Whose rule it is
  comes from the message ref the host stores with it, since the mailbox forgets handled messages
  after seven days.
- The lessons shown with each turn say whose word each one is: `[owner rule]`, which wins a
  conflict, or `[learned]`, advice from earlier work. Before, every line read as advice.

## [0.60.2] - 2026-10-01

No changes to MAMA OS. The release tag follows the mama-os version, so plugin 2.1.2 ships with
this version.

## [0.60.1] - 2026-09-30

### Changed

- `code_act`: plain data a script leaves on `globalThis` is handed to the same model run's next
  script, also after the script threw, and the result lists it in `kept`. A full report that
  failed on one row was written again from the start, up to four times in one turn; now the
  failed part is fixed and the rest is kept. The worker still lives for one call only.
- `report.publish`: the contract no longer asks for slots under 6 KB (the host accepts 512 KB).
  The model measured every slot against it, and one report failed on `TextEncoder`, which the
  sandbox lacks, and was written again. The line repeating what the pipeline is was removed.
  The full-report procedure says to keep each built section on `globalThis` and fix the part
  that failed.

### Fixed

- `code_act`: a single line of several statements ran only its first one, because any line not
  starting with a keyword was returned as one expression. Code is returned only when it parses
  as one expression.

## [0.60.0] - 2026-09-30

### Added

- `work.link`: link a work item to another item, a record, a person, an observation, or a link it
  corrects, with the reason the agent judged. It writes no revision, so the item does not count
  as changed.
- `work.list` view `links`: every link from or to any revision of an item, with its reason,
  writer, evidence, correction and the other end's title and status.
- Help topic `cases`, indexed by the question (did something like this happen before, how did it
  end): read the item's links first, search on the kind of problem when there are none, and link
  a confirmed earlier case with its reason.

### Changed

- Turn lessons rank on the turn's own text and do not take records a search reached through a
  link (`includeRelated: false`).
- The viewer graph draws stored edges only; revisions of one item are no longer joined by a host
  edge, and the viewer's "Earlier records" block, which read no edges, is removed.

## [0.58.1] - 2026-09-29

### Changed

- Each owner action is listed with its arguments; `help` returns types, descriptions and examples
  as text; the tool-use example shows a targeted, filtered read. See the root CHANGELOG.

## [0.58.0] - 2026-09-29

The owner agent runs in the reference operator's structure: a short session start, lessons that
match the message at hand, one line per action with `help` for the full contract, and a separate
record turn for each source change that MAMA checks against the work ledger. Before upgrading, move
always-apply corrections into `~/.mama/owner-policy.md`. See the root CHANGELOG.

## [0.57.0] - 2026-09-27

The product layer is rebuilt around one owner agent on Claude or Codex; see the root CHANGELOG
and docs/start/owner-setup.md. Breaking: the CLI is `init | secret | daemon | replay | status |
stop`, the Telegram bot token moves from config.yaml to auth.env (MAMA_TELEGRAM_TOKEN), and keys of
the old product layer are ignored.

## [0.56.0] - 2026-09-13

### Added

- Owner messages, completed responses, and connector deltas carry immutable observation references
  through durable sessions and the same model run.
- `registry_correct` is available to the owner agent through native and Code-Act catalogs with
  signed scope, principal, agent, and revision enforcement.
- Raw observation detail and graph current-projection responses preserve exact evidence identity.

## [0.55.0] - 2026-09-13

### Added

- Registry lookup/upsert are available through the gateway and Code-Act catalogs.
- Gateway and retained operational HTTP saves carry explicit record item and actor references.
- Owner-action receipts support truthful service operation origins without synthetic model runs.

## [0.54.0] - 2026-09-12

### Removed

- Removed the second localhost runtime on port 3849, including startup/takeover, shutdown cleanup,
  health probing, WebSocket proxying, direct viewer-session routes, and query-token authentication.
- Unauthorized requests no longer parse or record query-token-specific metadata.
- Removed direct `ws` runtime and type dependencies.

### Changed

- Runtime status awaits live health checks and gives live gateway pass/fail state precedence over
  stored connector settings while limiting generic output to the public connector catalog.

### Kept

- The port 3847 operational API, reports, raw evidence, graph, uploads, health, messenger delivery,
  durable session storage, and shutdown ordering.

## [0.53.4] - 2026-09-12

### Removed

- Removed the unused browser Viewer, frontend workspace, static routes, and UI command queue.
- Removed the active `webchat_send` tool advertisement and executor while retaining historical
  stored-effect compatibility.

### Kept

- The shared operational API on port 3847, graph routes, report delivery, messenger and native
  tool paths, CLI commands, and durable session continuity remain supported.

## [0.53.3] - 2026-09-12

### Changed

- Connector collection and raw evidence readers now use the shared core source archive while
  preserving existing revision, provenance, isolation, and reopen behavior.

## [0.51.2] - 2026-09-08

### Fixed

- Board maintenance now recognizes successfully saved analysis without requiring the agent to rewrite the host-managed task pipeline. This prevents an unnecessary follow-up repair after completed work while retaining checks for partial, failed, or unrelated execution results.

## [0.51.1] - 2026-09-08

### Fixed

- Board refresh can resume after a confirmed atomic task creation without weakening the replay block for shell/native or unsettled effects.
- Telegram owner replies and reports render supported HTML as native text entities, including streamed and multipart answers. Styling rejection preserves the text, and legacy pending deliveries retain their original chunk boundaries after upgrades.
- The formatting guide is part of the shared owner session policy instead of repeated report prompts.

Existing installations with historical plain-text-only owner instructions should update those local instructions to permit the Telegram HTML subset. The owner-confirmed local report rendered five bold headings; its roughly 166-second response is a single observation, not a percentile guarantee.

## [0.32.2] - 2026-08-02

Cline is now a first-class persisted backend with role-scoped native tools and the shared Code-Act
gateway. Provider quota errors are classified and safely bounded; route timeouts, shutdown,
capacity admission, mutation settlement, and session quarantine prevent ambiguous side effects
from being replayed. Runtime-owned model compaction replaces fixed host token thresholds
(TG-03, TG-04, TG-05, TG-06). See the repository root CHANGELOG.md for full details.

## [0.27.6] - 2026-07-24

Hotfix: the 0.27.5 token telemetry recorded NULL for every workorder because the
agent-loop client wrapper rebuilt its return value and stripped `totalUsage`.
The wrapper now forwards it, and a wiring guard pins the return shape. The NULL
rows were themselves the honest signal the 0.27.5 persistence fix was designed
to produce - under the old zero-coercion this gap would have been invisible.

## [0.27.5] - 2026-07-24

Observability repairs: the report audit now sees Code-Act gather, and token
telemetry flows again on the Stage-2 workorder path.

- The full-report tool-use audit classifies the host tools a `code_act` run
  actually executed (carried as `hostToolsInvoked` in the result), ending the
  false "executed NO gateway gather tools" warning introduced when the report
  lane moved onto Code-Act in 0.27.4. A compute-only or write-only report still
  warns; the no-fallback guarantee is unchanged.
- Stage-2 workorder runs record `tokens_used` in `agent_activity` again. The
  legacy persona recorder was lost at the 07-21 cutover, blinding cost
  measurement (13,927 runs unmeasured). Usage now rides the worker run result
  through the consumer's completion events, including temporal completions,
  whose receipt arbitration path previously dropped it.
- Absent usage persists as NULL instead of a fabricated 0, so "unmeasured"
  stays distinguishable from "measured as free"; explicitly reported zeros
  still store 0, keeping aggregates comparable with the pre-cutover baseline.

## [0.27.4] - 2026-07-24

Restores the operator agent's tool surface and gives the owner console an explicit operating
discipline, after live monitoring showed the agent gathering and analysing well but handing the
next step back instead of taking it.

- The scheduled operator report now runs under a built-in least-privilege `operator-report`
  Code-Act role. Without a role the Code-Act path stripped the gateway catalogue and injected
  nothing back, so the report agent ran with zero tool definitions: full reports were delivered
  while logging "executed NO gateway gather tools - task-board substance NOT verified". The role's
  allowlist is derived from what the report is instructed to call, and its envelope still grants no
  send surface and no Trello.
- The owner console carries a stated operating discipline on every reply. It gathers before
  answering, never claims a check it did not run, synthesises instead of dumping tool output, and
  acts by default - doing reversible work (reads, analysis, ranking, drafts, and writes whose only
  audience is the 1:1 console) and reporting the outcome, while still asking first before
  irreversible effects that leave the conversation (cross-channel sends, shared-file uploads,
  credential storage, uncancellable delegation). Onboarding is deliberately excluded.
- Resumed Codex threads are re-anchored through `thread/resume`'s `baseInstructions` instead of a
  user-text `<system-reminder>` replay. The rebuild is lazy and runs only inside the resume branch,
  so live threads and the operator/worker lanes are byte-identical to before.

## [0.27.3] - 2026-07-22

- Verified owner-console Drive workflows can resolve and upload to the folder explicitly selected
  by the owner even when that shared drive is not one of the static connector deliverable roots.
  Non-owner Drive access, capability validation, and private-workspace upload containment remain
  enforced.

## [0.27.2] - 2026-07-22

- Code-Act now uses the Kagemusha five-minute composition budget so bounded multi-image Drive and
  OCR workflows do not fail at the previous 30-second whole-program deadline. Existing memory,
  call-count, concurrency, cancellation, and mutation-settlement guards are unchanged.

## [0.27.1] - 2026-07-22

Codex app-server policy changes and missing durable records are now detected before a model request
and opened with the full current policy. Concurrent Code-Act runs use isolated, wall-clock-bounded
QuickJS async WASM modules under a process-wide live-module ceiling, and nested tools receive the
deadline and parent-turn abort signals. Side-effecting calls keep their bounded slot until their
commit state and every sibling mutation settle or a finite grace expires; late and unknown outcomes
stop the model turn across native, app-server, HTTP, and MCP transports and cannot be requeued by
the workorder consumer. MCP calls serialize and latch ambiguous outcomes. Cancelled Drive downloads
clean up local artifacts, while browser screenshots use exclusive operation-owned temporary files
and reject existing, nested, or escaping destinations. The loop guard distinguishes different
Code-Act programs while still stopping identical repetition. Workorder shutdown also stops before
claiming more queued rows, preserving pending work for the restarted daemon. Full details are in
the repository root CHANGELOG.md.

## [0.27.0] - 2026-07-22

Composable owner workflows and durable Telegram parity: Drive, attachment, OCR, translation,
same-folder upload, and Telegram delivery share one owner-scoped Code-Act surface; inbound response
and report delivery progress survives daemon restarts. Full details are in the repository root
CHANGELOG.md.

## [0.26.0] - 2026-07-22

Telegram and Google Drive owner-workflow parity: allowlisted Telegram chats now support captions,
photos, image documents, and regular documents, while the verified owner console can browse,
download, and upload Drive files through the same role-scoped direct-tool and Code-Act contract on
Claude and Codex. Media downloads are bounded and transient, forwarded image analysis and Drive
reads remain untrusted, Drive uploads are limited to configured destinations, and Drive polling is
asynchronous and page-bounded. Full details are in the repository root CHANGELOG.md.

## [0.25.0] - 2026-07-22

Verified temporal owner-task reconciliation: MAMA can now inspect overdue owner tasks against fresh,
source-bound connector evidence and atomically resolve, finalize, or defer them through the same
role-scoped host-tool contract on Claude and Codex. The release also includes conservative receipt
migration, mixed-version task safety, and bounded shutdown handling. Full details are in the
repository root CHANGELOG.md.

## [0.24.2] - 2026-07-22

Workorder forward-compatibility patch: older binaries now ignore and preserve system workorders
whose kinds are owned by a newer MAMA OS version. Full details are in the repository root
CHANGELOG.md.

## [0.24.1] - 2026-07-21

Codex report-recovery patch: bounded durable-thread reset, full policy rebuild, replacement-session
ownership cleanup, role-scoped Code-Act worker tools, Trello envelope least privilege, and explicit
untrusted-evidence boundaries. Full details are in the repository root CHANGELOG.md.

## [0.24.0] - 2026-07-21

Native Codex app-server and Code-Act parity release, including durable managed threads and native
MAMA host tools. Full details are in the repository root CHANGELOG.md.

## [0.23.0] - 2026-07-18

The owner-console + workorder-ownership release: trust-conditional
`owner_console` role (telegram allowlist DM), artifact-hub tools
(`board_read`/`audit_findings_read`/`report_request`/`workorder_request`/
`workorder_status`), report context carry, memory-write secret filter,
forwarded-message provenance, and the flag-gated Stage-2 durable workorder
pipeline (`MAMA_STAGE2_WORKORDERS`, default off = no behavior change).
Full details in the repository root CHANGELOG.md.

## [0.22.1] - 2026-07-17

Security-utility round: telegram inbound allowlist warning + drop logging,
untrusted-content wrapping for connector-derived text, deterministic hourly
code audit (no LLM loop), security-telemetry purge. Full details in the
repository root CHANGELOG.md.

## [0.22.0] - 2026-07-16

Operator console groundwork and daemon persona boundary repair. Full details
in the repository root CHANGELOG.md.

## [0.21.0] - 2026-07-12

The operator runtime release. Full details in the repository root CHANGELOG.md.

### Added

- **Self-evolving trigger loop** — The agent authors its own triggers from recurring channel
  situations, fires them on future messages to recall memory, and folds everything into owner
  situation reports. A near-duplicate gate blocks variant triggers at authoring time, a review
  pass retires noisy ones, and a citation success circuit records `succeeded` when a delivered
  report names the fired triggers it drew on (`USED_TRIGGERS` machine trailer, stripped before
  the owner sees the report)
- **Operator board at `/ui`** — React viewer with four agent-published report slots (briefing,
  action required, decisions, pipeline) rendered live over SSE, a Triggers tab, and an owner veto
  tray; report slots persist across restarts (`~/.mama/report-slots.json`); task state comes from
  the real task ledger via the kagemusha bridge query tools, never guessed from chat
- **Wiki v5: daily journal + lessons** — The wiki agent maintains an Obsidian vault as an
  append-only daily note per day plus durable lesson pages (`lessons/clients|process|system`);
  configured via the new `wiki:` config section; Obsidian CLI calls are pinned with `vault=<name>`
- **Scheduled memory promotion** — Every 6h (configurable, `POST /api/memory/promote`) the memory
  agent promotes durable judgments from recent channel data into decisions — never task states;
  successful runs emit `memory:promoted`, which chains into wiki compilation
- **Audit alert dedup** — The hourly conductor audit diffs findings against
  `~/.mama/state/audit-findings.json`; a persistent finding alerts the owner once per 24h instead
  of every hour, MINOR findings never alert, and the audit never writes memory

### Security

- **Public-tree PII scrub and history rewrite** — Personal identifiers removed from the tree and
  the full git history rewritten; personal configuration lives only under `~/.mama`

## [0.20.1] - 2026-05-04

### Added

- **Context Compile runtime path** — Added the standalone service, gateway tool, HTTP integration,
  model-run lineage, and trusted `context_packet_id` save provenance for compiled evidence packets
- **Dashboard/wiki Context Compile adoption** — Managed system-agent defaults, legacy config
  migration, personas, and scheduled prompts now route evidence gathering through
  `context_compile` before falling back to `mama_search`
- **Raw-backed connector memory ingest** — Deterministic memory candidate builder and ingest
  path lift connector evidence into scope-bound memory without LLM extraction, with isolation
  tests against the case and decision stores

### Fixed

- **Code-Act policy hardening** — `/api/code-act` now requires an existing `useCodeAct: true`
  agent, intersects request allowlists with configured gateway policy, handles blocked-only policy
  safely, and avoids falling back to full MCP configs for Code-Act-only agents
- **Code-Act allowlist deny-by-default** — `resolveCodeActAgentPolicy` rejects agents whose
  resolved allowed tools are undefined or empty, `buildCodeActRole` no longer falls back to
  wildcard, and `intersectAllowedToolPolicies` distinguishes undefined (fallback) from explicit
  empty arrays (deny-all)
- **Trusted provenance fail-closed paths** — Packet-backed `mama_save` calls now reject invalid or
  unavailable trusted provenance instead of widening scopes or silently dropping `context_packet_id`,
  and `getContextPacketIdForTrustedProvenance` throws on present-but-invalid values so the
  request fails with `context_packet_denied`
- **Tier-3 context_compile fail-closed** — `handleContextCompile` checks `agentContext.tier` and
  `envelope.tier` independently so a non-Tier-3 agent context cannot mask a Tier-3 envelope via
  the previous `??` fallback
- **bindConfiguredScope canonicalization** — Project-scoped connector items now derive a single
  canonical project id from channel config, item metadata, and item.projectId for both
  `projectId` and `memoryScopeId`, and stamp a default tenant alongside the scope so configured
  channel raw evidence is no longer filtered out by the default `tenant_id` boundary
- **Envelope key TOCTOU** — `loadOrCreateLocalEnvelopeSigningKey` uses an atomic `wx`-flag write
  with EEXIST handling instead of a non-atomic `existsSync`+write, so concurrent processes
  converge on the first key written instead of overwriting each other
- **Raw-backed memory save validation** — `ingestRawBackedMemoryCandidates` now requires an
  explicit `success: true` with a non-empty `id` from `saveMemory` before counting a row as saved
- **Wiki-agent feature gating** — `normalizeLegacyMultiAgentConfig` only backfills the built-in
  `wiki-agent` when `config.wiki.enabled` is true, matching runtime provisioning by `runAgentLoop`
  and api-routes-init
- **Managed dashboard persona broader fallback** — Dashboard persona v8 falls back to
  `mama_search` on any non-success `context_compile` result, not only when the worker envelope is
  missing, and the Tools section description matches the workflow step
- **Code-Act gateway allowlist migration test** — `should upgrade old built-in Code-Act gateway
allowlists with context_compile on load` now asserts exact array equality so the migration
  cannot drop a previously allowed tool while adding `context_compile`

## [0.20.0] - 2026-05-01

### Added

- **Reactive envelope runtime** — Standalone now issues and stores signed gateway envelopes, exposes
  public health separately from authenticated envelope status, and audits scope mismatches through
  `agent_activity`
- **Worker evidence APIs** — Added authenticated memory provenance, raw search, agent situation,
  and agent graph/entity API handlers so workers can retrieve bounded evidence without direct DB
  access
- **Envelope-aware gateway tooling** — Code-Act, gateway execution, internal agent-loop calls, and
  model/tool trace paths now propagate envelope context for trusted provenance
- **Strict `mama_search` controls** — Gateway, MCP, Code-Act, ToolRegistry, and generated tool docs
  now expose `scopes`, `strict`, `strictness`, `threshold`, `disableRecency`, `includeRelated`,
  `topicPrefix`, `minLexicalSupport`, and `diagnostics`
- **Persistent process cleanup settings** — `timeouts.persistent_process_idle_ms`,
  `timeouts.persistent_process_cleanup_ms`, and `timeouts.persistent_process_pending_tool_ms`
  let operators tune how aggressively idle CLI processes are reclaimed

### Changed

- **Gateway executor architecture** — Delegation execution and gateway tool execution were split
  into clearer modules, with ToolRegistry kept as the valid-tool source of truth for generated
  prompts and executor validation
- **Connector raw stores** — Raw connector persistence now writes provenance and unified indexes so
  worker APIs can query raw evidence consistently
- **Envelope-aware memory search** — `mama_search` now defaults to effective envelope scopes and
  rejects caller scopes outside the active envelope before searching
- **Search diagnostics preservation** — Standalone search result types and handler responses now
  keep `diagnostics`, `retrieval_diagnostics`, and `contributing_leaf_diagnostics` instead of
  dropping them at API boundaries

### Fixed

- **Envelope hardening** — Reactive envelope startup, internal tool contexts, scope mismatch
  logging, authenticated status reporting, worker graph/entity visibility, and graph API internal
  error responses now have review-driven regression coverage
- **Scoped recent-list search** — No-query `mama_search` now passes scopes into recent decision
  listing instead of returning global recent decisions
- **Long-lived Claude process buildup** — Persistent CLI processes are now reclaimed after idle
  timeouts while active tool-result loops keep a bounded lease; `mama stop` also avoids unsafe
  broad kills and handles large `ps` output safely

## [0.19.1] - 2026-04-20

### Fixed

- **Claude Code auth detection** — install, init, setup, run, and status flows now prefer `claude auth status` when detecting whether Claude Code is logged in, avoiding false "auth missing" warnings on newer CLI installs that do not persist `~/.claude/.credentials.json`
- **Legacy auth fallback preserved** — older environments that still rely on `~/.claude/.credentials.json` continue to work as a fallback instead of breaking setup or status checks

### Changed

- **Postinstall guidance** — postinstall now distinguishes between "Claude CLI missing" and "Claude CLI installed but logged out", and shows `claude auth login` when re-authentication is the real fix
- **Operator docs alignment** — standalone setup/troubleshooting/commands docs now describe the shipped Claude Code login flow and generated artifact expectations

## [0.10.2] - 2026-02-22

### Added

- **Code-Act sandbox tool visibility**: Viewer reasoning header now shows which tools Codex used (e.g., `mama_search`, `Read`, `Bash`) via `onToolUse` callbacks from HostBridge
- **Shared MAMA tool handlers** (`mama-tool-handlers.ts`): Extracted `handleSave`, `handleSearch`, `handleUpdate`, `handleLoadCheckpoint` — eliminates duplication between `MCPExecutor` and `GatewayToolExecutor`
- **`GatewaySessionStore` interface**: Typed session store replacing `any` in `GatewayToolExecutor`
- **`isSearchResultItem` type guard**: Runtime validation for `listDecisions`/`suggest` results

### Changed

- **Codex streaming optimization**: Simplified system prompt loading, removed `state.json` dependency, conditional `ONBOARDING.md` loading
- **Multi-agent system prompt**: `buildToolsSection()` now uses full `gateway-tools.md` instead of hardcoded 5-tool subset — fixes Codex OS agent not knowing available tools
- **Context injection**: Skip `getRelevantContext()` on CONTINUE turns for lower token overhead
- **Gateway tools cache**: Cache `getGatewayToolsPrompt()` in production, hot-reload in dev
- **`formatContextForPrompt` hoisted**: 3 calls → 1 call per message route

### Fixed

- **mama_save checkpoint crash**: `sessionStore.getRecentMessages()` didn't exist — `any` type hid it. Replaced with `getHistory('current')`
- **checkpoint search**: `mama_search(type='checkpoint')` returned 0 results — now routes to correct checkpoints table
- **Gateway tool result consistency**: All executor results now include `{ success: true }` for HostBridge compatibility
- **loadCheckpoint HostBridge compatibility**: Added `success` field to raw DB checkpoint results
- **CONTINUE path skill injection**: Always run prompt enhance regardless of session type
- **PR #41 code review fixes** (4 rounds):
  - `esc()` quote escaping for attribute injection safety
  - Stale pin/selection indices after log trimming
  - `postMessage` targetOrigin scoped (was wildcard `'*'`)
  - `in` operator guard against non-object primitives
  - `savePins()` localStorage sync on clear
  - `diffTailLines` optimization

## [0.9.1] - 2026-02-16

### Added

- **Agent git identity configuration**: Each multi-agent bot can now have its own git identity for commits
  - New `git_identity` field in agent config: `{ name: string, email: string }`
  - PR review workspaces automatically configure git user based on agent identity
  - Prevents accidental GitHub account impersonation by using local-only email domains

### Fixed

- **Agent process pool exhaustion**: Fixed pool getting stuck at "2/2 busy" after timeouts
  - Root cause: Timeout aborts `Promise.race()` but underlying `wrapper.prompt()` continues running
  - Process marked `busy=false` in pool but `isReady()=false` in runtime → "zombie" state
  - `releaseProcess()` now detects and kills zombie processes immediately
  - `getAvailableProcess()` cleans up zombies before attempting new process creation

### Performance

- **Viewer chat panel optimization**: Significant performance improvements for chat panel
  - Lazy WebSocket session initialization (defer until panel open)
  - DocumentFragment batch DOM insertion for chat history
  - DOM message limit (100 messages max) to prevent slowdown
  - requestAnimationFrame batching for scroll/resize operations
  - content-visibility CSS for inactive tabs (memory tab exempted for checkpoints)
  - GPU compositing for chat panel animations
  - CDN preconnect hints and resource preload
  - Reduced font weights (8→4) and pinned lucide version
  - Scoped scrollbar CSS to prevent global style overhead

## [0.8.4] - 2026-02-14

### Fixed

- **Configuration safety**: Improve `mama start` diagnostics when `~/.mama/config.yaml` cron fields use
  unquoted expressions like `*/10 * * * *`, which YAML parses as an alias.
  - Added explicit guidance to quote such cron values on startup failure.
- **Runtime resilience**: Keep `mama-core` API compatibility while injecting context by validating and
  normalizing search/save/update interfaces before wiring `ContextInjector`.

## [0.8.2] - 2026-02-13

### Changed

- **Backend-agnostic initialization** (2026-02-13)
  - `mama init` now supports `--backend auto|claude|codex`.
  - Auto mode selects an authenticated backend CLI based on local environment.
  - Added explicit guidance when no backend authentication exists.
- **Cost-aware backend flexibility** (2026-02-13)
  - Documentation and onboarding now describe LLM-agnostic backend operation.
  - This change was prioritized to mitigate premium model cost pressure (including Opus 4.5 pricing
    increases) by allowing users to choose/rotate backend per environment.

## [0.5.0-beta] - 2026-02-09

### Added

**Internationalization** (2026-02-09)

- **Full English Translation** - Converted 538+ Korean strings to English across 35 files
  - CLI commands (init, setup, run, status, stop) — all user-facing messages
  - Gateway handlers (Discord, Slack) — progress indicators, PR review notifications
  - Onboarding wizard (9 phases) — awakening dialogue, personality quiz, security docs
  - Multi-agent system — i18n defaults, delegation messages, system reminders
  - Skills, scheduler, memory logger — all remaining Korean strings
- **English Persona Templates** - Translated 3 builtin personas to English
  - `sisyphus.md` — Tier 1 Orchestrator
  - `developer.md` — Tier 2 Implementation Specialist
  - `reviewer.md` — Tier 3 Code Quality Guardian
- **i18n Default Language** — Changed from `ko` to `en` in i18n-messages and message-router
- **Korean Regex Preserved** — Category routing patterns still support Korean users

**Multi-Agent Discord Fixes** (2026-02-08)

- **DELEGATE:: Syntax Detection** — `extractMentionedAgentIds()` detects delegation patterns for routing
- **Bidirectional Bot Mention Routing** — Bot-to-bot mentions route correctly in both directions
- **Live Progress Indicator** — `Working... (Xs)` shown during long-running Discord requests
- **Infinite Loop Prevention** — Chain length limit + global cooldown prevent runaway loops
- **Opt-in Port Auto-Kill** — Port conflict resolution requires explicit opt-in
- **REVIEW→DEV Routing Fix** — Unblocked mention routing during APPROVE cooldown

**Agent Hooks** (2026-02-09)

- **PostToolUse Handler** — Auto-extracts contracts after Write/Edit operations (fire-and-forget)
- **PreCompact Handler** — Detects unsaved decisions at 80% context capacity
- **StopContinuation Handler** — Auto-resumes incomplete responses (opt-in, max 3 retries)
- **Contract Extractor** — 5 extractors: API, function, type, SQL, GraphQL (661 lines)
- **256 New Tests** — Full coverage for all hook modules

**Other Features** (2026-02-08)

- **!stop Command** — Interrupt running agents from Discord
- **Delegation System Reminders** — Started/completed notifications in Discord and Slack
- **BackgroundTaskManager & SystemReminderService** — Async task delegation infrastructure
- **Content Dedup** — YAML frontmatter filtering and prompt size monitoring
- **PromptEnhancer** — Native keyword detection, AGENTS.md injection (44 tests)

### Changed

- **MessageQueue TTL** — Increased from 3 minutes to 10 minutes (agents need 200s+ for complex tasks)
- **Sisyphus Persona** — SOLO mode restricted to typo-level changes (≤5 lines); everything else delegates
- **isKorean Default** — Message router defaults to `false` (English-first)
- **i18n Default** — Default language switched from `ko` to `en`

### Fixed

- **Cross-Channel Batch Corruption** — Fixed batch processing across different Discord channels
- **Duplicate Session Cache Entries** — Prevented duplicate entries in session cache
- **Env Var Conflicts** — Clean conflicting MAMA environment variables in persistent CLI process
- **Graceful Shutdown** — Improved stop command reliability
- **Magic Number Extraction** — Replaced hardcoded values with named constants

## [0.4.0] - 2026-02-07

### Added

**Builtin Agent Personas & Auto-Provisioning** (2026-02-07)

- **Builtin Persona Templates** - 4 persona files bundled in `templates/personas/`
  - `sisyphus.md` - Tier 1 Orchestrator (plans, delegates, verifies)
  - `developer.md` - Tier 2 Implementation Specialist (implements, tests, reports)
  - `reviewer.md` - Tier 3 Code Quality Guardian (reviews, approves/rejects)
  - `pm.md` - Optional Product Manager agent
- **Auto-Provisioning** - `provisionDefaults()` copies templates to `~/.mama/personas/` on first start
- **Default Multi-Agent Config** - Injects disabled multi_agent config into config.yaml if missing
- **Onboarding Phase 7b** - Agent team introduction during onboarding with activation option
- **OS Agent Multi-Agent Management** - OS agent can configure/activate/customize agent team anytime
- **Port Constants** - Extracted `API_PORT=3847` and `EMBEDDING_PORT=3849` as named constants

**Multi-Agent Swarm** (2026-02-06) - Coordinated AI agents with hierarchical delegation for Discord.

- **3-Tier Agent Hierarchy** - Tier 1 (full tools + delegation), Tier 2 (read-only advisory), Tier 3 (scoped execution)
- **Tool Permission Manager** - Per-agent tool access control with wildcard matching and system prompt enforcement
- **Category Router** - Regex-based message routing with Korean/English patterns and priority ordering
- **Task Continuation** - Auto-resume incomplete responses with completion markers (DONE/완료/✅) and truncation detection
- **Delegation Manager** - `DELEGATE::{agent_id}::{task}` pattern with circular prevention and depth-1 limit
- **UltraWork Mode** - Autonomous multi-step sessions combining delegation + continuation (max 20 steps / 30 min)
- **5-Stage Routing Pipeline** - free_chat → explicit_trigger → category_match → keyword_match → default_agent
- **Agent Config** - New fields: `tier`, `can_delegate`, `auto_continue`, `tool_permissions`
- **Config Sections** - `categories`, `ultrawork`, `task_continuation` in multi_agent config

### Changed

- **MultiAgentOrchestrator** - Integrated CategoryRouter between explicit triggers and keyword matching
- **AgentProcessManager** - System prompt includes tool permission and delegation sections
- **MultiAgentDiscordHandler** - Updated reason types for category_match, delegation, ultrawork

## [0.3.3] - 2026-02-04

### Fixed

- **Gateway Tools Missing on Resume** - Fixed critical bug where Gateway Tools documentation was not available when resuming CLI sessions
  - System prompt (including Gateway Tools) is now always injected for safety
  - CLI uses cached context when available, falls back to provided prompt if session lost
  - Ensures tools work even after daemon restart or session timeout
  - Fixes "MAMA 검색 도구에 접근할 수 없어서" error in Viewer

### Changed

- **Session Resumption Safety** - Always inject system prompt even for resumed sessions
  - Prevents tool unavailability when CLI session is lost
  - CLI efficiently uses cached context when valid
  - Minor token overhead for reliability

## [0.3.2] - 2026-02-03

### Added

- **CLI Session Resumption** - 90%+ token savings via `--resume` flag
  - First message uses `--session-id` with full system prompt injection
  - Subsequent messages use `--resume` (CLI maintains its own context)
  - SessionPool tracks `isNew` flag for session state
  - Token reduction: ~8,600 → ~3 tokens per message

- **Role-Aware Agent Context** - Platform-specific permissions
  - `RoleManager` class for role-based permission management
  - `AgentContext` type captures platform, role, and capabilities
  - `ContextPromptBuilder` generates role-aware system prompts
  - Source-based role mapping: viewer=os_agent, discord=chat_bot, etc.

- **Discord Channel Names** - Human-readable session display
  - Shows `#channel-name (Server Name)` instead of channel IDs
  - Backfills channel names when Discord bot connects
  - `channel_name` column added to messenger_sessions table

- **Dashboard Enhancements**
  - Discord icon for Discord sessions
  - Display channel names in session list
  - Session management controls
  - Memory module improvements

### Changed

- **MessageRouter** - Integrated session resumption logic
  - Checks `isNewCliSession` from SessionPool
  - Conditionally skips system prompt for resumed sessions
  - Passes `resumeSession` option to AgentLoop

- **ClaudeCLIWrapper** - Added `--resume` flag support
  - New `resumeSession` option in prompt() method
  - Uses `--resume <session-id>` for continuing sessions
  - Skips system prompt injection when resuming

### Performance

- **Token Usage** - 99.9% reduction for subsequent messages
  - Before: ~8,600 tokens/message (system prompt + 50 turn history)
  - After: ~3 tokens/message (CLI maintains context)
  - 30-minute session timeout with automatic reset

## [0.3.0] - 2026-02-03

### Added

- **Self-Contained Context Injection** - MAMA Standalone now includes built-in context injection
  - `ContextInjector` class for session startup and per-message context
  - Automatic checkpoint loading and recent decisions retrieval
  - Replaces dependency on Claude Code plugin hooks
  - Environment variable `MAMA_DAEMON=1` prevents duplicate injection

- **Gateway Tools Mode** - Direct tool execution without MCP dependency
  - 18 built-in tools: MAMA Memory (4), Browser (10), Utility (4)
  - `tool_call` block format for LLM tool invocation
  - `GatewayToolExecutor` for self-contained execution

- **Hybrid Tool Routing** - Configurable Gateway/MCP tool selection
  - Per-tool selection via dashboard settings
  - Category-based organization (Memory, Browser, Utility)
  - Visual tool status in Dashboard tab

- **Gateway Tools Documentation** - Extracted to `gateway-tools.md`
  - Comprehensive parameter documentation
  - Usage examples and format specification

### Changed

- **Tool ID Generation** - Switched from `Date.now()` to `randomUUID()`
  - Prevents ID collisions in high-throughput scenarios
  - Addresses Gemini Code Assist security review

- **Version Bump** - Major version to 0.3.0 for new features

### Fixed

- **Plugin Hook Duplication** - Skip injection when `MAMA_DAEMON=1` is set
- **Test Timeout** - Increased Claude CLI wrapper test timeout to 60s

## [0.1.8] - 2026-02-03

### Changed

- **Viewer Brand Unification** - Complete UI renewal with MAMA brand identity
  - Typography: Fredoka (headings) + Nunito (body)
  - Color palette: Yellow #FFCE00, Lavender #EDDBF7, Black #131313, Blush #FF9999
  - Removed dark mode (light-only design)
  - Added MAMA mascot icon to header

### Fixed

- **Graph Viewer Text Visibility** - Changed node label color from white to black (#131313)
- **SVG Icon Serving** - Added route for `/viewer/icons/*.svg` files
- **Theme Init Error** - Removed dark mode toggle references causing null errors
- **Agent Model Options** - Updated to current Claude models (Sonnet 4, Opus 4.5, Haiku 3.5)

## [0.1.7] - 2026-02-02

### Fixed

- **Daemon Mode Stability** - Fixed SIGINT propagation issue when running via systemd
  - Added `detached: true` to Claude CLI subprocess spawn
  - Prevents parent process signals from terminating Claude sessions

## [0.1.6] - 2026-02-02

### Added

- **Browser Automation Tools** - 10 Playwright-based tools for web automation
  - `browser_navigate` - Navigate to URL
  - `browser_screenshot` - Take screenshot (viewport or full page)
  - `browser_click` - Click element by selector
  - `browser_type` - Type text into element
  - `browser_get_text` - Extract page text
  - `browser_scroll` - Scroll page (up/down/top/bottom)
  - `browser_wait_for` - Wait for element
  - `browser_evaluate` - Execute JavaScript
  - `browser_pdf` - Generate PDF
  - `browser_close` - Close browser

### Changed

- **Migrated from Puppeteer to Playwright** - Better stability, auto-wait, multi-browser support

## [0.1.5] - 2026-02-02

### Added

- **Discord File Attachment** - Auto-attach files when response contains outbound paths
  - Pattern detection: `파일 위치:`, `File:`, `Path:`, `saved at:`
  - Auto-detect `~/.mama/workspace/media/outbound/` paths
  - Supports all file types (images, PDFs, documents)

- **Image Path Preservation** - Claude remembers image paths across conversation turns
  - Added `localPath` property to ContentBlock type
  - Text blocks with path info now pass through message-router
  - Files saved to `~/.mama/workspace/media/inbound/` instead of `/tmp/`

## [0.1.4] - 2026-02-01

### Changed

- **OpenClaw Compatibility** - Updated all Clawdbot references to OpenClaw throughout codebase
- Renamed internal references from Clawdbot patterns to OpenClaw patterns
- Updated documentation and comments for consistency

### Added

- **Onboarding Auto-Redirect** - Automatic redirect to viewer after completing onboarding wizard
- WebSocket setup wizard enhancements for better UX
- Tool handlers for phases 7, 8, 9 of onboarding

### Fixed

- Onboarding completion detection with proper tool handlers
- Setup WebSocket redirect message handling

## [1.0.0] - 2026-01-28

### Added

#### Core Foundation

- **OAuth Token Manager** - Claude Pro OAuth token reading and automatic refresh
- **Agent Loop Engine** - Claude API calls with MCP tool execution loop
- **CLI** - `mama init/start/stop/status` commands for daemon management

#### Scheduling

- **Cron Scheduler** - node-cron based job scheduling with cron expressions
- **Heartbeat API** - `/api/heartbeat` and `/api/cron` REST endpoints
- **Schedule Persistence** - SQLite-based schedule storage with crash recovery

#### Messenger Integration

- **Discord Gateway** - discord.js v14 bot with DM and channel mention support
- **Slack Gateway** - Socket Mode integration with thread context preservation
- **Message Router** - Unified message routing with session management
- **Context Injector** - Proactive MAMA decision retrieval for context-aware responses

#### Infrastructure

- **Session Store** - Conversation session management with rolling context
- **Message Splitter** - Platform-aware message chunking (2000 chars for Discord, 40000 for Slack)
- **Job Locking** - Distributed job execution safety with SQLite locks

### Dependencies

- Requires Claude Pro subscription
- Node.js 22+
- Claude Code (OAuth token source)

### Technical Details

- TypeScript implementation with full type definitions
- 335 unit and integration tests
- Express.js based API server
- SQLite database for persistence
