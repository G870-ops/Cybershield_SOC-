# CyberShield SOC

Real-time educational cybersecurity defense simulator built with an **Angular 22 Zoneless Signals PWA** frontend and an authoritative **Express 5 + Socket.IO + Mongoose 9 + Gemini AI** backend.

## Features

- **Three Game Modes**:
  - **Solo Ops**: Timed incident triage across 4 infrastructure nodes (`AUTH-GW`, `CORE-DB`, `EDGE-FW`, `MAIL-MX`).
  - **Zen Practice**: Untimed, breach-safe guided drills with hints and manual wave pacing.
  - **Squad Co-Op**: Real-time multiplayer lobbies (2–4 analysts) with invite codes, readiness checks, live squad chat, and a 1.25x XP co-op bonus.
- **Targeted Vector Drills & Analytics**: Focus sessions on a specific vector (`Phishing`, `SQLi`, `XSS`, `DDoS`, `BruteForce`) or run mixed shifts, with per-vector containment tracking and keyboard triage shortcuts (`1`–`4`, `H`, `Enter`).
- **Gemini AI + Curated Fallback**: Uses `@google/genai` (`gemini-3.5-flash-lite`) when `GEMINI_API_KEY` is configured and falls back seamlessly to a curated SIEM telemetry catalog if offline or unconfigured.
- **Incident Reports & Rankings**: Export post-match reports as Markdown (`.md`) or JSON, search and sort the global leaderboard, and browse paginated personal shift archives.
- **Audio & Offline PWA**: Synthesized Web Audio alert chimes with mute toggle, Service Worker caching (`ngsw-config.json`), installable manifest, and offline-accessible Defense Field Manual (`/cheatsheets`).
- **Dual Persistence**: Uses MongoDB via Mongoose 9 when `MONGODB_URI` is set, with automatic local JSON dev persistence (`server/.data/dev-store.json`) in non-production environments if no database URI is configured.

## Quick Start

1. Copy `server/.env.example` to `server/.env` and configure `MONGODB_URI`, `JWT_SECRET`, and optionally `GEMINI_API_KEY`.
2. Start both the API/Socket server (`:5000`) and Angular HUD (`:4200`) from the workspace root:

```bash
npm run dev
```

3. *(Optional)* If you created local dev accounts before connecting MongoDB, migrate `server/.data/dev-store.json` into MongoDB safely:

```bash
npm --prefix server run migrate:dev-store
```

4. Run verification tests & production build:

```bash
npm --prefix server test
npm --prefix client test -- --watch=false
npm run build:client
```

## Containerized Deployment

```bash
docker compose -f deploy/docker-compose.yml up --build
```
