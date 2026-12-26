-- =============================================================================
-- PitchPulse OS — Efootball Super League Season 2
-- COMPLETE ONE-SHOT SUPABASE SETUP SQL (Idempotent / Safe to Re-Run)
-- Includes: Tables, Indexes, RLS Policies, Triggers, UID+PIN Auth RPCs,
--           Admin/Team Match RPCs, Storage Bucket, Realtime, & Seed Data.
-- Timezone standard: Asia/Dhaka (UTC+6)
-- =============================================================================

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Core Tournament Tables
CREATE TABLE IF NOT EXISTS public.teams (
  team_id text PRIMARY KEY,
  club_name text NOT NULL,
  player_name text NOT NULL,
  efootball_user_id text NOT NULL DEFAULT '',
  club_initials text NOT NULL DEFAULT 'FC',
  club_color text NOT NULL DEFAULT '#00F0FF',
  club_accent text NOT NULL DEFAULT '#F5B700',
  club_photo_url text NOT NULL DEFAULT '',
  player_photo_url text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  owner_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.matches (
  match_id text PRIMARY KEY,
  stage text NOT NULL DEFAULT 'LEAGUE' CHECK (stage IN ('LEAGUE', 'SEMI_FINAL', 'FINAL')),
  round_number integer NOT NULL DEFAULT 1,
  match_date date NOT NULL,
  match_time text NOT NULL DEFAULT '21:00',
  home_team_id text NOT NULL REFERENCES public.teams(team_id) ON DELETE CASCADE,
  away_team_id text NOT NULL REFERENCES public.teams(team_id) ON DELETE CASCADE,
  home_score integer CHECK (home_score IS NULL OR (home_score >= 0 AND home_score <= 99)),
  away_score integer CHECK (away_score IS NULL OR (away_score >= 0 AND away_score <= 99)),
  match_status text NOT NULL DEFAULT 'Upcoming' CHECK (match_status IN ('Upcoming', 'Live', 'Completed')),
  is_locked boolean NOT NULL DEFAULT false,
  submitted_by text,
  submission_date date,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT matches_different_teams CHECK (home_team_id <> away_team_id),
  CONSTRAINT matches_completed_scores_present CHECK (
    match_status <> 'Completed' OR (home_score IS NOT NULL AND away_score IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_matches_date ON public.matches (match_date);
CREATE INDEX IF NOT EXISTS idx_matches_status ON public.matches (match_status);
CREATE INDEX IF NOT EXISTS idx_matches_teams ON public.matches (home_team_id, away_team_id);

CREATE TABLE IF NOT EXISTS public.settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  tournament_name text NOT NULL DEFAULT 'Efootball Super League Season 2',
  season_label text NOT NULL DEFAULT 'Season 2',
  tournament_format text NOT NULL DEFAULT 'KNOCKOUT' CHECK (tournament_format IN ('LEAGUE_ONLY', 'KNOCKOUT')),
  tournament_status text NOT NULL DEFAULT 'ACTIVE' CHECK (tournament_status IN ('REGISTRATION', 'ACTIVE', 'COMPLETED')),
  final_match_id text REFERENCES public.matches(match_id) ON DELETE SET NULL,
  registration_opens_at timestamptz NOT NULL DEFAULT '2026-12-07T07:00:00+06:00',
  gift_note text NOT NULL DEFAULT 'League Champion receives an exciting championship gift presented by Tournament Admin Md. Julhash Uddin.',
  admin_name text NOT NULL DEFAULT 'Md. Julhash Uddin',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rules (
  id serial PRIMARY KEY,
  display_order integer NOT NULL,
  category text NOT NULL DEFAULT 'General',
  title text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'ENABLED' CHECK (status IN ('ENABLED', 'DISABLED'))
);

CREATE TABLE IF NOT EXISTS public.hall_of_fame (
  id serial PRIMARY KEY,
  season_label text NOT NULL,
  club_name text NOT NULL,
  player_name text NOT NULL,
  runner_up_club text NOT NULL DEFAULT '',
  runner_up_player text NOT NULL DEFAULT '',
  photo_url text NOT NULL DEFAULT '',
  scoreline text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('ADMIN', 'TEAM')),
  team_id text REFERENCES public.teams(team_id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_profiles_team ON public.user_profiles (team_id);

-- 3. UID + PIN Portal Auth Tables (bcrypt PIN hashes + SHA-256 session hashes)
CREATE TABLE IF NOT EXISTS public.portal_accounts (
  account_id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('ADMIN', 'TEAM')),
  team_id text REFERENCES public.teams(team_id) ON DELETE SET NULL,
  pin_hash text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portal_accounts_team_required CHECK (role <> 'TEAM' OR team_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.portal_sessions (
  session_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id text NOT NULL REFERENCES public.portal_accounts(account_id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('ADMIN', 'TEAM')),
  team_id text REFERENCES public.teams(team_id) ON DELETE SET NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_sessions_lookup
  ON public.portal_sessions (token_hash)
  WHERE revoked_at IS NULL;

-- 4. Enable Row-Level Security (RLS) on ALL tables
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hall_of_fame ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_sessions ENABLE ROW LEVEL SECURITY;

-- Lock private auth tables completely
REVOKE ALL ON public.portal_accounts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.portal_sessions FROM PUBLIC, anon, authenticated;

-- Lock direct table writes on teams, matches, and settings for anon / authenticated
-- (All writes go securely through the RPC functions below.)
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.teams FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.matches FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.settings FROM anon, authenticated;

-- 5. Supabase Auth Role Helpers (kept for optional Supabase Auth compatibility)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE user_id = auth.uid() AND role = 'ADMIN'
  );
$$;

CREATE OR REPLACE FUNCTION public.my_team_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT up.team_id FROM public.user_profiles up
  WHERE up.user_id = auth.uid()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.my_team_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.my_team_id() TO anon, authenticated;

-- Guard immutable columns on teams for non-admins
CREATE OR REPLACE FUNCTION public.protect_team_admin_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    IF NEW.team_id IS DISTINCT FROM OLD.team_id
       OR NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id
       OR NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'Only admins can change team_id, owner_user_id, or status.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_team_admin_fields ON public.teams;
CREATE TRIGGER trg_protect_team_admin_fields
  BEFORE UPDATE ON public.teams
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_team_admin_fields();

-- 6. Public Read RLS Policies
DROP POLICY IF EXISTS "teams_read_all" ON public.teams;
DROP POLICY IF EXISTS "matches_read_all" ON public.matches;
DROP POLICY IF EXISTS "settings_read_all" ON public.settings;
DROP POLICY IF EXISTS "rules_read_all" ON public.rules;
DROP POLICY IF EXISTS "hof_read_all" ON public.hall_of_fame;
DROP POLICY IF EXISTS "user_profiles_read_self_or_admin" ON public.user_profiles;

DROP POLICY IF EXISTS "teams_admin_all" ON public.teams;
DROP POLICY IF EXISTS "teams_admin_write" ON public.teams;
DROP POLICY IF EXISTS "matches_admin_all" ON public.matches;
DROP POLICY IF EXISTS "matches_admin_write" ON public.matches;
DROP POLICY IF EXISTS "settings_admin_all" ON public.settings;
DROP POLICY IF EXISTS "settings_admin_write" ON public.settings;
DROP POLICY IF EXISTS "rules_admin_all" ON public.rules;
DROP POLICY IF EXISTS "rules_admin_write" ON public.rules;
DROP POLICY IF EXISTS "hof_admin_all" ON public.hall_of_fame;
DROP POLICY IF EXISTS "hof_admin_write" ON public.hall_of_fame;
DROP POLICY IF EXISTS "user_profiles_admin_all" ON public.user_profiles;
DROP POLICY IF EXISTS "teams_owner_update" ON public.teams;

CREATE POLICY "teams_read_all" ON public.teams FOR SELECT USING (true);
CREATE POLICY "matches_read_all" ON public.matches FOR SELECT USING (true);
CREATE POLICY "settings_read_all" ON public.settings FOR SELECT USING (true);
CREATE POLICY "rules_read_all" ON public.rules FOR SELECT USING (true);
CREATE POLICY "hof_read_all" ON public.hall_of_fame FOR SELECT USING (true);
CREATE POLICY "user_profiles_read_self_or_admin" ON public.user_profiles
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "rules_admin_all" ON public.rules
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "hof_admin_all" ON public.hall_of_fame
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "user_profiles_admin_all" ON public.user_profiles
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 7. Internal Session Resolver (NEVER granted to anon/authenticated)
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

-- 8. Portal Auth RPCs: Login / Logout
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
    RAISE EXCEPTION 'Account UID and PIN are required.';
  END IF;

  SELECT * INTO v_account
  FROM public.portal_accounts
  WHERE account_id = trim(p_account_id)
  FOR UPDATE;

  IF NOT FOUND OR NOT v_account.is_active THEN
    RAISE EXCEPTION 'Invalid UID or PIN.';
  END IF;

  IF v_account.locked_until IS NOT NULL AND v_account.locked_until > now() THEN
    RAISE EXCEPTION 'Account temporarily locked after repeated failed attempts. Try again later.';
  END IF;

  IF crypt(p_pin, v_account.pin_hash) <> v_account.pin_hash THEN
    v_attempts := v_account.failed_attempts + 1;
    UPDATE public.portal_accounts
    SET failed_attempts = v_attempts,
        locked_until = CASE WHEN v_attempts >= 5 THEN now() + interval '15 minutes' ELSE NULL END,
        updated_at = now()
    WHERE account_id = v_account.account_id;
    RAISE EXCEPTION 'Invalid UID or PIN.';
  END IF;

  UPDATE public.portal_accounts
  SET failed_attempts = 0, locked_until = NULL, updated_at = now()
  WHERE account_id = v_account.account_id;

  v_raw_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');

  INSERT INTO public.portal_sessions (account_id, role, team_id, token_hash, expires_at)
  VALUES (v_account.account_id, v_account.role, v_account.team_id, v_token_hash, v_expires_at);

  DELETE FROM public.portal_sessions WHERE expires_at < now() - interval '1 day';

  RETURN jsonb_build_object(
    'token', v_raw_token,
    'account_id', v_account.account_id,
    'role', v_account.role,
    'team_id', v_account.team_id,
    'expires_at', v_expires_at
  );
END;
$$;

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
  WHERE token_hash = v_token_hash AND revoked_at IS NULL;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows > 0;
END;
$$;

-- 9. Match & Tournament RPCs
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

CREATE OR REPLACE FUNCTION public.submit_team_match_result(
  p_match_id text,
  p_home_score integer,
  p_away_score integer
)
RETURNS public.matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean;
  v_my_team text;
  v_match public.matches;
  v_dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
  v_owns_home boolean := false;
  v_owns_away boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to submit match results.';
  END IF;

  IF p_home_score IS NULL OR p_away_score IS NULL
     OR p_home_score < 0 OR p_home_score > 99
     OR p_away_score < 0 OR p_away_score > 99 THEN
    RAISE EXCEPTION 'Scores must be whole numbers between 0 and 99.';
  END IF;

  SELECT * INTO v_match FROM public.matches WHERE match_id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match % not found.', p_match_id;
  END IF;

  v_is_admin := public.is_admin();
  v_my_team := public.my_team_id();

  IF NOT v_is_admin THEN
    SELECT EXISTS (
      SELECT 1 FROM public.teams
      WHERE team_id = v_match.home_team_id AND (owner_user_id = v_uid OR team_id = v_my_team)
    ) INTO v_owns_home;

    SELECT EXISTS (
      SELECT 1 FROM public.teams
      WHERE team_id = v_match.away_team_id AND (owner_user_id = v_uid OR team_id = v_my_team)
    ) INTO v_owns_away;

    IF NOT v_owns_home AND NOT v_owns_away THEN
      RAISE EXCEPTION 'Only participating team managers can submit a result for this match.';
    END IF;
    IF v_match.match_status = 'Completed' OR v_match.is_locked OR v_match.submitted_by IS NOT NULL THEN
      RAISE EXCEPTION 'Match result is already locked. Contact a Tournament Admin for overrides.';
    END IF;
    IF v_match.match_date > v_dhaka_today THEN
      RAISE EXCEPTION 'This match is not yet open for submission (% Asia/Dhaka).', v_match.match_date;
    END IF;
  END IF;

  UPDATE public.matches
  SET home_score = p_home_score,
      away_score = p_away_score,
      match_status = 'Completed',
      is_locked = true,
      submitted_by = COALESCE(v_match.submitted_by, v_uid::text),
      submission_date = COALESCE(v_match.submission_date, v_dhaka_today),
      updated_by = v_uid::text,
      updated_at = now()
  WHERE match_id = p_match_id
  RETURNING * INTO v_match;

  RETURN v_match;
END;
$$;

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

  SELECT * INTO v_match FROM public.matches WHERE match_id = p_match_id FOR UPDATE;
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
    RAISE EXCEPTION 'Invalid match status.';
  END IF;

  IF p_match_status = 'Completed' AND (p_home_score IS NULL OR p_away_score IS NULL) THEN
    RAISE EXCEPTION 'Completed matches require both home and away scores.';
  END IF;

  IF (p_home_score IS NOT NULL AND (p_home_score < 0 OR p_home_score > 99))
     OR (p_away_score IS NOT NULL AND (p_away_score < 0 OR p_away_score > 99)) THEN
    RAISE EXCEPTION 'Scores must be between 0 and 99.';
  END IF;

  SELECT * INTO v_match FROM public.matches WHERE match_id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match % not found.', p_match_id;
  END IF;

  UPDATE public.matches
  SET home_score = p_home_score,
      away_score = p_away_score,
      match_status = p_match_status,
      is_locked = CASE WHEN p_match_status = 'Completed' THEN COALESCE(p_lock, true) ELSE false END,
      submitted_by = CASE WHEN p_match_status = 'Completed' THEN COALESCE(v_match.submitted_by, v_session.account_id) ELSE v_match.submitted_by END,
      submission_date = CASE WHEN p_match_status = 'Completed' THEN COALESCE(v_match.submission_date, v_dhaka_today) ELSE v_match.submission_date END,
      updated_by = v_session.account_id,
      updated_at = now()
  WHERE match_id = p_match_id
  RETURNING * INTO v_match;

  RETURN v_match;
END;
$$;

-- 10. Explicit EXECUTE Grants
REVOKE ALL ON FUNCTION public.submit_team_match_result(text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_team_match_result(text, integer, integer) TO authenticated;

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

-- 11. Storage Bucket & Realtime Publication
INSERT INTO storage.buckets (id, name, public)
VALUES ('pitchpulse-media', 'pitchpulse-media', true)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'matches'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.matches;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'teams'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.teams;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'settings'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.settings;
  END IF;
END;
$$;

-- 12. Idempotent Seed Data (Settings, 8 Teams, 6 Bangla Rules, Hall of Fame, Opening Fixtures)
INSERT INTO public.settings (
  id, tournament_name, season_label, tournament_format, tournament_status,
  final_match_id, registration_opens_at, gift_note, admin_name
)
VALUES (
  1,
  'Efootball Super League Season 2',
  'Season 2',
  'KNOCKOUT',
  'ACTIVE',
  NULL,
  '2026-12-07T07:00:00+06:00',
  'League Champion receives an exciting championship gift presented by Tournament Admin Md. Julhash Uddin.',
  'Md. Julhash Uddin'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.teams (
  team_id, club_name, player_name, efootball_user_id, club_initials, club_color, club_accent, status
)
VALUES
  ('TM-01', 'Dhaka Dynamos FC', 'Md. Julhash Uddin', 'ASDF-982-4410', 'DD', '#00F0FF', '#F5B700', 'ACTIVE'),
  ('TM-02', 'Chattogram Mariners', 'Tanvir Ahmed', 'CHTG-412-9083', 'CM', '#38BDF8', '#F8FAFC', 'ACTIVE'),
  ('TM-03', 'Sylhet Strikers SC', 'Rakibul Hasan', 'SYLT-773-2201', 'SS', '#10B981', '#F5B700', 'ACTIVE'),
  ('TM-04', 'Rajshahi Royals', 'Mehedi Karim', 'RAJS-509-6634', 'RR', '#F5B700', '#0B1120', 'ACTIVE'),
  ('TM-05', 'Khulna Titans XI', 'Naimur Rahman', 'KHLN-318-7749', 'KT', '#F43F5E', '#F8FAFC', 'ACTIVE'),
  ('TM-06', 'Barishal Vanguard', 'Sabbir Hossain', 'BRSL-640-1152', 'BV', '#818CF8', '#00F0FF', 'ACTIVE'),
  ('TM-07', 'Rangpur Wolves', 'Ariful Islam', 'RNGP-824-5520', 'RW', '#FB923C', '#F8FAFC', 'ACTIVE'),
  ('TM-08', 'Cumilla Gladiators', 'Farhan Chowdhury', 'CMLG-291-8843', 'CG', '#2DD4BF', '#F5B700', 'ACTIVE')
ON CONFLICT (team_id) DO NOTHING;

INSERT INTO public.rules (display_order, category, title, body, status)
SELECT v.display_order, v.category, v.title, v.body, v.status
FROM (VALUES
  (1, 'Registration', 'রেজিস্ট্রেশন ও দল নিবন্ধন (Free Entry)', 'এই টুর্নামেন্টে কোনো এন্ট্রি ফি নেই (NO ENTRY FEE)। প্রতিটি প্লেয়ারকে অবশ্যই সঠিক Player Name, Club Name, eFootball User ID এবং পরিষ্কার প্রোফাইল ছবি প্রদান করতে হবে। ভুয়া তথ্য বা ডুপ্লিকেট একাউন্ট ব্যবহার করলে সরাসরি বাতিল করা হবে।', 'ENABLED'),
  (2, 'Format', 'ডাবল রাউন্ড-রবিন ফরম্যাট (Double Round-Robin)', 'লিগ পর্বে প্রতিটি টিম অন্য প্রতিটি টিমের সাথে দুইবার (Home & Away) খেলবে। পয়েন্ট হিসাব: জয় = ৩ পয়েন্ট, ড্র = ১ পয়েন্ট, পরাজয় = ০ পয়েন্ট। সমান পয়েন্ট হলে ক্রমানুসারে Goal Difference (GD), Goals For (GF), এবং Club Name বিবেচনা করা হবে।', 'ENABLED'),
  (3, 'Match Settings', 'অফিশিয়াল ম্যাচ সেটিংস (Match Settings)', E'প্রতিটি ম্যাচের জন্য নির্ধারিত সেটিংস অবশ্যই মেনে চলতে হবে:\n• Match Time: 8 Min\n• Injuries: Off\n• Extra Time: Off (লিগ পর্বে) | Penalty: Off\n• Condition: Normal', 'ENABLED'),
  (4, 'Network', 'নেটওয়ার্ক ও ডিসকানেকশন নিয়ম (Disconnection Policy)', 'ম্যাচ চলাকালীন সংযোগ বিচ্ছিন্ন হলে প্রতিটি টিম স্কোর যাই হোক না কেন সর্বোচ্চ ১টি অতিরিক্ত সুযোগ (1 Extra Chance) পাবে। পুনরায় ডিসকানেক্ট হলে প্রতিপক্ষকে ১-০ গোলে ডিফল্ট বিজয়ী ঘোষণা করা হবে। ইচ্ছাকৃত Rage Quit করলে সরাসরি পরাজয় হিসেবে গণ্য হবে।', 'ENABLED'),
  (5, 'Submission', 'সময়নিষ্ঠা ও স্কোর সাবমিশন (Score Lock & Proof)', 'নির্ধারিত Asia/Dhaka সময়ে ম্যাচ শুরু করতে হবে। ম্যাচ শেষ হওয়ার পর স্পষ্ট স্ক্রিনশট প্রমাণ রেখে My Team ড্যাশবোর্ড থেকে স্কোর (0-99) সাবমিট করুন। সাবমিট করার পর স্কোরটি স্থায়ীভাবে লক হয়ে যাবে; কোনো ভুল হলে কেবলমাত্র টুর্নামেন্ট অ্যাডমিন তা সংশোধন করতে পারবেন।', 'ENABLED'),
  (6, 'Fair Play', 'ফেয়ার প্লে ও শৃঙ্খলা (Fair Play & Admin Authority)', 'ব্যাক-পাসিং, সময় নষ্ট করা, গেম গ্লিচ/বাগ ব্যবহার, বা অশালীন ভাষা সম্পূর্ণ নিষিদ্ধ। টুর্নামেন্টের যেকোনো বিতর্ক, নিয়ম লঙ্ঘন বা নকআউট সিডিং বিষয়ে টুর্নামেন্ট অ্যাডমিন (Md. Julhash Uddin)-এর সিদ্ধান্তই চূড়ান্ত।', 'ENABLED')
) AS v(display_order, category, title, body, status)
WHERE NOT EXISTS (SELECT 1 FROM public.rules);

INSERT INTO public.hall_of_fame (
  season_label, club_name, player_name, runner_up_club, runner_up_player, photo_url, scoreline, notes
)
SELECT v.season_label, v.club_name, v.player_name, v.runner_up_club, v.runner_up_player, v.photo_url, v.scoreline, v.notes
FROM (VALUES
  ('Season 1', 'Dhaka Dynamos FC', 'Md. Julhash Uddin', 'Sylhet Strikers SC', 'Rakibul Hasan', '/src/assets/images/hall_of_fame_champion_1798265465306.jpg', '3 - 2', 'Inaugural Master League champion after an unbeaten final stretch and dramatic 88th-minute winner.'),
  ('Season 1 · Golden Boot', 'Rajshahi Royals', 'Mehedi Karim', 'Chattogram Mariners', 'Tanvir Ahmed', '', '34 Goals', 'Top scorer award across 14 Double Round-Robin league fixtures.')
) AS v(season_label, club_name, player_name, runner_up_club, runner_up_player, photo_url, scoreline, notes)
WHERE NOT EXISTS (SELECT 1 FROM public.hall_of_fame);

WITH d AS (
  SELECT (now() AT TIME ZONE 'Asia/Dhaka')::date AS today
)
INSERT INTO public.matches (
  match_id, stage, round_number, match_date, match_time,
  home_team_id, away_team_id, home_score, away_score,
  match_status, is_locked, submitted_by, submission_date, updated_by
)
SELECT * FROM (
  SELECT 'M-001', 'LEAGUE', 1, (SELECT today - 1 FROM d), '20:00', 'TM-01', 'TM-02', 3, 1, 'Completed', true, 'seed', (SELECT today - 1 FROM d), 'seed'
  UNION ALL SELECT 'M-002', 'LEAGUE', 1, (SELECT today - 1 FROM d), '20:45', 'TM-03', 'TM-04', 2, 2, 'Completed', true, 'seed', (SELECT today - 1 FROM d), 'seed'
  UNION ALL SELECT 'M-003', 'LEAGUE', 1, (SELECT today - 1 FROM d), '21:30', 'TM-05', 'TM-06', 1, 2, 'Completed', true, 'seed', (SELECT today - 1 FROM d), 'seed'
  UNION ALL SELECT 'M-004', 'LEAGUE', 1, (SELECT today - 1 FROM d), '22:15', 'TM-07', 'TM-08', 0, 1, 'Completed', true, 'seed', (SELECT today - 1 FROM d), 'seed'
  UNION ALL SELECT 'M-005', 'LEAGUE', 2, (SELECT today FROM d), '20:00', 'TM-01', 'TM-03', 1, 0, 'Live', false, NULL, NULL, 'seed'
  UNION ALL SELECT 'M-006', 'LEAGUE', 2, (SELECT today FROM d), '20:45', 'TM-02', 'TM-04', 2, 1, 'Live', false, NULL, NULL, 'seed'
  UNION ALL SELECT 'M-007', 'LEAGUE', 2, (SELECT today FROM d), '21:30', 'TM-05', 'TM-07', NULL, NULL, 'Upcoming', false, NULL, NULL, 'seed'
  UNION ALL SELECT 'M-008', 'LEAGUE', 2, (SELECT today FROM d), '22:15', 'TM-06', 'TM-08', NULL, NULL, 'Upcoming', false, NULL, NULL, 'seed'
  UNION ALL SELECT 'M-009', 'LEAGUE', 3, (SELECT today + 1 FROM d), '20:00', 'TM-01', 'TM-04', NULL, NULL, 'Upcoming', false, NULL, NULL, 'seed'
  UNION ALL SELECT 'M-010', 'LEAGUE', 3, (SELECT today + 1 FROM d), '20:45', 'TM-02', 'TM-03', NULL, NULL, 'Upcoming', false, NULL, NULL, 'seed'
  UNION ALL SELECT 'M-011', 'LEAGUE', 3, (SELECT today + 1 FROM d), '21:30', 'TM-05', 'TM-08', NULL, NULL, 'Upcoming', false, NULL, NULL, 'seed'
  UNION ALL SELECT 'M-012', 'LEAGUE', 3, (SELECT today + 1 FROM d), '22:15', 'TM-06', 'TM-07', NULL, NULL, 'Upcoming', false, NULL, NULL, 'seed'
) s
ON CONFLICT (match_id) DO NOTHING;

-- =============================================================================
-- FINAL STEP: Run these 2 lines separately with YOUR OWN secret PINs:
-- =============================================================================
-- INSERT INTO public.portal_accounts (account_id, role, team_id, pin_hash)
-- VALUES ('admin-main', 'ADMIN', NULL, crypt('CHANGE_ADMIN_PIN', gen_salt('bf')))
-- ON CONFLICT (account_id) DO UPDATE SET pin_hash = EXCLUDED.pin_hash;
--
-- INSERT INTO public.portal_accounts (account_id, role, team_id, pin_hash)
-- VALUES ('TM-01', 'TEAM', 'TM-01', crypt('CHANGE_TEAM_PIN', gen_salt('bf')))
-- ON CONFLICT (account_id) DO UPDATE SET pin_hash = EXCLUDED.pin_hash;
