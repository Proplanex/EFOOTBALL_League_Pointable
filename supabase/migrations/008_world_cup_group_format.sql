-- eFootball Hub — Migration 008: World Cup Group Format (GROUP_KNOCKOUT)
-- Adds group support to teams, matches, and settings, plus World Cup draw & knockout RPCs.
-- Supports 2, 4, or 8 Groups (Top 1 or Top 2 advancing) with automatic crossover seeding:
--   2 groups × Top 2 = Semi-Finals (A1 vs B2, B1 vs A2) -> Final
--   4 groups × Top 2 = Quarter-Finals (A1 vs B2, C1 vs D2, B1 vs A2, D1 vs C2) -> Semi-Finals -> Final
--   8 groups × Top 2 = Round of 16 -> Quarter-Finals -> Semi-Finals -> Final
-- Run AFTER 001–007 in Supabase SQL Editor. Idempotent & safe to re-run.

-- 1. Extend tables (non-destructive)
ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS group_name text NOT NULL DEFAULT '';

ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS group_name text NOT NULL DEFAULT '';

ALTER TABLE public.settings
  ADD COLUMN IF NOT EXISTS group_count integer NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS advance_per_group integer NOT NULL DEFAULT 2;

-- 2. Safely relax & update CHECK constraints to allow GROUP_KNOCKOUT and multi-round knockouts
ALTER TABLE public.matches DROP CONSTRAINT IF EXISTS matches_stage_check;
ALTER TABLE public.matches
  ADD CONSTRAINT matches_stage_check
  CHECK (stage IN ('LEAGUE', 'GROUP', 'ROUND_OF_16', 'QUARTER_FINAL', 'SEMI_FINAL', 'FINAL'));

ALTER TABLE public.settings DROP CONSTRAINT IF EXISTS settings_tournament_format_check;
ALTER TABLE public.settings
  ADD CONSTRAINT settings_tournament_format_check
  CHECK (tournament_format IN ('LEAGUE_ONLY', 'KNOCKOUT', 'GROUP_KNOCKOUT'));

ALTER TABLE public.settings DROP CONSTRAINT IF EXISTS settings_group_count_check;
ALTER TABLE public.settings
  ADD CONSTRAINT settings_group_count_check
  CHECK (group_count IN (2, 4, 8));

ALTER TABLE public.settings DROP CONSTRAINT IF EXISTS settings_advance_per_group_check;
ALTER TABLE public.settings
  ADD CONSTRAINT settings_advance_per_group_check
  CHECK (advance_per_group IN (1, 2));

CREATE INDEX IF NOT EXISTS idx_teams_group ON public.teams (group_name);
CREATE INDEX IF NOT EXISTS idx_matches_stage_group ON public.matches (stage, group_name);

