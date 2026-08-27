# Al Majlis (المقلط) — Product & Technical Spec

Arabic-first, Reddit-style discussion platform for Saudi Arabia. Pseudonymous, organized around topics and subtopics, moderated by trusted community members, run through a proper internal admin platform from day one. Long-term vision: expand across the Arabic-speaking region. v1 scope: Saudi Arabia only.

---

## 1. Goals (v1)

- Native iOS app for browsing, posting, and discussing inside topic-based communities — fully functional in Arabic (default) and English, not just translated strings
- Pseudonymous identity model and per-topic moderation system that anonymity depends on
- Admin platform with role-based permissions, built to support a growing team — not a single settings page
- Operate within Saudi data residency and publishing regulations from day one

## 2. Non-Goals (v1)

- **Android app** — planned within year one, not v1 (see §9 Phasing). Backend is platform-agnostic so this doesn't require rework later
- **Video posts** — real infra lift (transcoding, CDN); deferred to v2
- **Monetization** — architecture accommodates it (§8), nothing is built or sold in v1
- **Expansion beyond Saudi Arabia** — MENA-wide is the long-term vision, not the launch scope
- **Direct messages / user-to-user chat** — confirmed for a future version, not v1 (see §9)

## 3. Platform, Localization & Design

- **Platform**: native iOS (Swift, SwiftUI). Android targeted within year one
- **Languages**: Arabic (default) + English, user-switchable, both fully functional. RTL layout designed in from the start — not retrofitted. Every screen needs explicit RTL testing, including mirrored icons (back chevrons, etc.)
- **Geography**: Saudi Arabia only for v1
- **Design**: original visual identity — not a Reddit reskin. Full design system (colors, typography, components) is its own workstream once architecture is locked

## 4. Core Features

