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
