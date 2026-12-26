-- PitchPulse OS — Migration 004: First-Login Admin UID & PIN Setup (One-Time Atomic Claim)
-- Safe to run right after 001, 002, and 003.
-- Automatically locks itself permanently the moment the first ADMIN account is created.

CREATE OR REPLACE FUNCTION public.portal_admin_setup_status()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'needs_setup',
    NOT EXISTS (
      SELECT 1 FROM public.portal_accounts WHERE role = 'ADMIN'
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.portal_claim_first_admin(
  p_account_id text,
  p_pin text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_account_id text := trim(COALESCE(p_account_id, ''));
  v_pin text := COALESCE(p_pin, '');
  v_raw_token text;
  v_token_hash text;
  v_expires_at timestamptz := now() + interval '12 hours';
BEGIN
  -- Serialize concurrent first-run setup calls to prevent race conditions
  PERFORM pg_advisory_xact_lock(928374651);

  IF EXISTS (SELECT 1 FROM public.portal_accounts WHERE role = 'ADMIN') THEN
    RAISE EXCEPTION 'Admin account is already configured. Please sign in with your UID and PIN.';
  END IF;

  IF length(v_account_id) < 3 OR length(v_account_id) > 64 THEN
    RAISE EXCEPTION 'Admin UID must be between 3 and 64 characters.';
  END IF;

  IF length(v_pin) < 4 OR length(v_pin) > 64 THEN
    RAISE EXCEPTION 'PIN must be between 4 and 64 characters.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.portal_accounts WHERE account_id = v_account_id) THEN
    RAISE EXCEPTION 'That UID is already taken. Please choose another UID.';
  END IF;

  INSERT INTO public.portal_accounts (account_id, role, team_id, pin_hash)
  VALUES (v_account_id, 'ADMIN', NULL, crypt(v_pin, gen_salt('bf')));

  v_raw_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');

  INSERT INTO public.portal_sessions (account_id, role, team_id, token_hash, expires_at)
  VALUES (v_account_id, 'ADMIN', NULL, v_token_hash, v_expires_at);

  RETURN jsonb_build_object(
    'token', v_raw_token,
    'account_id', v_account_id,
    'role', 'ADMIN',
    'team_id', NULL,
    'expires_at', v_expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.portal_admin_setup_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal_admin_setup_status() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.portal_claim_first_admin(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal_claim_first_admin(text, text) TO anon, authenticated;
