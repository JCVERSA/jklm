# BombParty Live

A real-time multiplayer word game (BombParty-style) — create a room, share the invite link, and play with friends in the browser. Built with React + Vite, Express + WebSocket, TypeScript. Runs on a single small VPS, no database.

## Quick Start

### On a VPS (one line)

```bash
curl -fsSL https://raw.githubusercontent.com/JCVERSA/jklm/arena/ca2819fd-jklm/scripts/install.sh | sh
```

The installer clones/updates the repo, installs dependencies, builds the production bundle, creates `.env` from `.env.example` (never overwrites an existing one), and installs the `bombparty` manager command. It does **not** start the server.

Then:

```bash
bombparty env set APP_URL https://bombparty.example.com   # public URL for invite links
bombparty start
bombparty status
```

Point your reverse proxy or Cloudflare Tunnel at `http://localhost:3000` (or the `PORT` you set). Invite links are generated from `APP_URL`, e.g. `https://bombparty.example.com/?room=ABCD`.

> Prefer to inspect first? Download the installer, review it, then run it:
> ```bash
> curl -fsSL https://raw.githubusercontent.com/JCVERSA/jklm/arena/ca2819fd-jklm/scripts/install.sh -o /tmp/bombparty-install.sh
> less /tmp/bombparty-install.sh
> sh /tmp/bombparty-install.sh
> ```

### Local development

```bash
npm install
npm run dev        # Vite + server on http://localhost:3000
```

## Manager (`bombparty`)

The installer exposes `manage.sh` as the `bombparty` command (`/usr/local/bin/bombparty` as root, `~/.local/bin/bombparty` otherwise).

| Command | What it does |
|---|---|
| `bombparty start` | Start the server in production mode (background) |
| `bombparty stop` | Stop the server |
| `bombparty restart` | Stop then start |
| `bombparty status` | Running state, port, health, `APP_URL` |
| `bombparty logs [-f]` | Last 100 log lines (`-f` to follow) |
| `bombparty update` | `git pull --ff-only`, reinstall, rebuild, restart |
| `bombparty watchdog` | Cron task: restart the server only if it is down |
| `bombparty watchdog install` | Install the cron entry (checks every minute) |
| `bombparty swap` | Create a 512 MB emergency swap file (root, VPS) |
| `bombparty env list` | List `.env` variables (secrets masked) |
| `bombparty env set KEY VALUE` | Set a variable in `.env` |
| `bombparty env get KEY` | Print a variable's value |
| `bombparty env unset KEY` | Remove a variable from `.env` |
| `bombparty doctor` | Check Node, deps, build, `.env`, health |
| `bombparty version` | App version + git commit |
| `bombparty help` | Full help |

Re-running the installer (or `bombparty update`) fast-forward updates the checkout, reinstalls, and rebuilds — your `.env` is preserved.

## Watchdog — auto-restart (like nebula-p)

On a VPS, an OOM kill or crash would otherwise leave the server down until you notice. The watchdog is a cron task that checks every minute and restarts the server **only if it is down**:

```bash
bombparty watchdog install    # adds: * * * * * /path/to/jklm/manage.sh watchdog
```

- Running server → the check exits silently in milliseconds.
- Down server → restarts it and logs to `bombparty-watchdog.log`.
- A lock file prevents two concurrent restart attempts (stale locks expire after 3 min).
- It never restarts mid-`bombparty update` (shared update lock).

Remove it anytime with `crontab -e`.

## Anti-OOM (like nebula-p)

Small VPS containers can be OOM-killed when Node or `npm install` spikes. Two layers of protection:

**Memory caps on every start** — `bombparty start` launches the server with `MALLOC_ARENA_MAX=2` (limits glibc allocator arenas) and a V8 heap cap of ~60% of the container memory limit (bounded 128–1024 MB, 512 MB when unlimited). `bombparty doctor` verifies the caps are active on the running process and reports RSS. `bombparty update` also runs `npm install` with a capped heap so an update can't OOM-kill the running server.

**Emergency swap (VPS, root)** — a one-time, idempotent safety reserve:

```bash
sudo bombparty swap
```

Creates a 512 MB `/swapfile` if no swap is active, enables it, persists it in `/etc/fstab`, and sets `vm.swappiness=10` / `vm.vfs_cache_pressure=50` (swap stays an emergency reserve, not everyday memory). On containers without swap support (some OpenVZ/LXC) it fails honestly — the memory caps remain the main protection there.

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Local port the server listens on (`0.0.0.0`). Point your tunnel/proxy here. |
| `APP_URL` | *(empty)* | Public base URL, e.g. `https://bombparty.example.com`. Invite links are built from it; when empty, the browser origin is used. |
| `HOST_HEADER_GUARD` | `0` | Opt-in hardening: when `1`, requests whose `Host` header doesn't match `APP_URL` are rejected (DNS-rebinding protection). |
| `GEMINI_API_KEY` | *(empty)* | Optional, for Gemini AI features. |

Manage them without editing files:

```bash
bombparty env set APP_URL https://bombparty.example.com
bombparty env set PORT 3000
bombparty env list
```

## Cloudflare Tunnel (recommended)

No open ports needed — Cloudflare Tunnel exposes the app over HTTPS:

```bash
# install cloudflared, then:
cloudflared tunnel create bombparty
cloudflared tunnel route dns bombparty bombparty.example.com
```

`~/.cloudflared/config.yml`:

```yaml
tunnel: <tunnel-id>
credentials-file: /root/.cloudflared/<tunnel-id>.json

ingress:
  - hostname: bombparty.example.com
    service: http://localhost:3000
  - service: http_status:404
```

```bash
cloudflared tunnel run bombparty
```

Set `APP_URL=https://bombparty.example.com` in `.env` so invite links use the public domain.

## Updating

```bash
bombparty update
```

Pulls the latest `arena/ca2819fd-jklm` (the branch the clone tracks), reinstalls dependencies, rebuilds, and restarts the server. Your `.env` is never touched.

## Requirements

- Linux (Debian/Ubuntu) for the installer; Node.js ≥ 20.19 or ≥ 22.12 (the installer can install Node 22 LTS as root).
- ~1 GB RAM is plenty.

## License

MIT
