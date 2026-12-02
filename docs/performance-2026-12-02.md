# Fuel Different performance changes — December 2, 2026

Kelly asked to reduce the delay between clicks and screens. This release changes request scheduling, transferred data and navigation feedback. It does not change nutrition targets, AI models, payments, challenge scoring, notifications or database access policies.

## Athlete dashboard

Previously the full-page spinner waited for unread messages, coach lookup, macro targets, today's meals/water/check-in, several separate check-in summaries, a score write and protein history, mostly in sequence. The new loader starts independent queries together. Today's totals, targets and quick actions render before the optional coach/streak summaries finish. One narrow date/score query supplies check-in streak, recent wellness and weekly count instead of three overlapping reads. Empty days reset today's values rather than keeping stale totals. Fuel Score calculation and athlete-scoped persistence remain in place, but the write no longer blocks the first useful dashboard.

Refresh, tab-focus and realtime events use a component-local single-flight coordinator with a trailing fresh pass. This is not a private-data cache: each pass revalidates identity and uses the current athlete's scoped RLS requests. Chat code is loaded only when opened. Ordinary dashboard navigation now uses Next Link so route-shell prefetching is available.

## Coach dashboard

The core path now loads teams and direct assignments together, then starts meals, wellness and targets together. Supplement counts, unread counts, recent inbox and scheduled-message previews are independent and do not hold the main spinner. Changing a date range reloads the affected metrics, not the entire roster, targets, messages and schedules. Explicit Refresh still revalidates identity and reloads all data. Team and view filters stay local.

Scoped pagination uses 500-row pages, actual returned offsets, 100-ID chunks and up to three concurrent chunks per query family. A map-based roster merge avoids repeated scans, deduplicates multi-team athletes and retains direct assignments. Complete unread rows are paged rather than deriving badges from only the recent preview. Empty scopes never issue an unfiltered query. Rapid range/account changes cancel or disregard stale results. The existing recent-100-message inbox preview window is retained; a thread whose last message is outside that window may still be absent from that preview.

## Messaging

Chat initially loads the latest 50 messages, not the entire thread. Older messages remain available through Load older messages with deterministic timestamp/ID pagination. Closed compact panels request an exact unread count rather than message bodies. Scoped realtime events merge saved rows rather than reloading a full thread. Reconnect and fallback checks request incremental additions and limited receipt fields; hidden tabs skip fallback polling.

A successful send merges its saved row and releases the composer without waiting for notification delivery. Both existing server-validated notification endpoints remain in use; errors never turn a failed message insert into a successful send. Read updates retain athlete/receiver/watermark scope and badges clear only after successful updates and exact unread confirmation. Scheduled-message history remains reachable. Workspace rows render progressively with Show more, and archive/restore behavior remains available.

## Meal history

The history shell, search and navigation render immediately. Initial reads load 50 recent meals plus any continuation necessary to finish the boundary day; totals are never knowingly shown for only part of a loaded day. Each continuation request is bounded. Load older meals keeps historical entries accessible, including old or null-date rows. Literal server-side search reaches beyond the currently loaded page and is debounced; local filtering is deferred to keep typing responsive.

Edits, deletes and saved templates reuse mount-local identity. A relog inserts and returns a new record, updates local state and does not rewrite the original. Local write overlays prevent an older pending read from undoing an edit. Copies into not-yet-loaded historical days wait for that complete day to load before appearing in grouped totals. Exceptionally large single days can require multiple bounded requests; boundary reads are not a database snapshot across concurrent writes on other devices.

## Navigation and access

Athlete, coach and admin routes now have loading boundaries so transitions can show a lightweight shell instead of appearing unresponsive. This feedback does not imply that underlying data or AI work completes instantly. Athlete role, subscription, challenge-expiry, PWA recovery and Stripe-return checks remain enforced. Access queries request only the needed fields, and temporary payment polling is cleaned up on route change.

## Regression checks

Run `npm run test:performance` for five offline suites covering the real loaders/lifecycles and helpers. Tests use controlled Supabase/React transports and do not create accounts, send messages/email or process payments. Coverage includes parallel first render, totals, local calendar/DST streaks, coalesced refreshes, scoped writes, cancellation, coach roster pagination/concurrency, complete unread counts, chat history with tied timestamps, catch-up gaps, read/send failures, stable subscriptions, boundary-day meal totals, literal search, insert-only editable relogs, role/payment/challenge guards and polling cleanup.

Existing signup/honeypot/CAPTCHA hook, staff reset, meal-analysis and FUEL42 scoring suites are also part of release checks. TypeScript and an optimized production build must pass. Targeted production-file lint currently has zero errors; seven inherited warnings remain for two athlete-dashboard hook dependency hints, a meal image and four unused coach-dashboard symbols. A build with inert private-key placeholders validates compilation, not live provider delivery.

Authenticated production click-to-ready timings have not been measured in this environment. No percentage speedup or fixed response-time promise is claimed. This release does not change Anthropic model inference time. Large historical views, network conditions and database compute can still affect load time.

## Platforms and systems

- **GitHub (`kagreen2/fueling-app`)** holds the authoritative Next.js source and release history. The separate Manus marketing showcase is untouched.
- **Vercel (`app.fueldifferent.app`)** builds and hosts the live app with existing provider environment configuration.
- **Next.js, React, TypeScript and Tailwind** provide client navigation, loading boundaries, deferred components, UI and static checks.
- **Supabase Auth, Postgres/RLS and Realtime** provide validated identities, scoped records, pagination and live message events. No migration or access-policy change is part of this speed release.
- **Cloudflare Turnstile** provides the existing authentication widget. Kelly verified the client challenge after a hostname correction. Native Supabase enforcement is currently OFF after the saved private key returned invalid-input-secret; it remains a separate unresolved configuration issue. A successful widget alone does not prevent direct-API bot signups. Database name/access protections remain active.
- **Web Push/PWA and Resend** retain existing notifications, installability and transactional email; notification APIs are unchanged.
- **Anthropic** retains existing meal analysis and target-connected meal suggestions; models and calculation guardrails are unchanged.
- **Stripe** retains subscriptions, billing webhooks and challenge purchases; payment flows and entitlement rules are unchanged.
- **Gymnetics/LeadConnector** retains existing challenge communications; no workflow changes are part of this release.
- **Google Drive — Fuel Different App Documents** stores the platform/security reference and performance release notes for future maintenance.

## References

[1]: https://nextjs.org/docs/app/getting-started/fetching-data "Next.js fetching data and parallel requests"
[2]: https://nextjs.org/docs/app/getting-started/linking-and-navigating "Next.js navigation, prefetching and loading boundaries"
[3]: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/ "Cloudflare Turnstile server validation and error codes"

The request scheduling and navigation approach follows Next.js guidance on independent parallel requests [1] and dynamic-route loading boundaries [2]. The separate CAPTCHA error is documented by Cloudflare as an invalid or expired private secret [3].
