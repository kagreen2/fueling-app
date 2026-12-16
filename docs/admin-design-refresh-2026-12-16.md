# Admin light-design refresh — December 16, 2026

## Scope

Carry the latest approved athlete light design into the existing admin dashboard, organizations, FUEL 42 enrollment/scans, and user details. This uses the actual application repository, not the marketing showcase. The current athlete/auth/loading work was fetched and preserved from GitHub main (`300558a`) before release preparation.

The admin workspace uses the same light gray canvas, white cards, bold purple typography, explicit Geist font, canonical green bolt, and lime primary actions. The main dashboard has clearer section navigation, a compact daily snapshot, shortcuts to the existing messaging/leaderboard/challenge/organization tools, and concise team/staff summaries. Full rosters and existing management controls remain accessible in their sections.

The alert center groups routine alerts and keeps unresolved payment declines visible, including when an older local dismissal exists. No new payment/email/notification business rules or database changes are part of the refresh.

## Navigation and data loading

Admin sections are direct-linkable through `?tab=` and support browser Back without document reloads or new reads for each section click. Team-card and alert links scroll only after the selected section is committed, respecting reduced motion instead of a fixed timer. Profile/tool navigation uses Next links.

The directory, teams, and coaching assignments can render independently of supplemental activity/settings/alerts. Reads remain mounted, cancellable, authenticated, and RLS-bound; account changes and sign-out clear mounted private state. Read failures have explicit retry feedback. Pending or failed supplemental data is not presented as a confirmed zero or missing plan. Check-in alerts are not suppressed by an unrelated meal-read failure.

Activity queries retain the existing 200-row sample bounds. Those samples are labeled as recent records, not all-time totals. The refresh does not claim authenticated production latency benchmarks or complete historical analytics.

## Preservation and validation

The original admin mutation handlers were compared against current GitHub main and remained unchanged. Existing team creation/deletion confirmations, coach assignment (including admins eligible to coach), user editing, password reset, reactivation, nutrition recalculation, and billing actions remain in place. Sub-page changes preserve queries, authorization guards, email confirmations, scan verification, and FUEL 42 flow.

New offline suites cover core/optional concurrent reads, projections, abort/stale cancellation, query failures, empty-versus-failed data, role checks, section URL handling, alert priority, critical-alert persistence, and progressive dashboard publication. Isolated browser fixtures exercise the actual dashboard with synthetic data at 1440px, 768px, and 390px: search, editor role options, team controls, admin-as-coach choices, shortcut destinations, section history, alert expansion, billing action, overflow, and delayed/failed supplemental reads. These are not authenticated production, native-phone, or installed-PWA tests. No live records, emails, messages, or payments are used in QA.

The current check-in, dashboard, render, auth-style, loading-experience, and loading-speed suites passed after integration. The historical `test-athlete-light-rollout.mts` fingerprint suite has six preexisting failures for onboarding imports and profile/progress controller/query/hook snapshots; identical failures were reproduced on an untouched worktree of `300558a`. No athlete/auth source files or those historical fingerprints were changed to hide that baseline issue.

Final validation passed: TypeScript; targeted new-component/data-loader lint; both new admin suites (including 13 data-loader cases); the established security/nutrition/challenge/performance release run; optimized production build; and final 1440/768/390px synthetic-browser checks using generated production CSS. The live admin URL correctly redirected the signed-out browser to login; authenticated production admin behavior still needs the owner’s review. Exact deployment/domain verification is recorded in the release execution. Existing unrelated lint findings in legacy admin page code are not represented as a clean full-project lint run.
