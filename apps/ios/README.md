# Al Majlis — iOS app

Native SwiftUI client for Al Majlis (المجلس), Arabic-first with English
alongside it. Targets iOS 17, MVVM, no third-party dependencies.

## Getting the project open

The `.xcodeproj` is generated rather than committed, so branches don't fight
over it:

```sh
brew install xcodegen      # once
cd apps/ios
xcodegen generate
open AlMajlis.xcodeproj
```

Point the app at your API by editing `ALMajlisAPIBaseURL` in
`AlMajlis/Resources/Info.plist` (defaults to `http://localhost:3000/api/v1`).
For a device build, use your machine's LAN address rather than `localhost`.

## Layout

```
AlMajlis/
  App/            entry point, root tab view, app-wide config
  Core/
    Networking/   APIClient (token refresh, error envelope) + Endpoint catalogue
    Models/       Codable mirrors of the API vocabulary
    Auth/         Keychain-backed TokenStore, SessionStore
    Localization/ L10n (in-app language switch) and formatting helpers
    Design/       Theme tokens and shared components
    Push/         APNs registration
  Features/       one folder per screen: view + view model together
  Resources/      Info.plist, entitlements, ar.lproj + en.lproj
AlMajlisTests/    unit tests for the models, comment tree and localisation
```

## Arabic-first, not translated-later

- Arabic is the development language; `ar.lproj` is the source of truth and
  `en.lproj` is kept in parity (checked by `scripts/check-ios-strings.py`).
- Layout direction follows the selected language at runtime: switching in
  Settings swaps the string bundle *and* mirrors the layout without a relaunch.
- Layouts use leading/trailing, never left/right, so SwiftUI mirrors them; SF
  Symbols handle directional glyphs.
- Latin-script content that must not mirror — email addresses, usernames, URLs
  — is pinned LTR inside an otherwise RTL screen.
- Numbers and dates format per language: Arabic-Indic digits in Arabic,
  Western digits in English.

## Notable flows

| Flow | Where | Notes |
|---|---|---|
| Email OTP sign-in | `Features/Auth` | Same screen for sign-up and sign-in; the account is created on first verify with a generated handle |
| Home feed | `Features/Home` | Followed topics + followed users, hot/new/top, optimistic voting, swipe to vote or report |
| Explorer | `Features/Home/ExploreView` | Followed, trending, top posts and suggestions in one request |
| Topic + subtopics | `Features/Topic` | Moderator tools appear only for moderators of that topic |
| Post + thread | `Features/Post` | Nested replies with depth-capped indentation; removed content keeps its place with the reason shown |
| Compose | `Features/Compose` | Text, link and image posts (video is v2) |
| Username change | `Features/Profile/UsernameView` | First change free, then StoreKit 2 purchase; 30-day cooldown either way |
| Report & moderate | `Features/Moderation` | Report sheet plus the per-topic queue and escalation ladder |

## Tests

`AlMajlisTests` covers the comment tree, post decoding and the localisation
contract. Run them from Xcode (⌘U) or:

```sh
xcodebuild test -scheme AlMajlis -destination 'platform=iOS Simulator,name=iPhone 15'
```

The string-table check runs without Xcode:

```sh
python3 ../../scripts/check-ios-strings.py
```

## Before shipping

- Bundle ID and visual identity are still open (spec §10) — `project.yml` uses
  `sa.almajlis.app` as a placeholder.
- Add the App Store IAP product `sa.almajlis.app.username_change` at the
  SAR 0.99 tier, and switch `StoreKitService` on the server to full JWS receipt
  verification.
- Set `aps-environment` to `production` in the release entitlements.
