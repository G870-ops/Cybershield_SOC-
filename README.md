# CyberShield SOC

**CyberShield SOC** is a production-grade cybersecurity incident response and Security Operations Center (SOC) platform built with **Angular 22 (Zoneless Signals PWA)** and **Express 5 + MongoDB + Socket.IO + Gemini AI**.

It combines a real-time **SOC Operations Console** (live alert ingestion, MITRE ATT&CK mapping, analyst assignment, IP blocking, 7-day attack telemetry, audit logging, and executive PDF reports) with an interactive **Incident Triage Training Arena** (Solo Ops, Zen Practice, and Squad Co-Op).

---

## Key Features

### 1. SOC Operations Console (`/soc-console`)
- **Live Alert Feed**: Automatically ingests and persists realistic SIEM alerts into MongoDB (`SocAlert`) with Pause/Resume and manual ingestion controls.
- **Severity & Status Filtering + Search**: Filter alerts by `Critical`, `High`, `Medium`, `Low`, or status (`Open`, `Investigating`, `Resolved`), and search across source IPs, target users, assets, and MITRE ATT&CK IDs.
- **MITRE ATT&CK Mapping**: Every alert is tagged with technique IDs and tactics (e.g., `T1190`, `T1566.002`, `T1110.003`, `T1498.001`, `T1059.007`).
- **Incident Workflow & Firewall Control**: Update incident status, assign analysts, and block/unblock attacker IPs (`BlockedIp`) in one click.
- **7-Day Attack Volume Chart & Audit Log**: Visualizes persisted daily attack volume vs. Critical/High escalations alongside an immutable `AuditLog` trail.
- **Executive PDF Security Report**: Generates a formatted printable/PDF incident summary report for security leadership.

### 2. Incident Triage Training Arena (`/lobby`, `/arena`, `/debrief/:id`)
- **Three Training Modes**:
  - **Solo Ops**: Timed SLA triage across 4 infrastructure nodes (`AUTH-GW`, `CORE-DB`, `EDGE-FW`, `MAIL-MX`).
  - **Zen Practice**: Untimed, breach-safe guided drills with hints and manual wave progression.
  - **Squad Co-Op**: Real-time multiplayer rooms (2–4 analysts) with Socket.IO live chat and a `1.25x` XP bonus.
- **Gemini AI + Curated Telemetry**: Generates dynamic SIEM logs via `@google/genai` (`gemini-3.5-flash-lite`) with automatic curated fallback.
- **Serverless REST + WebSocket Support**: Solo Ops and Zen Practice persist active sessions in MongoDB (`ActiveGameSession`) so they run seamlessly on serverless platforms as well as persistent Node/Socket.IO hosts.
- **Post-Match Debrief & Leaderboard**: Export incident reports (`.md` / `.json`), track per-vector accuracy, earn commendation badges, and view global rankings (`/leaderboard`).

### 3. Security, Auth & Mobile-First 3D UI
- **Gmail OTP Verification**: 6-digit HMAC-hashed OTP verification for registration, sign-in, and password reset (supports Gmail SMTP and HTTPS delivery via Brevo/Resend).
- **1-Click Demo Login**: Instant preview access (`POST /api/auth/demo-login`) for exploring the SOC Console and Training Arena.
- **Hardened API**: Helmet security headers, strict CORS origin validation, JWT authentication, and rate limiting.
- **3D Glassmorphism & Responsive PWA**: Interactive `appTilt3d` cards on desktop, touch-optimized mobile layouts, offline Defense Field Manual (`/cheatsheets`), and installable PWA manifest.

---

## Project Structure

```text
CyberShield SOC/
├── client/                  # Angular 22 Zoneless Signals PWA
│   ├── public/              # PWA icons, manifest, offline cheatsheets, assets
│   └── src/app/
│       ├── core/            # Guards, HTTP interceptors, models, services
│       ├── features/        # Landing, SOC Console, Lobby, Arena, Debrief, Leaderboard, Field Manual, About
│       └── shared/          # Touch-safe 3D tilt directive
├── server/                  # Express 5 + MongoDB + Socket.IO + Gemini AI API
│   ├── api/                 # Vercel serverless entrypoint (index.js)
│   ├── src/
│   │   ├── config/          # Environment, MongoDB connection, CORS
│   │   ├── middleware/      # JWT auth, rate limiters, error handler
│   │   ├── models/          # User, OtpChallenge, ActiveGameSession, MatchHistory, SocAlert, BlockedIp, AuditLog
│   │   ├── routes/          # auth, soc, matches, leaderboard, cheatsheets, health
│   │   ├── services/        # Game engine, SOC service, Gemini AI, OTP & mailer, persistence
│   │   └── sockets/         # Socket.IO multiplayer room handler
│   └── tests/               # Node test suite
├── deploy/                  # Dockerfiles, Nginx config, docker-compose.yml
├── vercel.json              # Root Vercel frontend config
└── package.json             # Workspace scripts
```

---

## Local Development

1. **Install dependencies**:
   ```bash
   npm run install:all
   ```
2. **Configure environment**:
   Copy `server/.env.example` to `server/.env` and set `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, and email OTP settings (`BREVO_API_KEY` / `RESEND_API_KEY` or `GMAIL_USER` + `GMAIL_APP_PASSWORD`).
3. **Run frontend & backend**:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:4200`
   - Backend API: `http://localhost:5000`

---

## Testing & Production Build

```bash
npm --prefix server test
npm --prefix client test -- --watch=false
npm --prefix client run build
```

---

## Deployment

- **Frontend (`client/`)**: Deployed on Vercel using [vercel.json](vercel.json) (`client/dist/cybershield-soc/browser`).
- **Backend (`server/`)**: Deployed on Vercel Serverless (`server/vercel.json` + `server/api/index.js`) for REST/OTP/SOC Console endpoints, or via Docker ([deploy/docker-compose.yml](deploy/docker-compose.yml)) / Render for full Socket.IO multiplayer support.

---

## Developer

**Goutam Gupta** — Full-Stack MERN & Angular Architect  
- Portfolio: https://portfolio-goutam-gupta.vercel.app/  
- GitHub: https://github.com/G870-ops  
- LinkedIn: https://www.linkedin.com/in/goutam-gupta-0b8422279  
- Email: goutamgupta893@gmail.com
