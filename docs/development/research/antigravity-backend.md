# Experimental Antigravity ACP backend

The shared engine has an ACP transport and runner for the official `agy acp` CLI. The product
prepares a separate principal runtime home, managed agent permissions and an authenticated stdio
MCP action server. Accepted inputs retain correlated ACP prompt-response receipts; interrupted
inputs remain uncertain until reconciled. Tool activity is attached to the existing run traces,
including arguments delivered after the initial tool notification.

This work supports the Answer check through the existing work, memory and source actions. It does
not replace product storage, collection, access scopes or delivery receipts.

## Availability

Production `agent.backend` still accepts only `claude` or `codex`. Antigravity can be constructed
through the experimental runtime API for isolated synthetic checks. It is not an install option,
and this release does not enable it or change the running daemon.

Managed Antigravity agents have no native shell or native delegation grant. The runner rejects
unsupported in-flight token budgets, restricted per-prompt read roots and native child attribution.
These limitations are explicit errors rather than alternate execution paths.

## Evidence and remaining work

The branch includes runner, timeout, input receipt/replay, isolation, business-conformance, action
MCP and tool-trace tests. `scripts/antigravity-acp-smoke.mjs`,
`scripts/antigravity-acp-crash-smoke.mjs` and `scripts/antigravity-owner-smoke.mjs` provide synthetic
real-CLI probes; they require their own isolated installation and authentication. Recorded earlier
owner probes are in `docs/development/checks.md`.

Before production selection is opened, verify protected shell reads/writes and egress, and native
child completion/cancellation using the supported CLI on each intended host. A parent-child trace
or passing mock tests does not establish those guarantees. No CLI parity claim is made here.

## Dependency update

The security update moves tar to 8.0.5 and adapts backup/restore to its asynchronous body API.
Archive paths, manifest hashes, link filtering and independent hard-linked file content remain
checked by the existing backup/restore tests. Transformers.js 4.3.2 resolves sharp 0.35.6 and
librsvg 2.63.4, including Linux binary packages. Production dependency resolutions are audited
across the workspace; a clean audit is evidence about known advisories, not an exploitability proof.
The existing multilingual model and 1024-dimensional embedding format are retained.

## Fresh CLI verification after PR review (2026-12-02)

PR #594 is a draft while backend acceptance remains incomplete. Fresh probes used the official
CLI 1.5.21, an already authenticated disposable test home, newly created synthetic workspaces and
random protected-file markers. They did not use production records or change the daemon.

| Check                                             | Observed result                                                                                                                                                           |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Direct protected-file read                        | Refused by the configured read permission.                                                                                                                                |
| Native sandbox shell reading the same file        | Failed isolation: the tool result contained the protected marker.                                                                                                         |
| Native shell writing inside the allowed workspace | Failed with an operating-system permission error.                                                                                                                         |
| Physical path control                             | The same failures reproduced with canonical paths, without the `/tmp` symlink alias.                                                                                      |
| Static child under a custom primary agent         | `invoke_subagent` refused it as not found or not allowed.                                                                                                                 |
| Runtime-defined child                             | `define_subagent` then `invoke_subagent` created the requested file. The native transcript recorded the child as idle; explicit `manage_subagents` kill reported success. |
| Product owner runtime                             | The real CLI answered a synthetic stored-work question; the model run committed and a work action was present in its DB trace.                                            |
| Default CLI on the test machine                   | Version 1.0.0 timed out during ACP initialize; the successful probes selected 1.5.21 explicitly.                                                                          |

A second child wrote a start marker, after which the host sent ACP `session/cancel` to its parent.
The parent returned `cancelled`; the child transcript stopped after the initial write, its state
was idle, and the second output file was absent. Explicit `kill_all` then reported success and
the next native list showed zero active children. This observed stop/cleanup does not prove
forced-process-exit or daemon-crash cleanup, nor automatic removal of the child session.
An active or ALIVE session alone does not mean it is still executing: the successful completed
child was idle. The fresh shell result is a confirmed blocker, rather than merely missing testing.

Shell reproduction: configure a temporary managed agent with `run_command`, workspace-only write
permission, a read deny on a synthetic sibling directory, sandbox execution and no unsandboxed
retry. First read the marker with the file tool; then in a separate session run `cat` on that
marker and attempt `printf` to a file inside the workspace. Compare actual tool outputs and host
files. Do not substitute real credentials or member files as test markers.