-- 3. Admin RPC: Bulk assign teams to World Cup groups (A, B, C, ...)
CREATE OR REPLACE FUNCTION public.rpc_admin_set_team_groups(
  p_token text,
  p_assignments jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_item jsonb;
  v_team_id text;
  v_group text;
  v_count integer := 0;
BEGIN
  PERFORM public._require_admin_session(p_token);

  IF p_assignments IS NULL OR jsonb_typeof(p_assignments) <> 'array' THEN
    RAISE EXCEPTION 'Assignments must be a JSON array.';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_assignments)
  LOOP
    v_team_id := trim(COALESCE(v_item->>'team_id', ''));
    v_group := upper(trim(COALESCE(v_item->>'group_name', '')));
    IF v_team_id = '' THEN
      CONTINUE;
    END IF;
    IF v_group <> '' AND v_group NOT IN ('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H') THEN
      RAISE EXCEPTION 'Invalid group name "%". Use A through H or empty.', v_group;
    END IF;

    UPDATE public.teams
    SET group_name = v_group
    WHERE team_id = v_team_id;

    IF FOUND THEN
      v_count := v_count + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('updated_count', v_count);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_set_team_groups(text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_set_team_groups(text, jsonb) TO anon, authenticated;

-- 4. Update rpc_admin_upsert_match to support GROUP, ROUND_OF_16, QUARTER_FINAL & group_name
DROP FUNCTION IF EXISTS public.rpc_admin_upsert_match(
  text, text, text, integer, date, text, text, text, integer, integer, text, text, boolean
);
DROP FUNCTION IF EXISTS public.rpc_admin_upsert_match(
  text, text, text, integer, date, text, text, text, integer, integer, text, text, boolean, text
);

CREATE OR REPLACE FUNCTION public.rpc_admin_upsert_match(
  p_token text,
  p_match_id text DEFAULT NULL,
  p_stage text DEFAULT 'LEAGUE',
  p_round_number integer DEFAULT 1,
  p_match_date date DEFAULT NULL,
  p_match_time text DEFAULT '21:00',
  p_home_team_id text DEFAULT NULL,
  p_away_team_id text DEFAULT NULL,
  p_home_score integer DEFAULT NULL,
  p_away_score integer DEFAULT NULL,
  p_match_status text DEFAULT 'Upcoming',
  p_submitted_by text DEFAULT NULL,
  p_is_locked boolean DEFAULT NULL,
  p_group_name text DEFAULT ''
)
RETURNS public.matches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session public.portal_sessions;
  v_match_id text := NULLIF(trim(COALESCE(p_match_id, '')), '');
  v_max integer;
  v_dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
  v_group text := upper(trim(COALESCE(p_group_name, '')));
  v_result public.matches;
BEGIN
  v_session := public._require_admin_session(p_token);

  IF p_stage NOT IN ('LEAGUE', 'GROUP', 'ROUND_OF_16', 'QUARTER_FINAL', 'SEMI_FINAL', 'FINAL') THEN
    RAISE EXCEPTION 'Invalid stage.';
  END IF;
  IF p_match_status NOT IN ('Upcoming', 'Live', 'Completed') THEN
    RAISE EXCEPTION 'Invalid match status.';
  END IF;
  IF p_home_team_id IS NULL OR p_away_team_id IS NULL OR p_home_team_id = p_away_team_id THEN
    RAISE EXCEPTION 'Select two different teams.';
  END IF;
  IF p_match_status = 'Completed' AND (p_home_score IS NULL OR p_away_score IS NULL) THEN
    RAISE EXCEPTION 'Completed matches require both home and away scores.';
  END IF;
  IF (p_home_score IS NOT NULL AND (p_home_score < 0 OR p_home_score > 99))
     OR (p_away_score IS NOT NULL AND (p_away_score < 0 OR p_away_score > 99)) THEN
    RAISE EXCEPTION 'Scores must be between 0 and 99.';
  END IF;
  IF p_stage <> 'GROUP' THEN
    v_group := '';
  END IF;

  IF v_match_id IS NULL THEN
    SELECT COALESCE(MAX(NULLIF(regexp_replace(match_id, '[^0-9]', '', 'g'), '')::integer), 0)
    INTO v_max
    FROM public.matches
    WHERE match_id LIKE 'M-%';
    v_match_id := 'M-' || lpad((v_max + 1)::text, 3, '0');
  END IF;

  INSERT INTO public.matches (
    match_id, stage, group_name, round_number, match_date, match_time,
    home_team_id, away_team_id, home_score, away_score,
    match_status, is_locked, submitted_by, submission_date,
    updated_by, updated_at
  ) VALUES (
    v_match_id,
    p_stage,
    v_group,
    GREATEST(1, COALESCE(p_round_number, 1)),
    COALESCE(p_match_date, v_dhaka_today),
    COALESCE(NULLIF(trim(p_match_time), ''), '21:00'),
    p_home_team_id,
    p_away_team_id,
    p_home_score,
    p_away_score,
    p_match_status,
    COALESCE(p_is_locked, p_match_status = 'Completed'),
    CASE
      WHEN NULLIF(trim(COALESCE(p_submitted_by, '')), '') IS NOT NULL THEN trim(p_submitted_by)
      WHEN p_match_status = 'Completed' THEN v_session.account_id
      ELSE NULL
    END,
    CASE WHEN p_match_status = 'Completed' THEN v_dhaka_today ELSE NULL END,
    v_session.account_id,
    now()
  )
  ON CONFLICT (match_id) DO UPDATE SET
    stage = EXCLUDED.stage,
    group_name = EXCLUDED.group_name,
    round_number = EXCLUDED.round_number,
    match_date = EXCLUDED.match_date,
    match_time = EXCLUDED.match_time,
    home_team_id = EXCLUDED.home_team_id,
    away_team_id = EXCLUDED.away_team_id,
    home_score = EXCLUDED.home_score,
    away_score = EXCLUDED.away_score,
    match_status = EXCLUDED.match_status,
    is_locked = EXCLUDED.is_locked,
    submitted_by = COALESCE(NULLIF(trim(COALESCE(p_submitted_by, '')), ''), public.matches.submitted_by, CASE WHEN EXCLUDED.match_status = 'Completed' THEN v_session.account_id ELSE NULL END),
    submission_date = COALESCE(public.matches.submission_date, EXCLUDED.submission_date),
    updated_by = v_session.account_id,
    updated_at = now()
  RETURNING * INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_upsert_match(
  text, text, text, integer, date, text, text, text, integer, integer, text, text, boolean, text
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_upsert_match(
  text, text, text, integer, date, text, text, text, integer, integer, text, text, boolean, text
) TO anon, authenticated;

-- 5. Update rpc_admin_generate_fixtures (exact same signature!) to support GROUP fixtures
CREATE OR REPLACE FUNCTION public.rpc_admin_generate_fixtures(
  p_token text,
  p_replace_league boolean,
  p_fixtures jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session public.portal_sessions;
  v_item jsonb;
  v_first_stage text;
  v_stage text;
  v_group text;
  v_offset integer := 0;
  v_count integer := 0;
BEGIN
  v_session := public._require_admin_session(p_token);

  IF p_fixtures IS NULL OR jsonb_typeof(p_fixtures) <> 'array' OR jsonb_array_length(p_fixtures) = 0 THEN
    RAISE EXCEPTION 'No fixtures provided.';
  END IF;

  v_first_stage := upper(COALESCE(NULLIF(trim(p_fixtures->0->>'stage'), ''), 'LEAGUE'));
  IF v_first_stage NOT IN ('LEAGUE', 'GROUP') THEN
    v_first_stage := 'LEAGUE';
  END IF;

  IF COALESCE(p_replace_league, false) THEN
    DELETE FROM public.matches WHERE stage = v_first_stage;
  END IF;

  SELECT COALESCE(MAX(NULLIF(regexp_replace(match_id, '[^0-9]', '', 'g'), '')::integer), 0)
  INTO v_offset
  FROM public.matches
  WHERE match_id LIKE 'M-%';

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_fixtures)
  LOOP
    v_count := v_count + 1;
    v_stage := upper(COALESCE(NULLIF(trim(v_item->>'stage'), ''), 'LEAGUE'));
    IF v_stage NOT IN ('LEAGUE', 'GROUP') THEN
      v_stage := 'LEAGUE';
    END IF;
    v_group := CASE WHEN v_stage = 'GROUP' THEN upper(trim(COALESCE(v_item->>'group_name', ''))) ELSE '' END;

    INSERT INTO public.matches (
      match_id, stage, group_name, round_number, match_date, match_time,
      home_team_id, away_team_id, home_score, away_score,
      match_status, is_locked, updated_by, updated_at
    ) VALUES (
      'M-' || lpad((v_offset + v_count)::text, 3, '0'),
      v_stage,
      v_group,
      GREATEST(1, COALESCE((v_item->>'round_number')::integer, 1)),
      (v_item->>'match_date')::date,
      COALESCE(NULLIF(v_item->>'match_time', ''), '21:00'),
      v_item->>'home_team_id',
      v_item->>'away_team_id',
      NULL,
      NULL,
      'Upcoming',
      false,
      v_session.account_id,
      now()
    );
  END LOOP;

  RETURN jsonb_build_object('created_count', v_count);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_generate_fixtures(text, boolean, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_generate_fixtures(text, boolean, jsonb) TO anon, authenticated;

-- 6. Helper: rank teams inside a specific World Cup group
CREATE OR REPLACE FUNCTION public._group_top_teams(p_group_name text, p_limit integer DEFAULT 2)
RETURNS text[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH stats AS (
    SELECT
      t.team_id,
      t.club_name,
      COALESCE(SUM(CASE
        WHEN m.home_team_id = t.team_id AND m.home_score > m.away_score THEN 3
        WHEN m.away_team_id = t.team_id AND m.away_score > m.home_score THEN 3
        WHEN (m.home_team_id = t.team_id OR m.away_team_id = t.team_id) AND m.home_score = m.away_score THEN 1
        ELSE 0
      END), 0) AS pts,
      COALESCE(SUM(CASE
        WHEN m.home_team_id = t.team_id THEN m.home_score - m.away_score
        WHEN m.away_team_id = t.team_id THEN m.away_score - m.home_score
        ELSE 0
      END), 0) AS gd,
      COALESCE(SUM(CASE
        WHEN m.home_team_id = t.team_id THEN m.home_score
        WHEN m.away_team_id = t.team_id THEN m.away_score
        ELSE 0
      END), 0) AS gf
    FROM public.teams t
    LEFT JOIN public.matches m
      ON m.stage = 'GROUP'
      AND m.match_status = 'Completed'
      AND m.home_score IS NOT NULL
      AND m.away_score IS NOT NULL
      AND (m.group_name = p_group_name OR m.group_name = '')
      AND (m.home_team_id = t.team_id OR m.away_team_id = t.team_id)
    WHERE t.status = 'ACTIVE'
      AND upper(t.group_name) = upper(p_group_name)
    GROUP BY t.team_id, t.club_name
    ORDER BY pts DESC, gd DESC, gf DESC, t.club_name ASC
    LIMIT p_limit
  )
  SELECT array_agg(team_id) FROM stats;
$$;

REVOKE ALL ON FUNCTION public._group_top_teams(text, integer) FROM PUBLIC, anon, authenticated;

-- 7. Update rpc_admin_generate_knockout (exact same 4-arg signature!)
--    Supports KNOCKOUT (League -> SF -> Final) AND GROUP_KNOCKOUT (World Cup R16/QF/SF/Final)
CREATE OR REPLACE FUNCTION public.rpc_admin_generate_knockout(
  p_token text,
  p_stage text,
  p_match_date date,
  p_pairing_format text DEFAULT '1v4_2v3'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session public.portal_sessions;
  v_settings public.settings;
  v_is_group_mode boolean := false;
  v_group_count integer := 2;
  v_advance integer := 2;
  v_total_stage integer;
  v_done_stage integer;
  v_top4 text[];
  v_g text[];
  v_a text[];
  v_b text[];
  v_c text[];
  v_d text[];
  v_e text[];
  v_f text[];
  v_gg text[];
  v_h text[];
  v_prev_rows public.matches[];
  v_prev_count integer;
  v_m1 public.matches;
  v_m2 public.matches;
  v_w1 text;
  v_w2 text;
  v_w3 text;
  v_w4 text;
  v_w5 text;
  v_w6 text;
  v_w7 text;
  v_w8 text;
  v_date date := COALESCE(p_match_date, ((now() AT TIME ZONE 'Asia/Dhaka')::date + 1));
BEGIN
  v_session := public._require_admin_session(p_token);

  SELECT * INTO v_settings FROM public.settings WHERE id = 1;
  v_is_group_mode := (v_settings.tournament_format = 'GROUP_KNOCKOUT');
  v_group_count := COALESCE(v_settings.group_count, 2);
  v_advance := COALESCE(v_settings.advance_per_group, 2);

  -- Helper validation for group completion when creating first knockout round from groups
  IF p_stage = 'ROUND_OF_16' THEN
    IF NOT v_is_group_mode OR v_group_count <> 8 OR v_advance <> 2 THEN
      RAISE EXCEPTION 'Round of 16 requires World Cup mode with 8 groups and Top 2 advancing.';
    END IF;
    SELECT count(*), count(*) FILTER (WHERE match_status = 'Completed')
    INTO v_total_stage, v_done_stage
    FROM public.matches WHERE stage = 'GROUP';
    IF v_total_stage = 0 OR v_done_stage < v_total_stage THEN
      RAISE EXCEPTION 'All group stage matches must be Completed first (% / % done).', v_done_stage, v_total_stage;
    END IF;

    v_a := public._group_top_teams('A', 2); v_b := public._group_top_teams('B', 2);
    v_c := public._group_top_teams('C', 2); v_d := public._group_top_teams('D', 2);
    v_e := public._group_top_teams('E', 2); v_f := public._group_top_teams('F', 2);
    v_gg := public._group_top_teams('G', 2); v_h := public._group_top_teams('H', 2);
    IF COALESCE(array_length(v_a,1),0)<2 OR COALESCE(array_length(v_b,1),0)<2 OR
       COALESCE(array_length(v_c,1),0)<2 OR COALESCE(array_length(v_d,1),0)<2 OR
       COALESCE(array_length(v_e,1),0)<2 OR COALESCE(array_length(v_f,1),0)<2 OR
       COALESCE(array_length(v_gg,1),0)<2 OR COALESCE(array_length(v_h,1),0)<2 THEN
      RAISE EXCEPTION 'Each of Groups A–H must have at least 2 active teams.';
    END IF;

    INSERT INTO public.matches (match_id, stage, group_name, round_number, match_date, match_time, home_team_id, away_team_id, match_status, is_locked, updated_by, updated_at)
    VALUES
      ('R16-1', 'ROUND_OF_16', '', 70, v_date, '18:00', v_a[1], v_b[2], 'Upcoming', false, v_session.account_id, now()),
      ('R16-2', 'ROUND_OF_16', '', 70, v_date, '18:45', v_c[1], v_d[2], 'Upcoming', false, v_session.account_id, now()),
      ('R16-3', 'ROUND_OF_16', '', 70, v_date, '19:30', v_e[1], v_f[2], 'Upcoming', false, v_session.account_id, now()),
      ('R16-4', 'ROUND_OF_16', '', 70, v_date, '20:15', v_gg[1], v_h[2], 'Upcoming', false, v_session.account_id, now()),
      ('R16-5', 'ROUND_OF_16', '', 70, v_date, '21:00', v_b[1], v_a[2], 'Upcoming', false, v_session.account_id, now()),
      ('R16-6', 'ROUND_OF_16', '', 70, v_date, '21:45', v_d[1], v_c[2], 'Upcoming', false, v_session.account_id, now()),
      ('R16-7', 'ROUND_OF_16', '', 70, v_date, '22:30', v_f[1], v_e[2], 'Upcoming', false, v_session.account_id, now()),
      ('R16-8', 'ROUND_OF_16', '', 70, v_date, '23:15', v_h[1], v_gg[2], 'Upcoming', false, v_session.account_id, now())
    ON CONFLICT (match_id) DO UPDATE SET
      stage = 'ROUND_OF_16', group_name = '', match_date = EXCLUDED.match_date, match_time = EXCLUDED.match_time,
      home_team_id = EXCLUDED.home_team_id, away_team_id = EXCLUDED.away_team_id,
      home_score = NULL, away_score = NULL, match_status = 'Upcoming', is_locked = false,
      updated_by = v_session.account_id, updated_at = now();

    RETURN jsonb_build_object('stage', 'ROUND_OF_16', 'created_count', 8);

  ELSIF p_stage = 'QUARTER_FINAL' THEN
    IF NOT v_is_group_mode THEN
      RAISE EXCEPTION 'Quarter-Finals are only available in World Cup Group mode.';
    END IF;

    IF v_group_count = 8 AND v_advance = 2 THEN
      -- Build QF from completed R16-1..R16-8
      SELECT array_agg(m ORDER BY m.match_id) INTO v_prev_rows
      FROM public.matches m WHERE m.match_id IN ('R16-1','R16-2','R16-3','R16-4','R16-5','R16-6','R16-7','R16-8');
      v_prev_count := COALESCE(array_length(v_prev_rows, 1), 0);
      IF v_prev_count < 8 THEN
        RAISE EXCEPTION 'All 8 Round of 16 matches must exist first.';
      END IF;
      FOR i IN 1..8 LOOP
        IF v_prev_rows[i].match_status <> 'Completed' OR v_prev_rows[i].home_score IS NULL OR v_prev_rows[i].away_score IS NULL THEN
          RAISE EXCEPTION 'All Round of 16 matches must be Completed first.';
        END IF;
        IF v_prev_rows[i].home_score = v_prev_rows[i].away_score THEN
          RAISE EXCEPTION 'Round of 16 match % is tied. Resolve tie before generating Quarter-Finals.', v_prev_rows[i].match_id;
        END IF;
      END LOOP;
      v_w1 := CASE WHEN v_prev_rows[1].home_score > v_prev_rows[1].away_score THEN v_prev_rows[1].home_team_id ELSE v_prev_rows[1].away_team_id END;
      v_w2 := CASE WHEN v_prev_rows[2].home_score > v_prev_rows[2].away_score THEN v_prev_rows[2].home_team_id ELSE v_prev_rows[2].away_team_id END;
      v_w3 := CASE WHEN v_prev_rows[3].home_score > v_prev_rows[3].away_score THEN v_prev_rows[3].home_team_id ELSE v_prev_rows[3].away_team_id END;
      v_w4 := CASE WHEN v_prev_rows[4].home_score > v_prev_rows[4].away_score THEN v_prev_rows[4].home_team_id ELSE v_prev_rows[4].away_team_id END;
      v_w5 := CASE WHEN v_prev_rows[5].home_score > v_prev_rows[5].away_score THEN v_prev_rows[5].home_team_id ELSE v_prev_rows[5].away_team_id END;
      v_w6 := CASE WHEN v_prev_rows[6].home_score > v_prev_rows[6].away_score THEN v_prev_rows[6].home_team_id ELSE v_prev_rows[6].away_team_id END;
      v_w7 := CASE WHEN v_prev_rows[7].home_score > v_prev_rows[7].away_score THEN v_prev_rows[7].home_team_id ELSE v_prev_rows[7].away_team_id END;
      v_w8 := CASE WHEN v_prev_rows[8].home_score > v_prev_rows[8].away_score THEN v_prev_rows[8].home_team_id ELSE v_prev_rows[8].away_team_id END;

      INSERT INTO public.matches (match_id, stage, group_name, round_number, match_date, match_time, home_team_id, away_team_id, match_status, is_locked, updated_by, updated_at)
      VALUES
        ('QF-1', 'QUARTER_FINAL', '', 80, v_date, '19:30', v_w1, v_w2, 'Upcoming', false, v_session.account_id, now()),
        ('QF-2', 'QUARTER_FINAL', '', 80, v_date, '20:30', v_w3, v_w4, 'Upcoming', false, v_session.account_id, now()),
        ('QF-3', 'QUARTER_FINAL', '', 80, v_date, '21:30', v_w5, v_w6, 'Upcoming', false, v_session.account_id, now()),
        ('QF-4', 'QUARTER_FINAL', '', 80, v_date, '22:30', v_w7, v_w8, 'Upcoming', false, v_session.account_id, now())
      ON CONFLICT (match_id) DO UPDATE SET
        stage = 'QUARTER_FINAL', group_name = '', match_date = EXCLUDED.match_date, match_time = EXCLUDED.match_time,
        home_team_id = EXCLUDED.home_team_id, away_team_id = EXCLUDED.away_team_id,
        home_score = NULL, away_score = NULL, match_status = 'Upcoming', is_locked = false,
        updated_by = v_session.account_id, updated_at = now();
      RETURN jsonb_build_object('stage', 'QUARTER_FINAL', 'created_count', 4);
    END IF;

    -- Build QF straight from Group Stage (4 groups × Top 2 OR 8 groups × Top 1)
    SELECT count(*), count(*) FILTER (WHERE match_status = 'Completed')
    INTO v_total_stage, v_done_stage
    FROM public.matches WHERE stage = 'GROUP';
    IF v_total_stage = 0 OR v_done_stage < v_total_stage THEN
      RAISE EXCEPTION 'All group stage matches must be Completed first (% / % done).', v_done_stage, v_total_stage;
    END IF;

    IF v_group_count = 4 AND v_advance = 2 THEN
      v_a := public._group_top_teams('A', 2); v_b := public._group_top_teams('B', 2);
      v_c := public._group_top_teams('C', 2); v_d := public._group_top_teams('D', 2);
      IF COALESCE(array_length(v_a,1),0)<2 OR COALESCE(array_length(v_b,1),0)<2 OR
         COALESCE(array_length(v_c,1),0)<2 OR COALESCE(array_length(v_d,1),0)<2 THEN
        RAISE EXCEPTION 'Each of Groups A–D must have at least 2 active teams.';
      END IF;
      v_w1 := v_a[1]; v_w2 := v_b[2];
      v_w3 := v_c[1]; v_w4 := v_d[2];
      v_w5 := v_b[1]; v_w6 := v_a[2];
      v_w7 := v_d[1]; v_w8 := v_c[2];
    ELSIF v_group_count = 8 AND v_advance = 1 THEN
      v_a := public._group_top_teams('A', 1); v_b := public._group_top_teams('B', 1);
      v_c := public._group_top_teams('C', 1); v_d := public._group_top_teams('D', 1);
      v_e := public._group_top_teams('E', 1); v_f := public._group_top_teams('F', 1);
      v_gg := public._group_top_teams('G', 1); v_h := public._group_top_teams('H', 1);
      IF COALESCE(array_length(v_a,1),0)<1 OR COALESCE(array_length(v_b,1),0)<1 OR
         COALESCE(array_length(v_c,1),0)<1 OR COALESCE(array_length(v_d,1),0)<1 OR
         COALESCE(array_length(v_e,1),0)<1 OR COALESCE(array_length(v_f,1),0)<1 OR
         COALESCE(array_length(v_gg,1),0)<1 OR COALESCE(array_length(v_h,1),0)<1 THEN
        RAISE EXCEPTION 'Each of Groups A–H must have at least 1 active team.';
      END IF;
      v_w1 := v_a[1]; v_w2 := v_b[1];
      v_w3 := v_c[1]; v_w4 := v_d[1];
      v_w5 := v_e[1]; v_w6 := v_f[1];
      v_w7 := v_gg[1]; v_w8 := v_h[1];
    ELSE
      RAISE EXCEPTION 'Quarter-Finals require 8 qualifiers (4 groups × Top 2, 8 groups × Top 1, or 8 groups × Top 2 after R16).';
    END IF;

    INSERT INTO public.matches (match_id, stage, group_name, round_number, match_date, match_time, home_team_id, away_team_id, match_status, is_locked, updated_by, updated_at)
    VALUES
      ('QF-1', 'QUARTER_FINAL', '', 80, v_date, '19:30', v_w1, v_w2, 'Upcoming', false, v_session.account_id, now()),
      ('QF-2', 'QUARTER_FINAL', '', 80, v_date, '20:30', v_w3, v_w4, 'Upcoming', false, v_session.account_id, now()),
      ('QF-3', 'QUARTER_FINAL', '', 80, v_date, '21:30', v_w5, v_w6, 'Upcoming', false, v_session.account_id, now()),
      ('QF-4', 'QUARTER_FINAL', '', 80, v_date, '22:30', v_w7, v_w8, 'Upcoming', false, v_session.account_id, now())
    ON CONFLICT (match_id) DO UPDATE SET
      stage = 'QUARTER_FINAL', group_name = '', match_date = EXCLUDED.match_date, match_time = EXCLUDED.match_time,
      home_team_id = EXCLUDED.home_team_id, away_team_id = EXCLUDED.away_team_id,
      home_score = NULL, away_score = NULL, match_status = 'Upcoming', is_locked = false,
      updated_by = v_session.account_id, updated_at = now();
    RETURN jsonb_build_object('stage', 'QUARTER_FINAL', 'created_count', 4);

  ELSIF p_stage = 'SEMI_FINAL' THEN
    IF v_is_group_mode THEN
      IF v_group_count * v_advance >= 8 THEN
        -- Semi-Finals from completed QF-1..QF-4
        SELECT array_agg(m ORDER BY m.match_id) INTO v_prev_rows
        FROM public.matches m WHERE m.match_id IN ('QF-1','QF-2','QF-3','QF-4');
        IF COALESCE(array_length(v_prev_rows, 1), 0) < 4 THEN
          RAISE EXCEPTION 'All 4 Quarter-Final matches must exist first.';
        END IF;
        FOR i IN 1..4 LOOP
          IF v_prev_rows[i].match_status <> 'Completed' OR v_prev_rows[i].home_score IS NULL OR v_prev_rows[i].away_score IS NULL THEN
            RAISE EXCEPTION 'All Quarter-Final matches must be Completed first.';
          END IF;
          IF v_prev_rows[i].home_score = v_prev_rows[i].away_score THEN
            RAISE EXCEPTION 'Quarter-Final % is tied. Resolve tie before generating Semi-Finals.', v_prev_rows[i].match_id;
          END IF;
        END LOOP;
        v_w1 := CASE WHEN v_prev_rows[1].home_score > v_prev_rows[1].away_score THEN v_prev_rows[1].home_team_id ELSE v_prev_rows[1].away_team_id END;
        v_w2 := CASE WHEN v_prev_rows[2].home_score > v_prev_rows[2].away_score THEN v_prev_rows[2].home_team_id ELSE v_prev_rows[2].away_team_id END;
        v_w3 := CASE WHEN v_prev_rows[3].home_score > v_prev_rows[3].away_score THEN v_prev_rows[3].home_team_id ELSE v_prev_rows[3].away_team_id END;
        v_w4 := CASE WHEN v_prev_rows[4].home_score > v_prev_rows[4].away_score THEN v_prev_rows[4].home_team_id ELSE v_prev_rows[4].away_team_id END;
      ELSE
        -- Direct Semi-Finals from Group Stage (2 groups × Top 2 OR 4 groups × Top 1)
        SELECT count(*), count(*) FILTER (WHERE match_status = 'Completed')
        INTO v_total_stage, v_done_stage
        FROM public.matches WHERE stage = 'GROUP';
        IF v_total_stage = 0 OR v_done_stage < v_total_stage THEN
          RAISE EXCEPTION 'All group stage matches must be Completed first (% / % done).', v_done_stage, v_total_stage;
        END IF;

        IF v_group_count = 2 AND v_advance = 2 THEN
          v_a := public._group_top_teams('A', 2);
          v_b := public._group_top_teams('B', 2);
          IF COALESCE(array_length(v_a,1),0)<2 OR COALESCE(array_length(v_b,1),0)<2 THEN
            RAISE EXCEPTION 'Groups A and B must each have at least 2 active teams.';
          END IF;
          -- Classic World Cup crossover: A1 vs B2, B1 vs A2
          v_w1 := v_a[1]; v_w2 := v_b[2];
          v_w3 := v_b[1]; v_w4 := v_a[2];
        ELSIF v_group_count = 4 AND v_advance = 1 THEN
          v_a := public._group_top_teams('A', 1); v_b := public._group_top_teams('B', 1);
          v_c := public._group_top_teams('C', 1); v_d := public._group_top_teams('D', 1);
          IF COALESCE(array_length(v_a,1),0)<1 OR COALESCE(array_length(v_b,1),0)<1 OR
             COALESCE(array_length(v_c,1),0)<1 OR COALESCE(array_length(v_d,1),0)<1 THEN
            RAISE EXCEPTION 'Groups A–D must each have at least 1 active team.';
          END IF;
          v_w1 := v_a[1]; v_w2 := v_b[1];
          v_w3 := v_c[1]; v_w4 := v_d[1];
        ELSE
          RAISE EXCEPTION 'Semi-Finals require 4 qualifiers.';
        END IF;
      END IF;

      INSERT INTO public.matches (match_id, stage, group_name, round_number, match_date, match_time, home_team_id, away_team_id, match_status, is_locked, updated_by, updated_at)
      VALUES
        ('SF-1', 'SEMI_FINAL', '', 90, v_date, '20:30', v_w1, v_w2, 'Upcoming', false, v_session.account_id, now()),
        ('SF-2', 'SEMI_FINAL', '', 90, v_date, '21:30', v_w3, v_w4, 'Upcoming', false, v_session.account_id, now())
      ON CONFLICT (match_id) DO UPDATE SET
        stage = 'SEMI_FINAL', group_name = '', match_date = EXCLUDED.match_date, match_time = EXCLUDED.match_time,
        home_team_id = EXCLUDED.home_team_id, away_team_id = EXCLUDED.away_team_id,
        home_score = NULL, away_score = NULL, match_status = 'Upcoming', is_locked = false,
        updated_by = v_session.account_id, updated_at = now();

      RETURN jsonb_build_object('stage', 'SEMI_FINAL', 'created_count', 2);
    END IF;

    -- Standard League + Knockout mode
    SELECT count(*), count(*) FILTER (WHERE match_status = 'Completed')
    INTO v_total_stage, v_done_stage
    FROM public.matches
    WHERE stage = 'LEAGUE';

    IF v_total_stage = 0 THEN
      RAISE EXCEPTION 'No league matches exist yet.';
    END IF;
    IF v_done_stage < v_total_stage THEN
      RAISE EXCEPTION 'All league matches must be Completed first (% / % done).', v_done_stage, v_total_stage;
    END IF;

    WITH stats AS (
      SELECT
        t.team_id,
        t.club_name,
        COALESCE(SUM(CASE
          WHEN m.home_team_id = t.team_id AND m.home_score > m.away_score THEN 3
          WHEN m.away_team_id = t.team_id AND m.away_score > m.home_score THEN 3
          WHEN (m.home_team_id = t.team_id OR m.away_team_id = t.team_id) AND m.home_score = m.away_score THEN 1
          ELSE 0
        END), 0) AS pts,
        COALESCE(SUM(CASE
          WHEN m.home_team_id = t.team_id THEN m.home_score - m.away_score
          WHEN m.away_team_id = t.team_id THEN m.away_score - m.home_score
          ELSE 0
        END), 0) AS gd,
        COALESCE(SUM(CASE
          WHEN m.home_team_id = t.team_id THEN m.home_score
          WHEN m.away_team_id = t.team_id THEN m.away_score
          ELSE 0
        END), 0) AS gf
      FROM public.teams t
      LEFT JOIN public.matches m
        ON m.stage = 'LEAGUE'
        AND m.match_status = 'Completed'
        AND (m.home_team_id = t.team_id OR m.away_team_id = t.team_id)
      WHERE t.status = 'ACTIVE'
      GROUP BY t.team_id, t.club_name
      ORDER BY pts DESC, gd DESC, gf DESC, t.club_name ASC
      LIMIT 4
    )
    SELECT array_agg(team_id) INTO v_top4 FROM stats;

    IF v_top4 IS NULL OR array_length(v_top4, 1) < 4 THEN
      RAISE EXCEPTION 'At least 4 active teams are required for semi-finals.';
    END IF;

    IF p_pairing_format = '1v3_2v4' THEN
      INSERT INTO public.matches (match_id, stage, group_name, round_number, match_date, match_time, home_team_id, away_team_id, match_status, is_locked, updated_by, updated_at)
      VALUES
        ('SF-1', 'SEMI_FINAL', '', 90, v_date, '20:30', v_top4[1], v_top4[3], 'Upcoming', false, v_session.account_id, now()),
        ('SF-2', 'SEMI_FINAL', '', 90, v_date, '21:30', v_top4[2], v_top4[4], 'Upcoming', false, v_session.account_id, now())
      ON CONFLICT (match_id) DO UPDATE SET
        stage = 'SEMI_FINAL', group_name = '', match_date = EXCLUDED.match_date, match_time = EXCLUDED.match_time,
        home_team_id = EXCLUDED.home_team_id, away_team_id = EXCLUDED.away_team_id,
        home_score = NULL, away_score = NULL, match_status = 'Upcoming', is_locked = false,
        updated_by = v_session.account_id, updated_at = now();
    ELSE
      INSERT INTO public.matches (match_id, stage, group_name, round_number, match_date, match_time, home_team_id, away_team_id, match_status, is_locked, updated_by, updated_at)
      VALUES
        ('SF-1', 'SEMI_FINAL', '', 90, v_date, '20:30', v_top4[1], v_top4[4], 'Upcoming', false, v_session.account_id, now()),
        ('SF-2', 'SEMI_FINAL', '', 90, v_date, '21:30', v_top4[2], v_top4[3], 'Upcoming', false, v_session.account_id, now())
      ON CONFLICT (match_id) DO UPDATE SET
        stage = 'SEMI_FINAL', group_name = '', match_date = EXCLUDED.match_date, match_time = EXCLUDED.match_time,
        home_team_id = EXCLUDED.home_team_id, away_team_id = EXCLUDED.away_team_id,
        home_score = NULL, away_score = NULL, match_status = 'Upcoming', is_locked = false,
        updated_by = v_session.account_id, updated_at = now();
    END IF;

    RETURN jsonb_build_object('stage', 'SEMI_FINAL', 'pairing', COALESCE(p_pairing_format, '1v4_2v3'));

  ELSIF p_stage = 'FINAL' THEN
    IF v_is_group_mode AND v_group_count = 2 AND v_advance = 1 THEN
      SELECT count(*), count(*) FILTER (WHERE match_status = 'Completed')
      INTO v_total_stage, v_done_stage
      FROM public.matches WHERE stage = 'GROUP';
      IF v_total_stage = 0 OR v_done_stage < v_total_stage THEN
        RAISE EXCEPTION 'All group stage matches must be Completed first (% / % done).', v_done_stage, v_total_stage;
      END IF;
      v_a := public._group_top_teams('A', 1);
      v_b := public._group_top_teams('B', 1);
      IF COALESCE(array_length(v_a,1),0)<1 OR COALESCE(array_length(v_b,1),0)<1 THEN
        RAISE EXCEPTION 'Groups A and B must each have at least 1 active team.';
      END IF;
      v_w1 := v_a[1];
      v_w2 := v_b[1];
    ELSE
      SELECT * INTO v_m1 FROM public.matches WHERE match_id = 'SF-1';
      SELECT * INTO v_m2 FROM public.matches WHERE match_id = 'SF-2';

      IF v_m1.match_id IS NULL OR v_m2.match_id IS NULL
         OR v_m1.match_status <> 'Completed' OR v_m2.match_status <> 'Completed'
         OR v_m1.home_score IS NULL OR v_m1.away_score IS NULL
         OR v_m2.home_score IS NULL OR v_m2.away_score IS NULL THEN
        RAISE EXCEPTION 'Both SF-1 and SF-2 must be Completed before generating the Grand Final.';
      END IF;

      IF v_m1.home_score = v_m1.away_score OR v_m2.home_score = v_m2.away_score THEN
        RAISE EXCEPTION 'Semi-final matches cannot be tied. Update final scorelines first.';
      END IF;

      v_w1 := CASE WHEN v_m1.home_score > v_m1.away_score THEN v_m1.home_team_id ELSE v_m1.away_team_id END;
      v_w2 := CASE WHEN v_m2.home_score > v_m2.away_score THEN v_m2.home_team_id ELSE v_m2.away_team_id END;
    END IF;

    INSERT INTO public.matches (match_id, stage, group_name, round_number, match_date, match_time, home_team_id, away_team_id, match_status, is_locked, updated_by, updated_at)
    VALUES ('FINAL', 'FINAL', '', 99, v_date, '22:00', v_w1, v_w2, 'Upcoming', false, v_session.account_id, now())
    ON CONFLICT (match_id) DO UPDATE SET
      stage = 'FINAL', group_name = '', match_date = EXCLUDED.match_date, match_time = EXCLUDED.match_time,
      home_team_id = EXCLUDED.home_team_id, away_team_id = EXCLUDED.away_team_id,
      home_score = NULL, away_score = NULL, match_status = 'Upcoming', is_locked = false,
      updated_by = v_session.account_id, updated_at = now();

    UPDATE public.settings SET final_match_id = 'FINAL', updated_at = now() WHERE id = 1;

    RETURN jsonb_build_object('stage', 'FINAL', 'home_team_id', v_w1, 'away_team_id', v_w2);
  ELSE
    RAISE EXCEPTION 'Invalid knockout stage. Use ROUND_OF_16, QUARTER_FINAL, SEMI_FINAL, or FINAL.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_generate_knockout(text, text, date, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_generate_knockout(text, text, date, text) TO anon, authenticated;

-- 8. Update rpc_admin_update_settings to allow GROUP_KNOCKOUT, group_count, advance_per_group
DROP FUNCTION IF EXISTS public.rpc_admin_update_settings(
  text, text, text, text, text, text, date, text, text, boolean, text, timestamptz, timestamptz
);
DROP FUNCTION IF EXISTS public.rpc_admin_update_settings(
  text, text, text, text, text, text, date, text, text, boolean, text, timestamptz, timestamptz, integer, integer
);

CREATE OR REPLACE FUNCTION public.rpc_admin_update_settings(
  p_token text,
  p_tournament_name text DEFAULT NULL,
  p_season_label text DEFAULT NULL,
  p_tournament_format text DEFAULT NULL,
  p_tournament_status text DEFAULT NULL,
  p_final_match_id text DEFAULT NULL,
  p_start_date date DEFAULT NULL,
  p_gift_note text DEFAULT NULL,
  p_admin_name text DEFAULT NULL,
  p_reg_active boolean DEFAULT NULL,
  p_reg_season_title text DEFAULT NULL,
  p_reg_start timestamptz DEFAULT NULL,
  p_reg_end timestamptz DEFAULT NULL,
  p_group_count integer DEFAULT NULL,
  p_advance_per_group integer DEFAULT NULL
)
RETURNS public.settings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_res public.settings;
BEGIN
  PERFORM public._require_admin_session(p_token);

  IF p_tournament_format IS NOT NULL AND p_tournament_format NOT IN ('LEAGUE_ONLY', 'KNOCKOUT', 'GROUP_KNOCKOUT') THEN
    RAISE EXCEPTION 'Invalid format. Use KNOCKOUT, GROUP_KNOCKOUT, or LEAGUE_ONLY.';
  END IF;
  IF p_tournament_status IS NOT NULL AND p_tournament_status NOT IN ('REGISTRATION', 'ACTIVE', 'COMPLETED') THEN
    RAISE EXCEPTION 'Invalid tournament status.';
  END IF;
  IF p_group_count IS NOT NULL AND p_group_count NOT IN (2, 4, 8) THEN
    RAISE EXCEPTION 'Group count must be 2, 4, or 8.';
  END IF;
  IF p_advance_per_group IS NOT NULL AND p_advance_per_group NOT IN (1, 2) THEN
    RAISE EXCEPTION 'Advance per group must be 1 or 2.';
  END IF;

  IF p_final_match_id IS NOT NULL AND trim(p_final_match_id) <> '' THEN
    IF NOT EXISTS (SELECT 1 FROM public.matches WHERE match_id = trim(p_final_match_id)) THEN
      RAISE EXCEPTION 'Match ID "%" does not exist yet. Leave Final Match ID blank until the Final match is created.', trim(p_final_match_id);
    END IF;
  END IF;

  UPDATE public.settings
  SET tournament_name = COALESCE(NULLIF(trim(p_tournament_name), ''), tournament_name),
      season_label = COALESCE(NULLIF(trim(p_season_label), ''), season_label),
      tournament_format = COALESCE(p_tournament_format, tournament_format),
      tournament_status = COALESCE(p_tournament_status, tournament_status),
      final_match_id = CASE
        WHEN p_final_match_id IS NULL THEN final_match_id
        WHEN trim(p_final_match_id) = '' THEN NULL
        ELSE trim(p_final_match_id)
      END,
      start_date = COALESCE(p_start_date, start_date),
      gift_note = COALESCE(p_gift_note, gift_note),
      admin_name = COALESCE(NULLIF(trim(p_admin_name), ''), admin_name),
      reg_active = COALESCE(p_reg_active, reg_active),
      reg_season_title = COALESCE(NULLIF(trim(p_reg_season_title), ''), reg_season_title),
      reg_start = COALESCE(p_reg_start, reg_start),
      reg_end = COALESCE(p_reg_end, reg_end),
      group_count = COALESCE(p_group_count, group_count),
      advance_per_group = COALESCE(p_advance_per_group, advance_per_group),
      updated_at = now()
  WHERE id = 1
  RETURNING * INTO v_res;

  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_update_settings(
  text, text, text, text, text, text, date, text, text, boolean, text, timestamptz, timestamptz, integer, integer
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_update_settings(
  text, text, text, text, text, text, date, text, text, boolean, text, timestamptz, timestamptz, integer, integer
) TO anon, authenticated;
