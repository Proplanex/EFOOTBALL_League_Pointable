-- PitchPulse OS — Optional / Parallel Custom Admin & Team PIN Session RPC Flow
-- Migration 002: portal_accounts, portal_sessions (SHA-256 token hashes), locked direct writes, and RPC functions.
-- Run AFTER 001_init_pitchpulse.sql when enabling PIN-based portal login without Supabase Auth accounts.
-- Timezone standard: Asia/Dhaka (UTC+6)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Portal Accounts (bcrypt-hashed PINs; zero public RLS policies)
CREATE TABLE IF NOT EXISTS public.portal_accounts (
  account_id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('ADMIN', 'TEAM')),
  team_id text REFERENCES public.teams(team_id) ON DELETE SET NULL,
  pin_hash text NOT NULL, -- Stored exclusively via crypt(pin, gen_salt('bf'))
  is_active boolean NOT NULL DEFAULT true,
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portal_accounts_team_required CHECK (role <> 'TEAM' OR team_id IS NOT NULL)
);

-- 2. Portal Sessions (SHA-256 hashed tokens; raw token never persisted)
CREATE TABLE IF NOT EXISTS public.portal_sessions (
  session_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id text NOT NULL REFERENCES public.portal_accounts(account_id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('ADMIN', 'TEAM')),
  team_id text REFERENCES public.teams(team_id) ON DELETE SET NULL,
  token_hash text NOT NULL UNIQUE, -- encode(digest(raw_token, 'sha256'), 'hex')
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_sessions_lookup
  ON public.portal_sessions (token_hash)
  WHERE revoked_at IS NULL;

-- Enable RLS with NO public read/write policies on auth tables
ALTER TABLE public.portal_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_sessions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.portal_accounts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.portal_sessions FROM PUBLIC, anon, authenticated;

-- 3. Lock direct writes on teams, matches, and settings for anon / authenticated
-- (Public SELECT remains enabled so live standings and fixtures stay readable.)
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.teams FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.matches FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.settings FROM anon, authenticated;

-- 4. Internal helper to validate a raw session token against its SHA-256 hash (never exposed to API roles)
CREATE OR REPLACE FUNCTION public._resolve_portal_session(p_token text)
RETURNS public.portal_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_token_hash text;
  v_session public.portal_sessions;
BEGIN
  IF p_token IS NULL OR length(trim(p_token)) < 32 THEN
    RAISE EXCEPTION 'Invalid or missing session token.';
  END IF;

  v_token_hash := encode(digest(p_token, 'sha256'), 'hex');

  SELECT * INTO v_session
  FROM public.portal_sessions
  WHERE token_hash = v_token_hash
    AND revoked_at IS NULL
    AND expires_at > now()
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Session expired or revoked. Please sign in again.';
  END IF;

  RETURN v_session;
END;
$$;

REVOKE ALL ON FUNCTION public._resolve_portal_session(text) FROM PUBLIC, anon, authenticated;

-- 5. RPC: portal_login (bcrypt verification + lockout protection + SHA-256 session token)
CREATE OR REPLACE FUNCTION public.portal_login(
  p_account_id text,
  p_pin text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_account public.portal_accounts;
  v_raw_token text;
  v_token_hash text;
  v_expires_at timestamptz := now() + interval '12 hours';
  v_attempts integer;
BEGIN
  IF p_account_id IS NULL OR p_pin IS NULL OR trim(p_account_id) = '' OR trim(p_pin) = '' THEN
    RAISE EXCEPTION 'Account ID and PIN are required.';
  END IF;

  SELECT * INTO v_account
  FROM public.portal_accounts
  WHERE account_id = trim(p_account_id)
  FOR UPDATE;

  IF NOT FOUND OR NOT v_account.is_active THEN
    RAISE EXCEPTION 'Invalid credentials.';
  END IF;

  IF v_account.locked_until IS NOT NULL AND v_account.locked_until > now() THEN
    RAISE EXCEPTION 'Account temporarily locked due to repeated failed attempts. Try again later.';
  END IF;

  -- Constant-time bcrypt check via pgcrypto
  IF crypt(p_pin, v_account.pin_hash) <> v_account.pin_hash THEN
    v_attempts := v_account.failed_attempts + 1;
    UPDATE public.portal_accounts
    SET failed_attempts = v_attempts,
        locked_until = CASE WHEN v_attempts >= 5 THEN now() + interval '15 minutes' ELSE NULL END,
        updated_at = now()
    WHERE account_id = v_account.account_id;
    RAISE EXCEPTION 'Invalid credentials.';
  END IF;

  -- Reset lockout counters on successful authentication
  UPDATE public.portal_accounts
  SET failed_attempts = 0,
      locked_until = NULL,
      updated_at = now()
  WHERE account_id = v_account.account_id;

  -- Generate 256-bit random session token; persist only SHA-256 hash
  v_raw_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');

  INSERT INTO public.portal_sessions (account_id, role, team_id, token_hash, expires_at)
  VALUES (v_account.account_id, v_account.role, v_account.team_id, v_token_hash, v_expires_at);

  -- Clean up expired/old sessions opportunistically
  DELETE FROM public.portal_sessions
  WHERE expires_at < now() - interval '1 day';

  RETURN jsonb_build_object(
    'token', v_raw_token,
    'account_id', v_account.account_id,
    'role', v_account.role,
    'team_id', v_account.team_id,
    'expires_at', v_expires_at
  );
END;
$$;

-- 6. RPC: portal_logout (revokes token server-side immediately)
CREATE OR REPLACE FUNCTION public.portal_logout(p_token text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_token_hash text;
  v_rows integer;
BEGIN
  IF p_token IS NULL OR trim(p_token) = '' THEN
    RETURN false;
  END IF;

  v_token_hash := encode(digest(p_token, 'sha256'), 'hex');

  UPDATE public.portal_sessions
  SET revoked_at = now()
  WHERE token_hash = v_token_hash
    AND revoked_at IS NULL;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows > 0;
END;
$$;

-- 7. RPC: auto_promote_todays_matches (Asia/Dhaka date)
CREATE OR REPLACE FUNCTION public.auto_promote_todays_matches()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
  v_count integer;
BEGIN
  UPDATE public.matches
  SET match_status = 'Live',
      updated_by = 'auto-promote',
      updated_at = now()
  WHERE match_date = v_dhaka_today
    AND match_status = 'Upcoming';

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- 8. RPC: rpc_submit_match_result (Token-verified team/admin score submit with permanent lock)
CREATE OR REPLACE FUNCTION public.rpc_submit_match_result(
  p_token text,
  p_match_id text,
  p_home_score integer,
  p_away_score integer
)
RETURNS public.matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session public.portal_sessions;
  v_match public.matches;
  v_dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  v_session := public._resolve_portal_session(p_token);

  IF p_home_score IS NULL OR p_away_score IS NULL
     OR p_home_score < 0 OR p_home_score > 99
     OR p_away_score < 0 OR p_away_score > 99 THEN
    RAISE EXCEPTION 'Scores must be whole numbers between 0 and 99.';
  END IF;

  SELECT * INTO v_match
  FROM public.matches
  WHERE match_id = p_match_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match % not found.', p_match_id;
  END IF;

  IF v_session.role <> 'ADMIN' THEN
    IF v_session.team_id IS NULL
       OR (v_match.home_team_id <> v_session.team_id AND v_match.away_team_id <> v_session.team_id) THEN
      RAISE EXCEPTION 'Not authorized to submit a result for this match.';
    END IF;

    IF v_match.match_status = 'Completed' OR v_match.is_locked OR v_match.submitted_by IS NOT NULL THEN
      RAISE EXCEPTION 'Match result is permanently locked. Contact an admin for overrides.';
    END IF;

    IF v_match.match_date > v_dhaka_today THEN
      RAISE EXCEPTION 'Match is not yet open for submission (% Asia/Dhaka).', v_match.match_date;
    END IF;

    IF v_match.match_status NOT IN ('Live', 'Upcoming') THEN
      RAISE EXCEPTION 'Match is not open for score submission.';
    END IF;
  END IF;

  UPDATE public.matches
  SET home_score = p_home_score,
      away_score = p_away_score,
      match_status = 'Completed',
      is_locked = true,
      submitted_by = COALESCE(v_match.submitted_by, v_session.account_id),
      submission_date = COALESCE(v_match.submission_date, v_dhaka_today),
      updated_by = v_session.account_id,
      updated_at = now()
  WHERE match_id = p_match_id
  RETURNING * INTO v_match;

  RETURN v_match;
END;
$$;

-- 9. RPC: rpc_admin_set_match_result (Token-verified admin override)
CREATE OR REPLACE FUNCTION public.rpc_admin_set_match_result(
  p_token text,
  p_match_id text,
  p_home_score integer,
  p_away_score integer,
  p_match_status text,
  p_lock boolean DEFAULT true
)
RETURNS public.matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session public.portal_sessions;
  v_match public.matches;
  v_dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  v_session := public._resolve_portal_session(p_token);

  IF v_session.role <> 'ADMIN' THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  IF p_match_status NOT IN ('Upcoming', 'Live', 'Completed') THEN
    RAISE EXCEPTION 'Invalid match status. Use Upcoming, Live, or Completed.';
  END IF;

  IF p_match_status = 'Completed' AND (p_home_score IS NULL OR p_away_score IS NULL) THEN
    RAISE EXCEPTION 'Completed matches require both home and away scores.';
  END IF;

  IF (p_home_score IS NOT NULL AND (p_home_score < 0 OR p_home_score > 99))
     OR (p_away_score IS NOT NULL AND (p_away_score < 0 OR p_away_score > 99)) THEN
    RAISE EXCEPTION 'Scores must be whole numbers between 0 and 99.';
  END IF;

  SELECT * INTO v_match
  FROM public.matches
  WHERE match_id = p_match_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match % not found.', p_match_id;
  END IF;

  UPDATE public.matches
  SET home_score = p_home_score,
      away_score = p_away_score,
      match_status = p_match_status,
      is_locked = CASE WHEN p_match_status = 'Completed' THEN COALESCE(p_lock, true) ELSE false END,
      submitted_by = CASE
        WHEN p_match_status = 'Completed' THEN COALESCE(v_match.submitted_by, v_session.account_id)
        ELSE v_match.submitted_by
      END,
      submission_date = CASE
        WHEN p_match_status = 'Completed' THEN COALESCE(v_match.submission_date, v_dhaka_today)
        ELSE v_match.submission_date
      END,
      updated_by = v_session.account_id,
      updated_at = now()
  WHERE match_id = p_match_id
  RETURNING * INTO v_match;

  RETURN v_match;
END;
$$;

-- 10. Explicit EXECUTE grants
REVOKE ALL ON FUNCTION public.portal_login(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal_login(text, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.portal_logout(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal_logout(text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.auto_promote_todays_matches() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.auto_promote_todays_matches() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_submit_match_result(text, text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_submit_match_result(text, text, integer, integer) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_admin_set_match_result(text, text, integer, integer, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_set_match_result(text, text, integer, integer, text, boolean) TO anon, authenticated;

-- Operator guide (run manually in Supabase SQL Editor with strong unique PINs):
-- INSERT INTO public.portal_accounts (account_id, role, team_id, pin_hash)
-- VALUES ('admin-main', 'ADMIN', NULL, crypt('<SET_STRONG_ADMIN_PIN>', gen_salt('bf')));
--
-- INSERT INTO public.portal_accounts (account_id, role, team_id, pin_hash)
-- VALUES ('team-tm-01', 'TEAM', 'TM-01', crypt('<SET_STRONG_TEAM_PIN>', gen_salt('bf')));
