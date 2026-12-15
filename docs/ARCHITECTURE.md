# UMingle architecture

Status: Phases 1–4 (Foundation, Video chat, Challenges, Gamification) implemented. Later phases are planned below and are **not built yet**.

## 1. System overview

```
 Browser (Next.js React app)
   │  HTTPS: pages, Server Actions, route handlers
   │  WebSocket (Phase 2): matchmaking + WebRTC signaling
   ▼
 ┌─────────────────────────┐        ┌──────────────────────────┐
 │ Web app (Next.js 16)    │        │ Realtime server (realtime/)│
 │ - UI (App Router, RSC)  │        │ Node + Socket.IO          │
 │ - Server Actions        │        │ - matchmaking queue       │
 │ - src/server/* services │        │ - signaling relay (SDP/ICE)│
 │   (auth, economy, ...)  │        │ - match lifecycle events  │
 └───────────┬─────────────┘        └────────────┬─────────────┘
             │ Prisma                            │ Prisma (same schema)
             ▼                                   ▼
        ┌──────────────────────────────────────────────┐
        │ PostgreSQL (source of truth)                  │
        └──────────────────────────────────────────────┘
 Video: peer-to-peer WebRTC between browsers, with STUN/TURN for NAT traversal.
```

### Responsibilities

| Layer | Lives in | Does | Never does |
|---|---|---|---|
| UI | `src/app`, `src/components` | Render, collect input, call actions | Compute rewards, trust its own balance |
| Pure logic | `src/lib` | Level math, age rules, validation schemas | Touch the DB or secrets |
| Server services | `src/server` | Auth, sessions, invites, (later) rewards, purchases, moderation | Run in the browser (`server-only` guard) |
| Realtime | `realtime/` | Queue, pairing, signaling, match lifecycle, in-chat report/block | Award coins directly; it calls the same services |
| Database | `prisma/` | Constraints, ledger, migrations | n/a |

### Key decisions

1. **DB-backed sessions instead of Auth.js JWTs.** Bans and logouts take effect immediately. The realtime server may run on another domain, so the browser asks the web app (`POST /api/realtime/token`) for a 2-minute HMAC-signed token and presents it when the socket connects; the realtime server verifies it and re-reads the user from the database (banned, suspended, under-age users are refused). Google sign-in uses `arctic` (OAuth 2 + PKCE). This is a documented deviation from "Auth.js or Supabase Auth".
2. **Peer-to-peer WebRTC first, LiveKit later.** For 1:1 calls P2P is cheapest and lowest latency. We need a TURN server (managed: Cloudflare Calls TURN, Twilio, Metered; or self-hosted coturn) because roughly 10–20% of users sit behind NATs that block direct connections. If we later need server-side moderation of video frames or recording for reports, we switch to an SFU (LiveKit Cloud) behind the same signaling interface.
3. **Coin ledger.** `coin_transactions` is append-only with a unique `idempotency_key`. `users.coin_balance` is a cache updated in the same DB transaction, with a `CHECK (coin_balance >= 0)` so double spending fails at the database even if app code has a bug.
4. **XP ledger.** `xp_events` makes daily and weekly leaderboards a simple `SUM ... WHERE created_at >= ...` query.
5. **Invite-only beta + 18+ gate.** Sign-up needs an invite code while `INVITE_ONLY=true`. Under-18 sign-ups are rejected before anything is stored. The age check is self-declared; real age assurance (e.g. Yoti, Persona) is a launch blocker for a public release.
6. **Next.js 16 with Cache Components off.** Almost every page is per-user, so the classic dynamic rendering model is simpler and less error prone for now.

## 2. Folder structure

```
prisma/
  schema.prisma          all tables for every phase
  migrations/            SQL migrations (incl. CHECK constraints, case-insensitive unique indexes)
  seed.ts                challenges, cosmetics, achievements, dev invite codes
scripts/
  create-invite.ts       npm run invite:create -- <count> <maxUses>
src/
  app/
    page.tsx             landing
    (auth)/              login, register, forgot/reset password, onboarding, ineligible + actions.ts
    (app)/               signed-in shell: dashboard, settings
    u/[username]/        public profile
    guidelines/          community guidelines
    api/auth/google/     OAuth start + callback
    api/health/          health check (DB ping)
  components/
    ui/                  design system primitives (button, card, input, badge, progress, alert, ...)
    forms/               field, submit button, Google sign-in
    layout/              app nav, site header/footer
  lib/                   pure, shared logic + zod schemas (unit tested)
  server/
    auth/                sessions, passwords, tokens, Google, current user
    services/            accounts, invites, profiles (integration tested)
    db.ts env.ts rate-limit.ts mail.ts request.ts
  proxy.ts               optimistic redirect for signed-out users
  generated/prisma/      generated client (git-ignored)
realtime/
  server.ts              Socket.IO server: auth, queue, signaling relay, match lifecycle, report/block
  index.ts               process entry (health check on /health)
src/lib/realtime/        shared protocol types, matchmaking queue, token sign/verify
src/components/chat/     useVideoChat hook (media, socket, RTCPeerConnection) + chat UI
tests/                   test DB setup and helpers
docs/                    this file
```

