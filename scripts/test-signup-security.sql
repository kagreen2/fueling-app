-- Run against the configured Supabase project after both November 30 guards.
-- All synthetic test accounts and profile mutations are rolled back.
-- This does not send emails, perform Stripe checkout, or alter real users.
BEGIN;
DO $$
DECLARE
  person uuid := gen_random_uuid();
  coach_person uuid := gen_random_uuid();
  malicious_person uuid := gen_random_uuid();
  blocked boolean;
  allowed_role public.user_role;
BEGIN
  -- Same database creation path as Auth; bad profile aborts the auth insert.
  blocked := false;
  BEGIN
    INSERT INTO auth.users(id, email, created_at, raw_user_meta_data)
    VALUES(malicious_person, malicious_person::text || '@example.invalid', now(),
      jsonb_build_object('full_name', '🎈70.000 TL ucretsiz bakaye! Kap bunu! https://bit.ly/4hvuEhs 🎈'));
  EXCEPTION WHEN check_violation THEN blocked := true;
  END;
  IF NOT blocked OR EXISTS(SELECT 1 FROM auth.users WHERE id = malicious_person) THEN
    RAISE EXCEPTION 'Malicious signup was not atomically rejected';
  END IF;

  INSERT INTO auth.users(id, email, created_at, raw_user_meta_data)
  VALUES(person, person::text || '@example.invalid', now(), jsonb_build_object('full_name', 'Security Test Athlete'));
  INSERT INTO auth.users(id, email, created_at, raw_user_meta_data)
  VALUES(coach_person, coach_person::text || '@example.invalid', now(), jsonb_build_object('full_name', 'Security Test Coach'));

  PERFORM set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', person)::text, true);
  UPDATE public.profiles SET subscription_status = 'unpaid' WHERE id = person;
  UPDATE public.profiles SET full_name = 'María José', phone = '5550100' WHERE id = person;

  blocked := false;
  BEGIN
    UPDATE public.profiles SET role = 'super_admin' WHERE id = person;
  EXCEPTION WHEN insufficient_privilege THEN blocked := true;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Self-assigned super_admin was allowed'; END IF;

  blocked := false;
  BEGIN
    UPDATE public.profiles SET subscription_status = 'active' WHERE id = person;
  EXCEPTION WHEN insufficient_privilege THEN blocked := true;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Self-assigned paid access was allowed'; END IF;

  blocked := false;
  BEGIN
    UPDATE public.profiles SET challenge_access_until = now() + interval '1 year' WHERE id = person;
  EXCEPTION WHEN insufficient_privilege THEN blocked := true;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Self-assigned challenge access was allowed'; END IF;

  blocked := false;
  BEGIN
    UPDATE public.profiles SET full_name = 'Kelly bit.ly/offer' WHERE id = person;
  EXCEPTION WHEN check_violation THEN blocked := true;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Spam name profile update was allowed'; END IF;

  PERFORM set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', coach_person)::text, true);
  UPDATE public.profiles SET role = 'coach', subscription_status = NULL WHERE id = coach_person;
  SELECT role INTO allowed_role FROM public.profiles WHERE id = coach_person;
  IF allowed_role <> 'coach' THEN RAISE EXCEPTION 'Legitimate coach bootstrap failed'; END IF;

  -- A coach remains non-admin, including after intentional self-service signup.
  blocked := false;
  BEGIN
    UPDATE public.profiles SET role = 'admin' WHERE id = coach_person;
  EXCEPTION WHEN insufficient_privilege THEN blocked := true;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Coach escalated to admin'; END IF;

  -- Trusted billing update continues to work; it is not blocked by the guard.
  PERFORM set_config('request.jwt.claims', jsonb_build_object('role', 'service_role')::text, true);
  UPDATE public.profiles SET subscription_status = 'active' WHERE id = person;
  UPDATE public.profiles SET role = 'admin' WHERE id = coach_person;

  -- Verified DB-backed admin can still manage another profile from the UI.
  PERFORM set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', coach_person)::text, true);
  UPDATE public.profiles SET subscription_status = 'active', role = 'athlete' WHERE id = person;

  IF has_function_privilege('anon', 'public.claim_due_scheduled_coach_message_deliveries(integer)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.claim_due_scheduled_coach_message_deliveries(integer)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.claim_due_scheduled_coach_message_deliveries(integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Scheduled message RPC permissions are incorrect';
  END IF;
  IF EXISTS(SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles'
    AND policyname = 'Select profiles policy' AND roles <> ARRAY['authenticated']::name[]) THEN
    RAISE EXCEPTION 'Profile SELECT policy still includes anonymous access';
  END IF;
END;
$$;
SELECT 'PASS: signup rollback, real-name edits, athlete/coach bootstrap, no admin/paid/challenge escalation, trusted billing/admin updates, private RPC permissions' AS result LIMIT 1;
ROLLBACK;
