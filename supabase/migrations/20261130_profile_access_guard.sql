-- Close self-service privilege escalation without changing normal athlete edits,
-- verified admin management, Stripe webhooks, or private FUEL42 claims.
BEGIN;

-- Existing DB-backed role helper stays authenticated-callable for RLS.
ALTER FUNCTION public.get_my_role() SET search_path = public;
REVOKE EXECUTE ON FUNCTION public.get_my_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.fuel_guard_profile_access()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller_id uuid := auth.uid();
  jwt_role text := auth.role();
  account_created_at timestamptz;
  has_athlete boolean;
BEGIN
  -- Never use current_user here: SECURITY DEFINER would report the owner.
  -- Signed service JWTs and direct trusted SQL maintenance remain supported.
  IF jwt_role = 'service_role'
    OR (jwt_role IS NULL AND session_user IN ('postgres', 'supabase_admin')) THEN
    RETURN NEW;
  END IF;
  IF caller_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Authentication required.';
  END IF;
  IF public.get_my_role() IN ('admin', 'super_admin') THEN
    RETURN NEW;
  END IF;
  IF OLD.id IS DISTINCT FROM caller_id OR NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'You cannot change this account.';
  END IF;

  IF NEW.email IS DISTINCT FROM OLD.email
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
    OR NEW.stripe_customer_id IS DISTINCT FROM OLD.stripe_customer_id
    OR NEW.stripe_subscription_id IS DISTINCT FROM OLD.stripe_subscription_id
    OR NEW.subscription_current_period_end IS DISTINCT FROM OLD.subscription_current_period_end
    OR NEW.challenge_program IS DISTINCT FROM OLD.challenge_program
    OR NEW.challenge_access_until IS DISTINCT FROM OLD.challenge_access_until THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Account access fields are managed securely by staff and billing.';
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
    OR NEW.subscription_status IS DISTINCT FROM OLD.subscription_status THEN
    -- Public coach signup is an intentional existing product flow. Permit its
    -- initial default-athlete bootstrap, never admin/staff or paid entitlement.
    SELECT u.created_at INTO account_created_at FROM auth.users u WHERE u.id = caller_id;
    SELECT EXISTS(SELECT 1 FROM public.athletes a WHERE a.profile_id = caller_id) INTO has_athlete;
    IF OLD.role = 'athlete'
      AND (OLD.subscription_status IS NULL OR OLD.subscription_status = 'unpaid')
      AND OLD.stripe_customer_id IS NULL
      AND OLD.stripe_subscription_id IS NULL
      AND OLD.subscription_current_period_end IS NULL
      AND OLD.challenge_program IS NULL
      AND OLD.challenge_access_until IS NULL
      AND NOT has_athlete
      AND account_created_at >= now() - interval '5 minutes'
      AND account_created_at <= now()
      AND ((NEW.role = 'athlete' AND NEW.subscription_status = 'unpaid')
        OR (NEW.role = 'coach' AND NEW.subscription_status IS NULL)) THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Account roles and paid access cannot be changed here.';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.fuel_guard_profile_access() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER fuel_guard_profile_access
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.fuel_guard_profile_access();

-- No legitimate pre-auth UI needs profile rows. Preserve existing signed-in
-- cross-profile joins; relationship-scoped profile reads are a separate audit.
ALTER POLICY "Select profiles policy" ON public.profiles TO authenticated USING (true);

-- The scheduled-delivery claim contains private message bodies and mutates the
-- queue. Only the existing service-role cron may invoke it, not signup accounts.
REVOKE EXECUTE ON FUNCTION public.claim_due_scheduled_coach_message_deliveries(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_due_scheduled_coach_message_deliveries(integer) TO service_role;

COMMIT;
