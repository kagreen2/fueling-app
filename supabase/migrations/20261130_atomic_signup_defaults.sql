-- Public self-service coach registration is intentional; privileged roles are
-- never derived from user-controlled metadata. Initialize before any session or
-- email confirmation so delayed verification preserves the selected signup path.
-- Existing rows are unchanged. The bounded legacy bootstrap guard remains for
-- already-open pre-release signup forms during deployment.
BEGIN;
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  initial_role public.user_role := CASE
    WHEN NEW.raw_user_meta_data->>'signup_role' = 'coach' THEN 'coach'::public.user_role
    ELSE 'athlete'::public.user_role
  END;
BEGIN
  INSERT INTO public.profiles(id, full_name, email, role, subscription_status)
  VALUES(
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'Athlete'),
    NEW.email,
    initial_role,
    CASE WHEN initial_role = 'coach' THEN NULL ELSE 'unpaid' END
  )
  ON CONFLICT(id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
COMMIT;