### 4.1 Identity & Auth
- Pseudonymous accounts — no real name required or shown publicly
- Email + OTP signup and login (no phone number requirement)
- Auto-generated username at signup (adjective + noun + number pattern, e.g. `quiet_falcon_204`) — usable immediately, no user input required
- User can customize their username, checked against uniqueness + a blocklist (impersonation, slurs)
- **Username changes**: first change free. Each one after that: SAR 0.99 via in-app purchase (Apple's lowest Saudi storefront price tier). 30-day cooldown between changes regardless of payment, to stop rapid identity-cycling to dodge a block

### 4.2 Home / Explorer
- Followed topics feed
- Top posts from followed topics
- Suggested topics based on interests
- Trending / most-discussed topics
- Users can follow other users, not just topics — their activity surfaces in the home feed alongside followed topics

### 4.3 Topics & Content
- Main topics with nested subtopics (community structure, similar to subreddits)
- Posts: text, link, image (v1) — video deferred
- Comments: text, link, image — same content types as posts
- Voting on posts and comments

### 4.4 Profile & Settings
- Profile: username, join date, post/comment history, badges (future, §8)
- Settings: language toggle, notification preferences, account management
- Swipe gestures for common actions (exact gesture set defined during UI design)

### 4.5 Notifications
- **Push (APNs)** — primary channel: replies, mentions, trending activity in followed topics, moderator actions on your content
- **Email** — account-critical only: OTP, password/account recovery, security alerts (e.g. new device login)

### 4.6 Moderation
- Per-topic moderators with tools to manage their topics: remove content, pin posts, manage subtopics
- Reporting/flagging system for posts, comments, and users, feeding a moderation queue

**Policy** — confirmed:
- Removed on sight: illegal content under Saudi law, harassment/targeted abuse, hate speech, spam/scams, explicit sexual content, doxxing
- Escalation ladder: warning + content removal → temporary suspension → permanent ban
- Appeals: user can appeal within a set window; reviewed by a different moderator than the one who acted; platform admin has final say on escalated appeals

### 4.7 Admin Platform
- Full internal web platform, separate from moderator tools
- Role-based access control (RBAC): content admin, user admin, super admin, etc. — built to support a growing team
- Platform-level content moderation (edit/remove/organize)
- User management, topic management, reports oversight

## 5. Data Model

Core v1 entities and relationships:

```mermaid
erDiagram
  USERS ||--o{ POSTS : writes
  USERS ||--o{ COMMENTS : writes
  USERS ||--o{ VOTES : casts
  USERS ||--o{ TOPIC_FOLLOWS : follows
  USERS ||--o{ USER_FOLLOWS : follows
  USERS ||--o{ MODERATOR_ASSIGNMENTS : holds
  USERS ||--o{ REPORTS : files
  TOPICS ||--o{ POSTS : contains
  TOPICS ||--o{ TOPIC_FOLLOWS : followed_via
  TOPICS ||--o{ MODERATOR_ASSIGNMENTS : scoped_to
  TOPICS ||--o{ TOPICS : has_subtopics
  POSTS ||--o{ COMMENTS : has
  POSTS ||--o{ VOTES : receives
  COMMENTS ||--o{ VOTES : receives
  COMMENTS ||--o{ COMMENTS : replies_to

  USERS {
    uuid id PK
    string username
    string email
    string language_pref
    timestamp created_at
  }
  TOPICS {
    uuid id PK
    uuid parent_topic_id FK
    string name_ar
    string name_en
  }
  POSTS {
    uuid id PK
    uuid topic_id FK
    uuid author_id FK
    string type
    string content
    string status
    timestamp created_at
  }
  COMMENTS {
    uuid id PK
    uuid post_id FK
    uuid parent_comment_id FK
    uuid author_id FK
    string content
    timestamp created_at
  }
  VOTES {
    uuid id PK
    uuid user_id FK
    string target_type
    uuid target_id
    int value
  }
  TOPIC_FOLLOWS {
    uuid user_id FK
    uuid topic_id FK
  }
  USER_FOLLOWS {
    uuid follower_id FK
    uuid followed_id FK
  }
  MODERATOR_ASSIGNMENTS {
    uuid user_id FK
    uuid topic_id FK
    string permissions
  }
  REPORTS {
    uuid id PK
    uuid reporter_id FK
    string target_type
    uuid target_id
    string status
  }
```

Note: email is private — never exposed via any public API response or UI surface. Only `username` is public-facing.

## 6. Technical Architecture

| Layer | Choice | Why |
|---|---|---|
| iOS | Swift + SwiftUI, MVVM | Native, matches the core requirement |
| Android (year 1) | Native Kotlin/Compose or Kotlin Multiplatform — TBD | Decision deferred; backend doesn't care which |
| Backend | Node.js + TypeScript (NestJS), REST/GraphQL API | One language across API + admin panel; strong Claude Code support |
| Database | PostgreSQL | Topics → subtopics → posts → comments → votes is naturally relational |
| Cache/ranking | Redis | Rate-limiting, session data, trending/hot-sort computation |
| Search | Meilisearch | Arabic isn't a built-in Postgres FTS language — needs custom dictionaries to work well, real setup effort. Meilisearch handles Arabic tokenization out of the box and self-hosts as a single lightweight binary |
| Admin panel | Next.js/React web app | Calls the same backend API with elevated, RBAC-gated permissions |
| Hosting | Google Cloud (Dammam) or Oracle Cloud (Jeddah/Riyadh) | Only hyperscalers with live in-Kingdom regions today (§7) |
| Push | Apple Push Notification service (APNs) | Required for native iOS push |
| Email/OTP | Resend | Clean TypeScript SDK, fits the NestJS backend, solid deliverability |

```mermaid
flowchart TB
  iOS[iOS app] --> API[Backend API]
  Android[Android app - year 1] --> API
  Admin[Admin panel] --> API
  API --> PG[(PostgreSQL)]
  API --> Redis[(Redis)]
  API --> Search[(Meilisearch)]
  API --> Email[Email/OTP - Resend]
```

## 7. Compliance & Legal Notes

*Not legal advice — confirm specifics with Saudi counsel before launch.*

- **Data residency**: Saudi's PDPL requires personal data of people in the Kingdom to generally stay there by default; cross-border transfer needs SDAIA-approved safeguards. Enforcement is active (grace period ended September 2024). Hosting choice in §6 is built around this
- **Publishing registration**: forum-style platforms fall under Saudi's electronic publishing regulations and generally need registration with the Kingdom's media regulator before operating — put this on the launch checklist alongside App Store submission
- **In-app purchases**: when paid features ship, Apple requires they go through StoreKit/IAP. Saudi Arabia doesn't have the external-payment carve-outs that the US, EU, and South Korea now have, so IAP is the only route

## 8. Monetization (Future — Architecture Only)

No payment features ship in v1 beyond username changes (§4.1). Design decisions to make now so this isn't a rebuild later:

- Model badges/profile decorations as an open-ended, extensible concept from day one (zero badges live in v1). A future "gold tag" is a new badge type, not a schema change. Keep paid/cosmetic badges visually distinct from trust badges (moderator, verified) so a paid badge never reads as an official endorsement
- Keep entitlements (premium status, purchases) in their own table, decoupled from the core user schema
- Planned future paid features: cosmetic profile badges, others TBD
- Ads: deferred — expected to be a feed-injection concern, not an architectural one

## 9. Suggested Build Phasing

1. **Core** — email OTP auth, topics/subtopics, posting, commenting, voting, home feed, profile, AR/EN localization, user & topic follows
2. **Trust & safety** — moderator roles & tools, reporting/flagging, moderation queue (policy per §4.6)
3. **Admin platform** — RBAC, admin dashboard, platform-level content controls
4. **Notifications** — push integration, email for OTP/security
5. **Android** — framework decision, build
6. **Later** — monetization, ads, video posts, direct messages, MENA expansion

## 10. Open Questions

- Bundle ID, exact visual/brand identity — not decided yet. Note for whenever this is tackled: "Al Majlis" (EN) is used by several unrelated Gulf apps, worth a glance when designing the App Store listing
