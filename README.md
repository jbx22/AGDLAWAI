# agdlawai | Arabic Mike

**AI-powered legal document analysis, contract review, and business intelligence platform for Saudi professionals.**

The unified Next.js application provides legal tools, server APIs and administrative services.

> Built on [Mike](https://github.com/willchen96/mike) by Will Chen · AGPL-3.0

---

## Coolify production

Deploy the repository as a Docker Compose application using /docker-compose.yml.
The database service runs on an internal Docker network with persistent data.
Route only the agd service on port 3000. Its process applies the tracked SQL
migrations at startup and supports private Cloudflare R2 document storage; the existing persistent volume is retained until its objects have been migrated and verified.
Keep the generated authentication, download and database credentials with the
production backup. Check /api/health for an HTTP 200 with database set to postgres.

The verified trial and contract email reminders are opt-in deployment settings.
Configure the AGD sender and test delivery before enabling AGD_VERIFIED_TRIAL_ENABLED
or AGD_EMAIL_REMINDERS_ENABLED. Moyasar checkout requires an AGD merchant key.
Renewals use invoice checkout.

To enable Google sign-up and sign-in, register a Google OAuth web application with
`https://agdlawai.com/api/auth/callback/google` as an authorized redirect URI.
Set `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` on the AGD service and redeploy.
Both entry points request basic identity scopes. Google Drive has its own configuration.

## Architecture

| Layer | Stack |
|---|---|
| **Framework** | Next.js 16 (App Router, Turbopack) |
| **Database** | Private PostgreSQL + Drizzle ORM |
| **Auth** | Auth.js v5 with password and Google sign-in |
| **Storage** | Cloudflare R2 (S3-compatible) |
| **i18n** | next-intl (Arabic/English bilingual) |
| **UI** | TailwindCSS, shadcn/ui, Framer Motion, Radix UI |
| **Deployment** | Coolify Docker Compose |

## Contents

```
agdlawai/
├── frontend/         # Next.js app — unified frontend + API routes
│   └── src/
├── docs/             # Project documentation & workflow guides
├── scripts/          # Build/generation utilities
├── AGENTS.md         # Agent workspace instructions
├── BOOTSTRAP.md      # First-run bootstrap (delete after setup)
├── HEARTBEAT.md      # Periodic automation tasks
├── IDENTITY.md       # Agent name, nature, vibe, emoji
├── SOUL.md           # Core personality & boundaries
├── TOOLS.md          # Local tool configuration
├── USER.md           # Human profile & preferences
├── .openclaw/        # OpenClaw workspace state
├── .env.example      # Environment variable template
└── README.md         # You are here
```

## Quick Start

```bash
cd frontend
npm install
cp .env.example .env.local
# Edit .env.local with your PostgreSQL DATABASE_URL, AUTH_SECRET, R2 credentials
npm run dev
```

## Database Setup

Use a private PostgreSQL database. Production is provisioned by Docker Compose and applies tracked SQL migrations during startup. For local development, set `DATABASE_URL` to a separate development database and run `npm run db:setup` in `frontend`.

Do not point development commands at production. Back up and verify recovery before changing production database or document storage settings.

## Environment Variables

See `frontend/.env.example` for the full list:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Private PostgreSQL connection string |
| `AUTH_SECRET` | Auth.js secret (`openssl rand -base64 32`) |
| `AUTH_URL` | App URL (e.g. `http://localhost:3000`) |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Google sign-in web client ID and secret |
| `R2_*` | Cloudflare R2 credentials & bucket |
| `OPENAI_API_KEY` / `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` | AI provider keys |

## License

AGPL-3.0

---

*Formerly at `jbl-biz-law/agent` and `JBL/`. Everything is now consolidated here.*
