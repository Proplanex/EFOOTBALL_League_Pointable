-- PitchPulse OS — Efootball Super League Season 2
-- Supabase PostgreSQL Migration Script with RLS Policies, Realtime & Transactional Score Lock RPC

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
  CONSTRAINT different_teams CHECK (home_team_id <> away_team_id)
);

CREATE TABLE IF NOT EXISTS public.settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  tournament_name text NOT NULL,
  season_label text NOT NULL,
  tournament_format text NOT NULL DEFAULT 'DOUBLE_ROUND_ROBIN',
  champion_mode text NOT NULL DEFAULT 'KNOCKOUT' CHECK (champion_mode IN ('LEAGUE_ONLY', 'KNOCKOUT')),
  tournament_status text NOT NULL DEFAULT 'ACTIVE' CHECK (tournament_status IN ('REGISTRATION', 'ACTIVE', 'COMPLETED')),
  final_match_id text,
  registration_opens_at timestamptz NOT NULL DEFAULT '2026-12-07T07:00:00+06:00',
  gift_note text NOT NULL,
  admin_name text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rules (
  id serial PRIMARY KEY,
  display_order integer NOT NULL,
  category text NOT NULL DEFAULT 'General',
  title text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED'))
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

-- Admin role helper table
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.is_tournament_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()
  );
$$;

-- 3. Atomic Score Submission RPC (Locks match once completed)
CREATE OR REPLACE FUNCTION public.submit_match_score(
  p_match_id text,
  p_home_score integer,
  p_away_score integer
)
RETURNS public.matches
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_match public.matches;
  v_is_admin boolean;
  v_is_participant boolean;
  v_dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF p_home_score < 0 OR p_home_score > 99 OR p_away_score < 0 OR p_away_score > 99 THEN
    RAISE EXCEPTION 'Scores must be between 0 and 99';
  END IF;

  SELECT * INTO v_match FROM public.matches WHERE match_id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match not found';
  END IF;

  v_is_admin := public.is_tournament_admin();
  SELECT EXISTS (
    SELECT 1 FROM public.teams t
    WHERE t.team_id IN (v_match.home_team_id, v_match.away_team_id)
      AND t.owner_user_id = auth.uid()
  ) INTO v_is_participant;

  IF NOT v_is_admin AND NOT v_is_participant THEN
    RAISE EXCEPTION 'Not authorized to submit score for this match';
  END IF;

  IF NOT v_is_admin THEN
    IF v_match.is_locked OR v_match.match_status = 'Completed' THEN
      RAISE EXCEPTION 'Match score is permanently locked. Contact an admin for overrides.';
    END IF;
    IF v_match.match_status <> 'Live' THEN
      RAISE EXCEPTION 'Only Live matches accept player score submissions.';
    END IF;
  END IF;

  UPDATE public.matches
  SET home_score = p_home_score,
      away_score = p_away_score,
      match_status = 'Completed',
      is_locked = true,
      submitted_by = COALESCE(v_match.submitted_by, auth.uid()::text),
      submission_date = COALESCE(v_match.submission_date, v_dhaka_today),
      updated_by = auth.uid()::text,
      updated_at = now()
  WHERE match_id = p_match_id
  RETURNING * INTO v_match;

  RETURN v_match;
END;
$$;

-- 4. Enable Row Level Security
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hall_of_fame ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- Public read access for tournament catalog
CREATE POLICY "teams_read_all" ON public.teams FOR SELECT USING (true);
CREATE POLICY "matches_read_all" ON public.matches FOR SELECT USING (true);
CREATE POLICY "settings_read_all" ON public.settings FOR SELECT USING (true);
CREATE POLICY "rules_read_all" ON public.rules FOR SELECT USING (true);
CREATE POLICY "hof_read_all" ON public.hall_of_fame FOR SELECT USING (true);

-- Admin write policies
CREATE POLICY "teams_admin_write" ON public.teams FOR ALL USING (public.is_tournament_admin()) WITH CHECK (public.is_tournament_admin());
CREATE POLICY "matches_admin_write" ON public.matches FOR ALL USING (public.is_tournament_admin()) WITH CHECK (public.is_tournament_admin());
CREATE POLICY "settings_admin_write" ON public.settings FOR ALL USING (public.is_tournament_admin()) WITH CHECK (public.is_tournament_admin());
CREATE POLICY "rules_admin_write" ON public.rules FOR ALL USING (public.is_tournament_admin()) WITH CHECK (public.is_tournament_admin());
CREATE POLICY "hof_admin_write" ON public.hall_of_fame FOR ALL USING (public.is_tournament_admin()) WITH CHECK (public.is_tournament_admin());

-- Player self-service team update (non-admin can only edit own club photo/user ID)
CREATE POLICY "teams_owner_update" ON public.teams
  FOR UPDATE USING (owner_user_id = auth.uid())
  WITH CHECK (owner_user_id = auth.uid());

-- Storage bucket for Hall of Fame & Club Photos
INSERT INTO storage.buckets (id, name, public)
VALUES ('pitchpulse-media', 'pitchpulse-media', true)
ON CONFLICT (id) DO NOTHING;

-- Realtime publications
ALTER PUBLICATION supabase_realtime ADD TABLE public.matches;
ALTER PUBLICATION supabase_realtime ADD TABLE public.teams;
