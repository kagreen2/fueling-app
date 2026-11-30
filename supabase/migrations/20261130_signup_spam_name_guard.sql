-- Reject promotional links and unsafe text in names at the database boundary.
-- Existing users are not rewritten or deleted. Billing/roles/RLS are unchanged here.
-- The existing auth.users -> handle_new_user -> profiles trigger causes a rejected
-- profile INSERT to roll back account creation, including direct Auth API calls.
-- Keep this guard deliberately broader than the Unicode-aware browser validator
-- so legitimate international names/combining marks are never ASCII-only gated.
BEGIN;

CREATE OR REPLACE FUNCTION public.fuel_signup_name_is_safe(candidate text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT candidate IS NOT NULL
    AND char_length(btrim(candidate)) BETWEEN 2 AND 100
    AND candidate !~ '[[:cntrl:]]'
    AND candidate !~ ('[' || chr(8203) || chr(8234) || chr(8235) || chr(8236) || chr(8237) || chr(8238) || chr(8294) || chr(8295) || chr(8296) || chr(8297) || chr(65279) || ']')
    AND candidate !~* '(https?[[:space:]]*:|www[[:space:]]*\.|[[:alnum:]][[:alnum:]-]*[.]((com|net|org|io|co|app|ru|ly|xyz|top|info|biz|me|online|site|click|link|cc|tk))([/[:space:]]|$))'
    AND candidate !~ '[@<>/\\{}\[\]0-9]'
    AND candidate !~ ('[' || chr(127744) || '-' || chr(129791) || ']');
$$;

-- Do not expose validation helpers as public RPC endpoints.
REVOKE ALL ON FUNCTION public.fuel_signup_name_is_safe(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.fuel_guard_profile_name()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Updating payment status or other fields must not strand historical accounts
  -- with a legacy name. Enforce only new profiles or an actual name change.
  IF TG_OP = 'UPDATE' AND NEW.full_name IS NOT DISTINCT FROM OLD.full_name THEN
    RETURN NEW;
  END IF;

  IF NOT public.fuel_signup_name_is_safe(NEW.full_name) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'Please enter your name without links, numbers, promotions, or special symbols.';
  END IF;
  NEW.full_name := normalize(btrim(NEW.full_name), NFC);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.fuel_guard_profile_name() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER fuel_guard_profile_name
BEFORE INSERT OR UPDATE OF full_name ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.fuel_guard_profile_name();

-- Fail the migration before commit if a known attack passes or a normal name fails.
DO $$
DECLARE
  example text;
BEGIN
  FOREACH example IN ARRAY ARRAY[
    'Kelly Green', 'Jared Green', 'Chris Tavonatti', 'María José',
    '李小龍', 'محمد علي', 'आशा शर्मा', 'O''Connor', 'Jean-Luc', 'J. R. Smith'
  ] LOOP
    IF NOT public.fuel_signup_name_is_safe(example) THEN
      RAISE EXCEPTION 'Signup name guard rejected legitimate test name: %', example;
    END IF;
  END LOOP;
  FOREACH example IN ARRAY ARRAY[
    '🎈70.000 TL ucretsiz bakaye! Kap bunu! https://bit.ly/4hvuEhs 🎈',
    'Kelly https://example.com', 'Kelly www.example.com',
    'Kelly bit.ly/offer', 'Kelly example.xyz', 'Kelly@example.com',
    '<script>alert</script>', 'Free 70000 TL', '🎈 Kelly 🎈',
    'Kelly' || chr(8238) || 'Green', 'Kelly' || chr(10) || 'Green'
  ] LOOP
    IF public.fuel_signup_name_is_safe(example) THEN
      RAISE EXCEPTION 'Signup name guard allowed malicious test name';
    END IF;
  END LOOP;
END;
$$;

COMMIT;
