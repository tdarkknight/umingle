# UMingle

Gamified random video chat: meet people, complete challenges together, earn coins and XP, unlock cosmetics.

> **Status: private beta, Phase 5 of 6.** Accounts, profiles, random 1:1 video chat, in-chat challenges, coins/XP, daily missions, streaks, badges, wallet, leaderboards and the cosmetic shop work.
> Moderator tools are **not built yet** (see the roadmap).
> Not ready for public launch: live moderation and real age verification are required first.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the architecture, schema, external services and milestones.
To put it online, see [docs/DEPLOY.md](docs/DEPLOY.md) (one-click Render Blueprint, free plan).

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · PostgreSQL · Prisma 7 · Zod · Vitest.
Realtime: Socket.IO server (`realtime/`) for matchmaking and signaling; video is peer-to-peer WebRTC.

## Getting started

Requirements: Node 20.19+ and PostgreSQL 16 (or Docker).

```bash
npm install                 # also generates the Prisma client
cp .env.example .env        # then edit if needed
docker compose up -d        # local Postgres (creates umingle + umingle_test)
npm run db:migrate          # apply migrations
npm run db:seed             # challenges, cosmetics, achievements + dev invite codes
npm run dev:all             # web on :3000 + realtime server on :4000
```

`npm run dev` and `npm run realtime` start them separately. Set `REALTIME_SECRET` in `.env` first (any 32+ character string locally). To try video chat alone, open two different browsers (or a normal + private window), sign up two accounts and press Start Matching in both.

Sign up at `/register` with the dev invite code `UM-BETA-TEST` (seeded only outside production).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | web dev server |
| `npm run realtime` | realtime server with reload (`realtime:start` for production) |
| `npm run dev:all` | both together |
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
| `REALTIME_SECRET` | for chat | Shared by web + realtime server, 32+ chars |
| `NEXT_PUBLIC_REALTIME_URL` | for chat | Where browsers reach the realtime server |
| `REALTIME_PORT` | no | Realtime server port (default 4000) |
| `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL` | production | TURN relay so video works behind strict NATs |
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
| Dashboard | ✅ real data |
| Random video chat | ✅ matchmaking queue, P2P WebRTC, Next/Stop, mic/camera toggles, reconnect grace period, connect timeout, one tab per user |
| Matching rules | ✅ no blocked pairs, 10-minute repeat-match cooldown, suspended/ineligible users refused, join rate limit |
| Report + block during a chat | ✅ ends the chat, saves the report, auto-blocks. **Moderator review screen comes in Phase 6** |
| Challenges | ✅ shared + secret challenges offered during live matches; accept/skip, timers, results verified by both people (secret missions are confirmed by the partner), rewards paid once through the ledger |
| Coin/XP rewards | ✅ immutable ledger, idempotent, per-user row locks; caps: 600 challenge coins/day and 3 rewarded challenges per pair per day |
| Daily missions | ✅ 3 per day (same for everyone, reset 00:00 UTC), progress derived from real matches/challenges, each pays once |
| XP, levels, streaks, badges | ✅ match XP (capped 20/day), daily streak bonus, 5 starter achievements |
| Wallet + leaderboards | ✅ transaction history; daily/weekly/all-time boards by XP or challenges, private profiles hidden |
| TURN relay | ⚠️ needs a TURN provider in production; without it a share of users can't connect |
| Matchmaking scale | ⚠️ single realtime instance (in-memory queue). Redis needed to run more than one |
| Rate limiting | ✅ in-memory, single instance only. Move to Redis before running several instances |
| Cosmetic shop + inventory | ✅ 13 seeded cosmetics (frames, avatars, name effects, chat backgrounds, profile theme, confetti effect). Purchases debit the ledger in one transaction with the user row locked; can't overdraw, can't buy twice. Equip one per slot (badges stack). Cosmetics show in the nav, on profiles and to your match partner. Cosmetic only, no gameplay advantage. Visuals are CSS/emoji placeholders, not commissioned art |
| Moderator tools | ⏳ Phase 6 (tables already exist) |

## Testing

`npm test` runs pure logic tests (levels, age rules, validation, rate limit, matchmaking rules, realtime tokens) and integration tests against a real Postgres database: registration, invite races, duplicate accounts, login, password reset, Google linking, onboarding, profile updates, and the realtime server driven by real Socket.IO clients (auth refusals, pairing, signaling isolation, Next, report/block, blocked pairs, reconnect grace, second tab, rate limit, full shared and secret challenge runs, rewards paid exactly once), plus the challenge state machine, the coin ledger (idempotency under concurrency, caps) and the shop (insufficient funds, concurrent double purchase, no overdraw under parallel purchases, one equipped item per slot). The test database is migrated automatically and wiped between tests.
