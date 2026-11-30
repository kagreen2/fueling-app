-- The coach summary must not bypass daily_checkins RLS or be publicly readable.
-- Formula/data are unchanged. Both existing own-team and direct-assignment
-- coaches remain supported, as do admins and service-role daily reports.
BEGIN;
CREATE POLICY "Assigned coaches can view daily checkins" ON public.daily_checkins
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.athlete_coach_assignments aca
    WHERE aca.athlete_id = daily_checkins.athlete_id
      AND aca.coach_id = auth.uid()
  )
);
ALTER VIEW public.coach_wellness_summary SET (security_invoker = true);
REVOKE ALL ON public.coach_wellness_summary FROM PUBLIC, anon;
GRANT SELECT ON public.coach_wellness_summary TO authenticated, service_role;
COMMIT;
