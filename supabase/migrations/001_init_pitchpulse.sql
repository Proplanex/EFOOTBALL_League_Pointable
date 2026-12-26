-- PitchPulse OS — Efootball Super League Season 2
-- Migration 001: Complete Supabase Schema, Auth RLS Policies & Team Match Result RPC
-- Timezone standard: Asia/Dhaka (UTC+6)

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Tables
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
  match_date date NOT NULL, -- Normalized YYYY-MM-DD (Asia/Dhaka)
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
  gift_note text NOT NULL DEFAULT 'League Champion receives an exciting championship gift from Tournament Admin Md. Julhash Uddin.',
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

-- 3. SECURITY DEFINER Role & Ownership Helpers
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_profiles
    WHERE user_id = auth.uid()
      AND role = 'ADMIN'
  );
$$;

CREATE OR REPLACE FUNCTION public.my_team_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT up.team_id
  FROM public.user_profiles up
  WHERE up.user_id = auth.uid()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.my_team_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.my_team_id() TO anon, authenticated;

-- 4. Guard immutable team ownership columns for non-admin updates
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

-- 5. Supabase Auth RPC: Team Match Result Submission (Lock-after-submit + Asia/Dhaka gate)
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

  SELECT * INTO v_match
  FROM public.matches
  WHERE match_id = p_match_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match % not found.', p_match_id;
  END IF;

  v_is_admin := public.is_admin();
  v_my_team := public.my_team_id();

  IF NOT v_is_admin THEN
    SELECT EXISTS (
      SELECT 1 FROM public.teams
      WHERE team_id = v_match.home_team_id
        AND (owner_user_id = v_uid OR team_id = v_my_team)
    ) INTO v_owns_home;

    SELECT EXISTS (
      SELECT 1 FROM public.teams
      WHERE team_id = v_match.away_team_id
        AND (owner_user_id = v_uid OR team_id = v_my_team)
    ) INTO v_owns_away;

    IF NOT v_owns_home AND NOT v_owns_away THEN
      RAISE EXCEPTION 'Only participating team managers can submit a result for this match.';
    END IF;

    IF v_match.match_status = 'Completed' OR v_match.is_locked OR v_match.submitted_by IS NOT NULL THEN
      RAISE EXCEPTION 'Match result is already locked. Contact a Tournament Admin for overrides.';
    END IF;

    -- Validate Asia/Dhaka match-day availability
    IF v_match.match_date > v_dhaka_today THEN
      RAISE EXCEPTION 'This match is not yet available for submission (scheduled for % Asia/Dhaka).', v_match.match_date;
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
      submitted_by = COALESCE(v_match.submitted_by, v_uid::text),
      submission_date = COALESCE(v_match.submission_date, v_dhaka_today),
      updated_by = v_uid::text,
      updated_at = now()
  WHERE match_id = p_match_id
  RETURNING * INTO v_match;

  RETURN v_match;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_team_match_result(text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_team_match_result(text, integer, integer) TO authenticated;

-- 6. Enable Row-Level Security (RLS) on all tables
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hall_of_fame ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;

-- 7. Drop existing policies cleanly so script is re-runnable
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

-- Public read access for tournament catalog tables
CREATE POLICY "teams_read_all" ON public.teams
  FOR SELECT USING (true);
CREATE POLICY "matches_read_all" ON public.matches
  FOR SELECT USING (true);
CREATE POLICY "settings_read_all" ON public.settings
  FOR SELECT USING (true);
CREATE POLICY "rules_read_all" ON public.rules
  FOR SELECT USING (true);
CREATE POLICY "hof_read_all" ON public.hall_of_fame
  FOR SELECT USING (true);

-- user_profiles: read restricted to self or admin
CREATE POLICY "user_profiles_read_self_or_admin" ON public.user_profiles
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

-- Full ALL write access strictly for admins
CREATE POLICY "teams_admin_all" ON public.teams
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "matches_admin_all" ON public.matches
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "settings_admin_all" ON public.settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "rules_admin_all" ON public.rules
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "hof_admin_all" ON public.hall_of_fame
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "user_profiles_admin_all" ON public.user_profiles
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Team-owner self-service UPDATE on their own teams row (trigger guards admin-only columns)
CREATE POLICY "teams_owner_update" ON public.teams
  FOR UPDATE
  USING (owner_user_id = auth.uid() OR team_id = public.my_team_id())
  WITH CHECK (owner_user_id = auth.uid() OR team_id = public.my_team_id());

-- 8. Storage bucket for Hall of Fame & Club Photos
INSERT INTO storage.buckets (id, name, public)
VALUES ('pitchpulse-media', 'pitchpulse-media', true)
ON CONFLICT (id) DO NOTHING;

-- 9. Realtime publications (idempotent check)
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
END;
$$;
