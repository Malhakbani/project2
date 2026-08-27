# Compliance checklist

*Not legal advice — confirm specifics with Saudi counsel before launch.*

## Data residency (PDPL)

Personal data of people in the Kingdom stays in the Kingdom by default;
cross-border transfer needs SDAIA-approved safeguards, and enforcement has been
active since the grace period ended in September 2024.

- [x] Database, cache and search index all run in-Kingdom (GCP Dammam or OCI
      Jeddah/Riyadh) — `docker-compose.yml` mirrors the topology locally
- [x] The API is stateless; no personal data is written outside those stores
- [ ] Confirm the email and push vendors' data flows with counsel: OTP mail
      (Resend) and APNs payloads cross borders as message content
- [ ] Backups and logs: keep in-region, and scrub emails from application logs

## Publishing registration

Forum-style platforms generally fall under Saudi electronic publishing
regulations and need registration with the media regulator before operating.

- [ ] Register before launch — track alongside App Store submission
- [ ] Name a responsible editor/contact as the regulator requires

## Content policy (implemented in the product)

Removed on sight, per §4.6 of the spec — these are the report reasons the app
and the moderation queue use:

- Illegal content under Saudi law
- Harassment / targeted abuse
- Hate speech
- Spam and scams
- Explicit sexual content
- Doxxing

Escalation ladder: warning + content removal → temporary suspension →
permanent ban. Appeals are reviewed by a different moderator, with platform
admins deciding escalated cases.

## In-app purchases

Saudi Arabia has no external-payment carve-out, so StoreKit is the only route.

- [x] Username changes beyond the free one go through StoreKit 2 in the app,
      with the entitlement recorded server-side against Apple's
      `original_transaction_id`
- [ ] Create the `sa.almajlis.app.username_change` product at the SAR 0.99 tier
- [ ] Replace `StoreKitService`'s development pass-through with full JWS
      verification against Apple's root certificates before shipping

## App Store

- [ ] Age rating and content-moderation questionnaire (user-generated content
      requires a report mechanism, a block mechanism and a moderation SLA — the
      report flow and moderation queue cover the first and third)
- [ ] Privacy nutrition label: email collected and linked to identity for
      account management; no tracking
- [ ] Arabic App Store listing as the primary locale
- [ ] "Al Majlis" is used by several unrelated Gulf apps — check the listing
      name before submission (spec §10)
