# Changelog

All notable changes to **Checkpoint** are documented in this file.

## [1.0.0] - 2026-12-10

### Added
- Express + SSE gate server (`server.ts`) with long-poll waiter registry (`GET /api/gates/:id/wait`) and fail-safe TTL expiration.
- Support for `command`, `confirm`, `choice`, and `input` gates with `redactSecrets()` and optional `CHECKPOINT_API_KEY` Bearer auth.
- Optional `RELAY_URL` bridge to mirror gate openings (`waiting_user`) and resolutions (`done`/`canceled`) to **Relay**.
- Risk-sorted Inbox UI, Audit History with Markdown/JSON export, Start-of-Chat Gate Prompt generator, and Command Palette (`Cmd/Ctrl+K`).
