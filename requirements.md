# Fuel Different application requirements

## Coach athlete-detail cards

When a coach opens an athlete profile, match the approved light athlete/admin design: white cards on the light gray canvas, bold purple headings and key numbers, dark readable labels, lime primary actions, and generous responsive spacing. Make daily targets, check-in scores, activity, meal-log summaries, body composition, supplement reviews, private notes, and messages easy to scan. Keep daily activity visible, including a clear empty state when no recent check-ins exist. Preserve coach/admin access checks, restricted meal-summary reads, existing calculations, all save and delete actions, the message read policy, and opt-in cycle privacy. Shared components use opt-in light appearances so unrelated coach screens and athlete features do not change.

## Admin design refresh

Apply the current approved light athlete-side visual language and navigation polish to the existing live application's admin experience. Follow `docs/athlete-visual-standard.md`: light gray `#f6f7fa` canvas, white cards, subtle slate borders, bold organization-aware purple headings/values, lime `#AAFF00` primary actions with dark text, explicit Geist through the shared page style, and canonical green `LightningBolt`. Keep the layout clean, compact, readable, and usable on mobile and desktop, with visible keyboard focus and 44px primary touch targets. No marketing-site replacement or separate demo is part of this work.

The admin overview should prioritize today's activity, quick access to existing staff tools, and clearly grouped team and staff information. Navigation should make the current section obvious, support direct section links and browser Back, and use client-side transitions for internal destinations. Loading feedback should reuse the accessible branded skeleton without visible next-screen narration or artificial delays. Failed dashboard reads must show a retry path rather than silently presenting empty data.

Critical events such as past-due payments must remain visible and actionable, even if an older local dismissal exists. Routine alerts may be grouped and expanded to reduce clutter. Changes must not claim all-time metrics from a capped recent data sample.

## Preserved behavior and access

Preserve admin and super-admin authorization, Supabase RLS, organization theming, and all existing athlete/coach access boundaries. Admins retain full staff-view access across teams and leaderboards through the existing protected routes. Preserve admin-as-coach options, athlete-to-coach assignment, team coach editing, team deletion confirmations, roster visibility, profile access, user editing, password reset, and billing controls.

Preserve FUEL 42 enrollment, setup-email confirmation, leaderboard-name edits, scans, intake, challenges, nutrition formulas, payments, invitations, messaging, and supplement workflows. This is a presentation/navigation change, not authorization or business-rule redesign. Saves continue to wait for successful writes; failures must not masquerade as success. Do not test by changing live records or sending real emails/messages/payments.

The previously deployed athlete-side performance work, editable meal relogging, saved meals, AI macro context, neutral notifications, and current Turnstile settings remain unchanged. Supabase native CAPTCHA stays OFF.
