# Security Policy

## Reporting a Vulnerability

If you discover a security issue in **Checkpoint**, please report it responsibly via GitHub Security Advisories or by opening a minimal issue without posting sensitive credentials.

## Best Practices

- Set `CHECKPOINT_API_KEY` in `.env` whenever exposing Checkpoint beyond `localhost` (e.g., LAN or Tailscale).
- Checkpoint automatically redacts common secrets (`Bearer` tokens, `sk-` keys, credential URLs) before persisting gates to disk.