## 3. Database schema plan

All tables exist from the first migration so later phases only add code, not risky schema rewrites.

| Table | Purpose | Notable constraints |
|---|---|---|
| `users` | identity, profile, cached level/xp/coins, counters, status | unique email + username (case-insensitive), `coin_balance >= 0` |
| `sessions` | login sessions (hashed token) | unique `token_hash`, expiry index |
| `oauth_accounts` | Google links | unique (provider, provider_account_id) |
| `password_reset_tokens` | single-use, 1 hour, hashed | unique `token_hash` |
| `invite_codes` | beta invites | `uses <= max_uses`, atomic consume |
| `matches` | one row per pairing | `user_one_id <> user_two_id`, indexes for repeat-match checks |
| `challenges` | challenge catalogue | non-negative rewards |
| `match_challenges` | challenge instance in a match, lifecycle PENDING→ACCEPTED→ACTIVE→COMPLETED (+DECLINED/EXPIRED/CANCELLED/DISPUTED), both users' accept + confirm flags, secret assignee | |
| `coin_transactions` | immutable coin ledger | unique `idempotency_key`, `amount <> 0`, `balance_after >= 0` |
| `xp_events` | XP ledger for leaderboards | unique `idempotency_key` |
| `cosmetic_items` | shop catalogue with rarity | price >= 0 |
| `user_inventory` | owned items + equipped flag | unique (user, item) so an item can't be bought twice |
| `daily_missions`, `user_missions` | daily objectives + per-user progress | unique (date, type), unique (user, mission) |
| `achievements`, `user_achievements` | badges | unique (user, achievement) |
| `reports` | user reports with reason + status | one report per reporter/target/match, no self-reports |
| `blocks` | user blocks (never match again) | unique pair, no self-blocks |
| `moderation_actions` | audit trail of warn/suspend/ban | |

## 4. External services

| Service | Needed for | Phase | Status |
|---|---|---|---|
| PostgreSQL (Neon, Supabase, RDS, or Docker locally) | everything | 1 | required |
| Google OAuth client | "Continue with Google" | 1 | optional, hidden if not configured |
| Email provider (Resend, Postmark, SES) | password reset emails in production | 1 | **not wired yet**; dev prints the link to the server console |
| Host for the web app (Vercel) | deploy | 6 | |
| Host for the realtime server (Fly.io, Railway, Render) | WebSockets need a long-lived process; Vercel functions can't hold them | 2 | |
| TURN server (Cloudflare/Twilio/Metered or coturn) | reliable video behind strict NATs | 2 | |
| Redis (Upstash) | shared rate limits + matchmaking queue across instances | 2 / 6 | in-memory for now (single instance only) |
| Content moderation (e.g. Hive, Sightengine, or human review tooling) | live safety | 6 | **launch blocker** for public access |
| Age assurance provider (e.g. Yoti, Persona) | real 18+ verification | 6 | **launch blocker** for public access |

## 5. Milestones

| Phase | Scope | Done when |
|---|---|---|
| **1. Foundation** ✅ | stack, schema + migrations, seed, auth (email, Google, reset, logout), invite-only beta, 18+ gate, profiles + privacy, design system, landing, dashboard, tests | build, lint, typecheck and tests pass; register → dashboard → settings → logout → login works in a real browser |
| **2. Video chat** ✅ | realtime server, signed token auth on socket, queue, pairing with block + repeat-match + cooldown rules, WebRTC P2P with TURN, camera/mic permission UX, skip, disconnect, reconnect, match lifecycle rows | two browsers can match, see each other, skip and rematch; blocked users never pair |
| **3. Challenges** ✅ | challenge selection per match, shared + secret flows, both-sides accept, timers, completion confirmation from both users plus server checks (min match duration, timer elapsed), idempotent reward, disputes | a completed challenge pays exactly once even with retries |
| **4. Gamification** ✅ | wallet + history page, XP/levels, daily missions (UTC reset), streaks, daily/weekly/all-time leaderboards, daily earning caps | caps and idempotency covered by tests |
| **5. Marketplace** ✅ | shop, purchase (ledger debit in a transaction), inventory, equip, profile cosmetics | can't buy without balance, can't buy twice |
| 6. Safety & launch | report flow (ends match), block, moderator queue + suspend/ban, abuse heuristics (alt farming), Redis limits, load test, mobile polish, deploy | moderation and age assurance in place before opening beyond invites |

