# Al Majlis — architecture notes

How the pieces fit, and why. The product spec lives in
`docs/PROJECT_SPEC.md`; this file covers decisions made while building.

```mermaid
flowchart TB
  iOS[iOS app - SwiftUI] --> API[Backend API - NestJS]
  Admin[Admin platform - Next.js] --> API
  API --> PG[(PostgreSQL)]
  API --> Redis[(Redis - rate limits, trending)]
  API --> Meili[(Meilisearch - Arabic search)]
  API --> Resend[Resend - OTP and security email]
  API --> APNs[APNs - push]
```

## One API, three consumers

The iOS app, the admin platform and (later) Android all speak to the same REST
API. The admin platform holds no data of its own: it is a server-rendered
client with elevated permissions, so there is exactly one implementation of
"can this person remove that post".

## Identity and privacy

- Accounts are pseudonymous. `email` is `select: false` on the entity and is
  returned only by `/me` and the admin user endpoints. Public profiles are
  built by `UsersService.toPublicProfile`, which has no path to the address.
- Sign-up and sign-in are the same endpoint pair. The request step never
  reveals whether an address is registered; the account is created on the first
  successful verification.
- Refresh tokens are opaque, hashed at rest, and rotated on every use — a
  leaked database cannot mint sessions.

## Moderation is layered, and the layers are explicit

1. **Per-topic moderators** hold scoped permissions (remove, pin, manage
   subtopics, review reports, suspend). Subtopics inherit their parent's
   moderators.
2. **Platform admins** outrank moderators through the RBAC permission set, and
   their actions land in the same audit log.
3. **Appeals** must be decided by someone other than the moderator who acted;
   the appeals queue filters out a reviewer's own actions rather than relying
   on them to abstain. Escalated appeals only a platform admin can decide.

Every action writes a `moderation_actions` row. The escalation ladder
(warn → suspend → ban) is computed from that history and surfaced as a
suggestion — moderators still choose, but they choose with the record in view.

## Ranking

`hotScore` is a time-decayed rank stored on the post row and recomputed on each
vote, so feeds sort with an index rather than aggregating votes at read time.
The 45,000-second half-life keeps a Saudi-timezone feed moving through the day
without burying the previous evening's discussion.

## Search

Postgres full-text search has no Arabic configuration, so ranked Arabic search
would mean building dictionaries. Meilisearch tokenises Arabic out of the box
and self-hosts as one binary. Indexing is fire-and-forget: a search outage
degrades search, never posting. With Meilisearch disabled the API falls back to
a SQL `LIKE` query so development and tests need no extra service.

## Monetisation seams (nothing sold in v1)

- `badges` is an open-ended catalogue with a `kind` discriminator, so a future
  paid badge is a row, not a migration — and cosmetic badges stay visually
  distinct from trust badges in every client.
- `entitlements` is separate from the user schema and keyed by Apple's
  `original_transaction_id`, so receipts can't be replayed. v1 issues only
  username-change credits.

## Data residency

PostgreSQL, Redis and Meilisearch all run in-Kingdom (GCP Dammam or OCI
Jeddah/Riyadh). The API is stateless and holds no personal data outside those
stores; email and push leave the Kingdom as message payloads only. See
`docs/COMPLIANCE.md`.

## Testing

The API's suite runs end to end against SQLite in memory: 50 tests covering
auth, content, feeds, the moderation ladder, appeals and RBAC. The entities use
portable column types so the same schema runs on both engines, and the initial
migration is generated from — and verified against — PostgreSQL 16.
