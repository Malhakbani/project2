# Al Majlis (المجلس)

Arabic-first, Reddit-style discussion platform for Saudi Arabia. Pseudonymous
accounts, topics and subtopics, per-topic moderation, and an internal admin
platform from day one.

This repository holds the v1 build described in
[`docs/PROJECT_SPEC.md`](docs/PROJECT_SPEC.md).

```
apps/
  api/     NestJS + TypeScript backend (PostgreSQL, Redis, Meilisearch)
  admin/   Next.js internal admin platform (RBAC, Arabic-first, RTL)
  ios/     SwiftUI iOS client (Arabic default, English alongside)
docs/      spec, architecture notes, compliance checklist
scripts/   repo tooling
```

## Quick start

```sh
# Infrastructure (PostgreSQL, Redis, Meilisearch)
docker compose up -d postgres redis meilisearch

# API — http://localhost:3000/api/v1  (docs at /api/v1/docs)
cd apps/api
cp .env.example .env
npm install
npm run migration:run
npm run seed                # taxonomy, trust badges, first super admin
SEED_DEMO=true npm run seed # optional: demo accounts and discussion
npm run start:dev

# Admin platform — http://localhost:3001
cd ../admin
npm install
API_URL=http://localhost:3000/api/v1 npm run dev

# iOS app
cd ../ios
xcodegen generate && open AlMajlis.xcodeproj
```

Sign in to the admin platform with the seeded address
(`SEED_ADMIN_EMAIL`, default `admin@almajlis.sa`). In development the OTP is
printed to the API log instead of being emailed.

## What's built

**Identity** — email + OTP for both sign-up and sign-in, auto-generated handles
(`quiet_falcon_204`), first username change free and the rest via StoreKit,
with a 30-day cooldown either way and an impersonation/slur blocklist. Email is
private: it appears only on `/me` and the admin surface.

**Discussion** — main topics with one level of subtopics, text/link/image posts,
threaded comments, votes with time-decayed ranking, topic and user follows, a
home feed over both, an explorer with suggestions and trending, and Arabic
search (Meilisearch with a SQL fallback).

**Trust & safety** — reports routed to the moderating team of the topic they
came from, scoped moderator permissions, the warn → suspend → ban ladder with
its history surfaced at the point of decision, and appeals that a different
moderator must decide, escalating to platform admins.

**Admin platform** — role-based access (super, content, user, support,
analyst), metrics, user and content management, topic curation, the report and
appeal queues, badges, and staff role administration.

**Notifications** — APNs for replies, mentions, trending activity and moderator
actions; email reserved for OTP and security alerts.

## Tests

```sh
cd apps/api && npm test            # 50 end-to-end tests against in-memory SQLite
cd apps/admin && npm run build     # type-checks and builds the admin platform
python3 scripts/check-ios-strings.py   # ar/en string parity for the iOS app
```

## Not in v1

Android (planned within year one — the backend is platform-agnostic), video
posts, direct messages, monetisation beyond username changes, and expansion
beyond Saudi Arabia. See §2 and §9 of the spec.

## Compliance

Data residency, publishing registration and IAP constraints are tracked in
[`docs/COMPLIANCE.md`](docs/COMPLIANCE.md). Not legal advice — confirm with
Saudi counsel before launch.