## 6. Safety rules built into the plan

- 18+ only. Under-18 sign-ups are rejected and their birth date is not stored.
- Invite-only until moderation and real age assurance exist.
- No custom avatar URLs (prevents explicit images and IP-leaking links); avatars are generated or come from the cosmetic shop.
- Secret challenges are restricted to harmless outcomes (make them laugh, say a word, tell a joke). Nothing asks for personal info, contact details, money, or going off-platform. Every challenge can be declined.
- No physical stunts; movement challenges are seated and optional.
- Coins are never awarded on one user's say-so (Phase 3 requires both confirmations plus server checks).
- No video recording by default.
- Email and date of birth are never shown to other users.

## 7. Video chat flow (Phase 2)

1. Browser asks for camera + mic, then `POST /api/realtime/token` → `{ token, url, iceServers }`.
2. Socket connects with the token; server verifies it and loads the user (refuses banned, suspended, non-eligible).
3. `queue:join` → server loads the user's blocks and partners from the last 10 minutes, then pairs them with the longest-waiting compatible user. A `matches` row is created (CONNECTING).
4. `match:found` to both; the earlier joiner is the initiator and sends the SDP offer. Offers, answers and ICE candidates are relayed only between the two users of that match (size-checked).
5. When both report `match:connected`, the row becomes ACTIVE and both users' `total_matches` go up. If that doesn't happen within 30 s the match ends with TIMEOUT.
6. Next/Stop/Report/Block end the match (ENDED, or ABORTED if video never connected). The reported user only sees a normal "partner left".
7. If someone's connection drops, their partner sees "reconnecting" for 10 s; if they come back, the returning user sends a fresh offer. Otherwise the match ends with DISCONNECT.
8. Opening a second tab replaces the first connection (one socket per user).

## 8. Challenges and rewards (Phase 3)

- `realtime/challenges.ts` runs one challenge at a time per live match (first ~4 s after video connects, then ~8 s after each result, max 5 per match), alternating shared and secret.
- The rules live in the pure state machine `src/lib/challenges/state.ts`:
  - SHARED: both accept within 25 s, then both report. Both "did it" = COMPLETED, both "didn't" = CANCELLED, disagreement = DISPUTED (no reward).
  - SECRET: only the assignee sees and accepts it. When they claim success the partner is told what the mission was and must confirm. "No" = DISPUTED.
  - Nobody can report before half the timer (secret: 10 s); unresolved challenges EXPIRE 45 s after the timer.
  - Ending the match CANCELS a running challenge.
- Settling is a single DB transaction: a conditional `UPDATE ... WHERE status IN (PENDING, ACTIVE)` so only one path can settle, then `payChallengeReward` for each winner.
- `src/server/economy/ledger.ts` is the only code that changes coins/XP: locks the user row (`FOR UPDATE`), checks the idempotency key, writes `coin_transactions` + `xp_events`, updates the cached balance/XP/level.
- Anti-farming: daily challenge coin cap (600), per-pair daily cap (3 rewarded challenges), plus the matchmaking repeat cooldown.

## 9. Gamification (Phase 4)

- Time policy: every daily thing (missions, caps, streaks, daily leaderboard) resets at 00:00 UTC; weekly boards start Monday 00:00 UTC. The UI shows the reset in the user's local time.
- `src/server/progression/missions.ts`:
  - Daily missions: 3 of 5 templates per day by deterministic rotation, created lazily (`createMany ... skipDuplicates`).
  - Progress is derived from source tables (connected matches, completed challenges, challenge coins) so it can be recomputed any time; payout is guarded by a conditional `is_completed` update plus the ledger idempotency key.
  - Match participation: 5 XP per connected match (max 20 per day) and a daily streak (+10 XP per streak day, max 70).
  - Achievements: first match, first challenge, 10 challenges, 7-day streak, 5 secret missions.
- The realtime server refreshes missions/achievements after a match connects and after a completed challenge, and pushes `progress:update` to the player. Pages refresh them on load too.
- Leaderboards (`src/server/services/gamification.ts`) only rank earned progress (XP, challenges) and hide private, banned and ineligible accounts.
- Realtime shutdown waits for in-flight DB work (`track()`), so no transaction is cut off.
