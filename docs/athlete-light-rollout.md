# Fuel Different — athlete/member light redesign

## Status

Implemented locally on `feat/athlete-light-dashboard`. This extends the previously completed dashboard and Daily Check-in to all sixteen remaining athlete/member screens. GitHub access is currently disabled; no push, new Vercel preview deployment, production release, or live database write was performed for this rollout. The existing online preview does not contain these latest changes.

## Implemented scope

| Feature | Athlete route |
| --- | --- |
| Meal logging | `/athlete/meals` |
| Meal history | `/athlete/meals/history` |
| Saved meals and recipes | `/athlete/meals/saved` |
| AI Meal Assistant | `/athlete/meal-assistant` |
| Hydration | `/athlete/hydration` |
| Fuel Journal | `/athlete/fuel-journal` |
| Progress | `/athlete/progress` |
| Biometrics/body composition | `/athlete/biometrics` |
| Supplements | `/athlete/supplements` |
| Profile and settings | `/athlete/profile` |
| Onboarding | `/athlete/onboarding` |
| Membership access | `/athlete/payment-required` |
| FUEL 42 challenge | `/athlete/challenge` |
| Challenge intake | `/athlete/challenge/intake` |
| Resource library | `/athlete/resources` |
| Resource article | `/athlete/resources/[slug]` |

All use the approved very light gray background, separated white cards, existing Geist font, heavy responsive headings, dark readable labels, organization-aware purple accents, and lime primary actions. Pending, error, empty, and success presentations were included where the original feature provides them. Phone layouts stack and wrap rather than hiding overflowing actions.

The new `components/athlete-ui.tsx` is an athlete-only compatible component set. Existing shared dark primitives are unchanged. Shared loading, InBody charts, coach messages, and the profile notification switch use explicit light opt-ins and keep dark defaults. The global notification reminder chooses light presentation only on athlete paths. Coach/admin page files, global theme, APIs, database code and scoring libraries are unchanged.

## Behavior preserved

The strict rollout guardrail protects the original controllers, queries, hook order, event handlers, form values, numeric calculations, dates, optional fields, cycle opt-in logic, role/subscription/challenge gates, Stripe return handling and navigation. Chat send/read/history behavior and notification subscription handlers are unchanged. No sample data was added to the application.

Existing historical challenge dates and existing error-handling limitations were intentionally not refactored as part of a visual change.

## Verification

- `npx tsc --noEmit --incremental false` and production build using command-local inert backend values.
- Strict standalone rollout checks: **367 assertions**. With the independent original-source baseline: **587 assertions**, covering 22 files, 115 named functions, 223 event expressions, 237 business field bindings, 319 query expression snapshots and 219 hooks. Query expression snapshots include chained expressions, not 319 distinct network requests.
- Existing dashboard/check-in, performance/chat/coach/history/navigation, meal-analysis, FUEL 42, signup/CAPTCHA and staff-password-reset regression suites.
- **14** actual athlete-only primitive tests for events, disabled states, labels, controls, card keyboard activation and scoped defaults.
- **10** original shared chat/notification action functions checked against the original committed source.
- Actual-component offline Chromium audit: **97 renders**, including all sixteen remaining screens and two shared overlays at **320px, 390px and 1280px**, plus representative loading/error/alternate states. The audit uses actual JSX, Tailwind and five local Geist font faces, with synthetic sample data and effects/actions/services disabled. It checks rendering, page width, labels, duplicate IDs, minimum control height and computed text contrast.
- Changed-source ESLint comparison finds **no new findings**. Existing findings remain: 28 errors and 20 warnings across the changed source, compared with 31 errors and 25 warnings in the same original files. These were not silently suppressed or repaired through business-logic changes.

Offline screenshots do not establish authenticated backend behavior. The parent authorization layout and async resource server wrapper were preservation-tested, not bypassed and represented as logged-in tests. Camera permissions, actual uploads/AI responses, payment operations, notification permissions/subscriptions, installed iPhone/PWA behavior, exhaustive keyboard interactions and alternative organization color palettes still require appropriate integration/device testing.

## Release handoff

1. Restore the authorized GitHub connector when ready; do not bypass the disabled connector with cached credentials.
2. Push the verified local feature-branch commits and wait for the new Vercel preview to finish.
3. Sign into that protected preview with authorized athlete/member accounts. Check the actual account data, save/error/retry flows, all feature destinations and role-specific access.
4. Check a real iPhone/Safari and installed PWA, including camera, notification controls and form keyboard behavior. Use Stripe test mode or an explicitly approved payment test rather than an unapproved live charge.
5. Confirm coach/admin routes retain their existing appearance and behavior, then review/merge and verify the production deployment.

No production rollout is implied by passing local tests.
