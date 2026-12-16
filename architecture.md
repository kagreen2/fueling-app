# Application architecture and admin design

## Existing system

The authoritative Fuel Different application is this Next.js App Router / React / TypeScript repository, deployed from GitHub `kagreen2/fueling-app` to Vercel at `app.fueldifferent.app`. Supabase provides authentication and Postgres/RLS. Preserve the existing framework, providers, security configuration, deployment identity, and database. The separate `fuel-dashboard-showcase` directory is a marketing site, not this application.

The admin root is a client dashboard at `app/admin/page.tsx`. Existing administrative sub-pages cover organizations, FUEL 42 enrollment/scans, and user profiles. Existing coach routes provide messaging, leaderboards, and athlete details. Keep all existing protected destinations and data-mutation handlers.

## Visual direction

Reuse the latest athlete dashboard's bold light athletic style from `docs/athlete-visual-standard.md`: `#f6f7fa` canvas, white rounded cards with slate-200 borders, dark readable text, organization-aware purple headings and values, lime `#AAFF00` primary actions with dark text, and the exact green brand bolt. Use the already-loaded Geist sans explicitly via the existing `athletePageStyle`; do not introduce a font or broad global theme override. Keep primary overview counts compact, actions clearly labeled, and staff/team information below the daily snapshot. Avoid decorative images and competing saturated button colors. Retain white-on-red destructive buttons and semantic red/amber/green statuses.

Extract admin header/navigation and alert presentation into small components. Use a compact sticky header and horizontally scrollable section navigation on small screens. Standard Next links handle real route changes; in-page section history uses the URL query and browser History API without forcing a document reload or restarting reads. Alerts group routine issues; payment declines remain visible and non-dismissible while still past due. Use the existing accessible `RouteLoading` skeleton for initial loading and retain visible content on a refresh.

## Validation and release

Use persistent offline regression checks for section parsing/history, alert priority/dismissal, dashboard authorization/read failure, and existing navigation/write safety. Type-check and production-build the integrated app. UI verification uses synthetic fixtures outside production; no authorization bypass or fixture route is shipped. Never expose private provider secrets. A deployment is live only after the exact Git-triggered Vercel release is READY and assigned to the production domain.
