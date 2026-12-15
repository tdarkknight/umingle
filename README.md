# UMingle

Gamified random video chat: meet people, complete challenges together, earn coins and XP, unlock cosmetics.

> **Status: private beta, Phase 1 of 6.** Accounts, profiles, the dashboard and the landing page work.
> Video matching, challenges, rewards, the shop and moderation tools are **not built yet** (see the roadmap).
> Not ready for public launch: live moderation and real age verification are required first.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the architecture, schema, external services and milestones.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · PostgreSQL · Prisma 7 · Zod · Vitest.
Coming next: Socket.IO realtime server + WebRTC.

## Getting started

Requirements: Node 20.19+ and PostgreSQL 16 (or Docker).

```bash
npm install                 # also generates the Prisma client
cp .env.example .env        # then edit if needed
docker compose up -d        # local Postgres (creates umingle + umingle_test)
npm run db:migrate          # apply migrations
npm run db:seed             # challenges, cosmetics, achievements + dev invite codes
npm run dev                 # http://localhost:3000
```

Sign up at `/register` with the dev invite code `UM-BETA-TEST` (seeded only outside production).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | dev server |
| `npm run build` / `npm start` | production build / serve |
| `npm test` | unit + database integration tests (uses `umingle_test`) |
| `npm run typecheck` / `npm run lint` | static checks |
| `npm run db:migrate` | create/apply migrations in development |
| `npm run db:deploy` | apply migrations in production |
| `npm run db:seed` | idempotent seed |
| `npm run invite:create -- 10 1` | print 10 single-use beta invite codes |

## Environment variables

See [.env.example](.env.example).

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string |
| `APP_URL` | yes | Public URL, used for OAuth redirects and email links |
| `INVITE_ONLY` | yes | `true` keeps sign-up behind invite codes |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | no | Enables Google sign-in. Redirect URI: `${APP_URL}/api/auth/google/callback` |
| `TEST_DATABASE_URL` | no | Defaults to the local `umingle_test` database |

## What's real and what isn't yet

| Feature | State |
|---|---|
| Email sign-up, login, logout, sign out everywhere | ✅ working, DB-backed sessions |
| Invite-only beta | ✅ working, atomic code redemption |
| 18+ gate | ✅ working, **self-declared date of birth only**. Needs a real age-assurance provider before public launch |
| Google sign-in | ✅ implemented, needs your Google OAuth credentials to test |
| Password reset | ✅ flow works; **no email provider yet**: in development the link is printed in the server console, in production the email is dropped |
| Profiles + privacy (public/private) | ✅ working |
| Dashboard | ✅ real data; matching button disabled until Phase 2 |
| Rate limiting | ✅ in-memory, single instance only. Move to Redis before running several instances |
| Video chat, challenges, coins, missions, leaderboards, shop, reports/blocks UI | ⏳ Phases 2–6 (tables already exist) |

## Testing

`npm test` runs pure logic tests (levels, age rules, validation, rate limit) and integration tests against a real Postgres database (registration, invite races, duplicate accounts, login, password reset, Google linking, onboarding, profile updates). The test database is migrated automatically and wiped between tests.
