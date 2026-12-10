# Checkpoint — Two-Way AI Approval & Gate Inbox

A lightweight, mobile-friendly **human-in-the-loop approval and gate inbox** for AI coding agents. When an agent encounters a risky command, destructive change, or ambiguous requirement, it creates a gate (`POST /api/gates`) and waits (`GET /api/gates/:id/wait`) until you click **Approve**, **Reject**, or send a **Quick Reply**.

## Features

- **Blocking Two-Way Gates (`POST /api/gates` + `GET /api/gates/:id/wait`)**: Supports `command`, `confirm`, `choice` (option pills), and `input` (free-text reply) gates with long-poll wakeup.
- **Risk-Sorted Triage Inbox**: Prioritizes `critical` and `high` risk gates with live TTL countdown bars, desktop keyboard shortcuts (`j`/`k`/`a`/`r`), and one-handed mobile action buttons.
- **Fail-Safe TTL Expiration**: Unanswered gates automatically expire (`expired`) so agents never proceed without explicit approval.
- **Optional Relay Integration**: Set `RELAY_URL` (e.g. `http://localhost:3045`) in `.env` to automatically mirror gate lifecycle events (`waiting_user` → `done`/`canceled`) to your **Relay** step journal.
- **Audit History & Exports**: Searchable history of past decisions with Markdown (`.md`) and JSON exports.

## Quick Start

```bash
npm install
npm run dev
```

Open **`http://localhost:3046`** in your browser.

## Verification

```bash
npm run lint
npm test
npm run build
```
