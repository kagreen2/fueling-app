# Fuel Different light-page visual standard

Kelly’s approved reference is the bold, bright three-card dashboard concept, not a subdued dashboard variation. Use that hierarchy consistently as the app’s pages are updated. The dashboard, Daily Check-in, and all sixteen remaining athlete/member screens are now implemented locally. Offline component and preservation checks are separate from authenticated preview and production-release verification.

Rollout scope confirmed December 7, 2026: all athlete/member pages first. Leave coach and admin pages unchanged in this phase. Continue page by page from Daily Check-in using the same standard and behavior-preservation checks.

The completed local rollout includes meal logging/history/saved meals, Meal Assistant, hydration, Fuel Journal, progress, biometrics, supplements, profile, onboarding, membership access, challenge/intake, resource library/articles, and athlete-only appearances for shared loading, coach messages, and notification controls. Shared components retain their original non-athlete defaults. No production deployment or current-preview update is implied by local completion.

## Typography and readability

Use the app’s already-loaded Geist sans font explicitly on converted page shells through `fontFamily: 'var(--font-geist-sans), sans-serif'`. Do not substitute an unverified font name or claim this is an exact font match to a generated concept. Keep headings heavy, numbers prominent, and supporting text dark enough to read easily on white. Font and spacing must adapt to narrow screens without horizontal overflow. Do not change unrelated pages through broad global CSS overrides during a staged rollout.

Dashboard titles should be large and tightly tracked. Card titles should use strong bold/extrabold weight. Body copy, labels, and targets should remain readable at phone sizes; avoid low-contrast pale gray text. Interactive controls need visible keyboard focus and at least 44px touch targets.

## Surfaces and color

Use a very light gray page background (`#f6f7fa`) and clearly separated white cards with subtle slate borders. Use rich purple for brand headings, key values, links, and selected controls. Existing `purple-600` utilities must continue respecting organization theme variables. Lime (`#AAFF00`) with very dark text is the primary action accent. Preserve meaningful green/blue/amber/red score zones; do not color every readiness score green to imitate a sample value.

## Page structure

Keep pages focused rather than adding visual clutter. The dashboard retains its three cards, responsive sidebar/four-item phone navigation, full More menu, and approved Coach’s Corner copy. Task pages such as check-in can use a compact brand header and a clear dashboard back link instead of loading unrelated navigation data. White sections stack naturally on phones and form columns only where there is room. Never cover fields or the save action with an oversized fixed footer.

## Behavioral boundaries

A visual update must preserve authentication, role and subscription checks, athlete/team scoping, date handling, existing questions, score formulas, saving semantics, and all feature destinations. Optional fields remain optional. Cycle tracking remains opt-in and preserves the supplied data and existing actions. Role-specific leaderboard visibility is not expanded by styling changes.

Keep pending, error, and success states explicit. Never fabricate a score or target; label a check-in-only score preview differently from the final Fuel Score. Test real components with offline fixtures, then verify the protected app preview with authorized accounts before a production release. Local fixture screenshots are not evidence of authenticated backend or installed-iPhone testing.
