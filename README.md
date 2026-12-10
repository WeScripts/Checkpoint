# Checkpoint — Two-Way AI Approval & Gate Inbox

[![CI](https://github.com/WeScripts/Checkpoint/actions/workflows/ci.yml/badge.svg)](https://github.com/WeScripts/Checkpoint/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6.svg)](tsconfig.json)
[![React + Vite](https://img.shields.io/badge/React-19%20%7C%20Vite-646CFF.svg)](vite.config.ts)

A lightweight, mobile-friendly **human-in-the-loop approval and gate inbox** for AI coding agents. When an agent encounters a risky command, destructive change, or ambiguous requirement, it creates a gate (`POST /api/gates`) and waits (`GET /api/gates/:id/wait`) until you click **Approve**, **Reject**, or send a **Quick Reply**.

## Features

- **Blocking Two-Way Gates (`POST /api/gates` + `GET /api/gates/:id/wait`)**: Supports `command`, `confirm`, `choice` (option pills), and `input` (free-text reply) gates with long-poll wakeup.
- **Risk-Sorted Triage Inbox**: Prioritizes `critical` and `high` risk gates with live TTL countdown bars, Command Palette (`Cmd/Ctrl+K`), keyboard shortcuts (`j`/`k`/`a`/`r`), and one-handed mobile action buttons.
- **Fail-Safe TTL Expiration**: Unanswered gates automatically expire (`expired`) so agents never proceed without explicit approval.
- **Optional Relay Integration**: Set `RELAY_URL` (e.g. `http://localhost:3045`) in `.env` to automatically mirror gate lifecycle events (`waiting_user` → `done`/`canceled`) to **[Relay](https://github.com/WeScripts/Relay)**.
- **Audit History & Exports**: Searchable history of past decisions with Markdown (`.md`) and JSON exports.

## Quick Start

```bash
npm install
npm run dev
```

Or use the cross-platform launchers:
- Windows: `start.bat` (or `start.bat dev`)
- macOS / Linux: `./start.sh` (or `./start.sh dev`)

Open **`http://localhost:3046`** in your browser.

## Public Ecosystem Companions

- **[Relay](https://github.com/WeScripts/Relay)** — Real-time AI step journal, SSE stream, and velocity monitor.
- **[Relay-MCP](https://github.com/WeScripts/Relay-MCP)** — Native Model Context Protocol (`stdio`) bridge for Relay.

## Verification

```bash
npm run lint
npm test
npm run build
```
