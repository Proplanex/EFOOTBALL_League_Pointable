-- PitchPulse OS — Efootball Super League Season 2
-- Migration 005: Public Registration Window, Full Admin CRUD RPCs, Knockout Pairing & Rules/Settings Management
-- Run AFTER 001, 002, 003, and 004 in Supabase SQL Editor.
-- Idempotent and safe to re-run. All admin RPCs enforce valid in-memory portal session tokens + ADMIN role.
-- Timezone standard: Asia/Dhaka (UTC+6)

-- 1. Extend teams & settings tables (non-destructive)
ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS mobile_number text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_type text NOT NULL DEFAULT 'Free',
  ADD COLUMN IF NOT EXISTS payment_ref text NOT NULL DEFAULT '';

ALTER TABLE public.settings
  ADD COLUMN IF NOT EXISTS start_date date,
  ADD COLUMN IF NOT EXISTS reg_active boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reg_season_title text NOT NULL DEFAULT 'Season 2',
  ADD COLUMN IF NOT EXISTS reg_start timestamptz,
  ADD COLUMN IF NOT EXISTS reg_end timestamptz;

-- Ensure Realtime streams settings, rules, and hall_of_fame too
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'settings'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.settings;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'rules'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.rules;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'hall_of_fame'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.hall_of_fame;
  END IF;
END;
$$;

-- Helper: assert ADMIN portal session
CREATE OR REPLACE FUNCTION public._require_admin_session(p_token text)
RETURNS public.portal_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session public.portal_sessions;
BEGIN
  v_session := public._resolve_portal_session(p_token);
  IF v_session.role <> 'ADMIN' THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;
  RETURN v_session;
END;
$$;

REVOKE ALL ON FUNCTION public._require_admin_session(text) FROM PUBLIC, anon, authenticated;

-- Helper: generate initials + next sequential TM-XX id
CREATE OR REPLACE FUNCTION public._next_team_id()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max integer;
BEGIN
  SELECT COALESCE(MAX(NULLIF(regexp_replace(team_id, '[^0-9]', '', 'g'), '')::integer), 0)
  INTO v_max
  FROM public.teams
  WHERE team_id LIKE 'TM-%';

  RETURN 'TM-' || lpad((v_max + 1)::text, 2, '0');
END;
$$;

REVOKE ALL ON FUNCTION public._next_team_id() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._make_club_initials(p_club_name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(
    NULLIF(
      upper(
        substring(
          array_to_string(
            ARRAY(
              SELECT left(w, 1)
              FROM unnest(regexp_split_to_array(trim(COALESCE(p_club_name, '')), '\s+')) AS w
              WHERE w <> ''
              LIMIT 2
            ),
            ''
          ),
          1, 3
        )
      ),
      ''
    ),
    'FC'
  );
$$;

-- 2. Public Registration RPC (gated strictly by active registration window)
CREATE OR REPLACE FUNCTION public.rpc_public_register_team(
  p_player_name text,
  p_club_name text,
  p_account_id text,
  p_pin text,
  p_mobile_number text,
  p_payment_type text DEFAULT 'Free',
  p_payment_ref text DEFAULT '',
  p_club_photo_url text DEFAULT '',
  p_player_photo_url text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_settings public.settings;
  v_team_id text;
  v_uid text := trim(COALESCE(p_account_id, ''));
  v_player text := trim(COALESCE(p_player_name, ''));
  v_club text := trim(COALESCE(p_club_name, ''));
  v_mobile text := trim(COALESCE(p_mobile_number, ''));
  v_pay_type text := COALESCE(NULLIF(trim(p_payment_type), ''), 'Free');
  v_pay_ref text := trim(COALESCE(p_payment_ref, ''));
BEGIN
  PERFORM pg_advisory_xact_lock(928374652);

  SELECT * INTO v_settings FROM public.settings WHERE id = 1;
  IF NOT FOUND OR NOT COALESCE(v_settings.reg_active, false) THEN
    RAISE EXCEPTION 'Registration portal is currently closed.';
  END IF;
  IF v_settings.reg_start IS NOT NULL AND now() < v_settings.reg_start THEN
    RAISE EXCEPTION 'Registration has not opened yet.';
  END IF;
  IF v_settings.reg_end IS NOT NULL AND now() > v_settings.reg_end THEN
    RAISE EXCEPTION 'Registration deadline has passed.';
  END IF;

  IF length(v_player) < 2 OR length(v_club) < 2 THEN
    RAISE EXCEPTION 'Player name and club name are required.';
  END IF;
  IF length(v_uid) < 3 OR length(v_uid) > 64 THEN
    RAISE EXCEPTION 'Login UID must be between 3 and 64 characters.';
  END IF;
  IF p_pin IS NULL OR length(p_pin) < 4 OR length(p_pin) > 64 THEN
    RAISE EXCEPTION 'PIN must be between 4 and 64 characters.';
  END IF;
  IF length(v_mobile) < 6 OR length(v_mobile) > 30 THEN
    RAISE EXCEPTION 'Valid mobile number is required.';
  END IF;
  IF v_pay_type NOT IN ('Free', 'Bkash', 'Cash') THEN
    RAISE EXCEPTION 'Invalid payment type.';
  END IF;
  IF v_pay_type <> 'Free' AND v_pay_ref = '' THEN
    RAISE EXCEPTION 'Payment reference / receiver name is required for %.', v_pay_type;
  END IF;

  IF EXISTS (SELECT 1 FROM public.portal_accounts WHERE account_id = v_uid) THEN
    RAISE EXCEPTION 'That Login UID is already registered. Please choose another UID.';
  END IF;

  v_team_id := public._next_team_id();

  INSERT INTO public.teams (
    team_id, club_name, player_name, efootball_user_id, club_initials,
    club_color, club_accent, club_photo_url, player_photo_url,
    mobile_number, payment_type, payment_ref, status
  ) VALUES (
    v_team_id, v_club, v_player, v_uid, public._make_club_initials(v_club),
    '#00F0FF', '#F5B700', left(COALESCE(p_club_photo_url, ''), 2500000), left(COALESCE(p_player_photo_url, ''), 2500000),
    v_mobile, v_pay_type, v_pay_ref, 'ACTIVE'
  );

  INSERT INTO public.portal_accounts (account_id, role, team_id, pin_hash, is_active)
  VALUES (v_uid, 'TEAM', v_team_id, crypt(p_pin, gen_salt('bf')), true);

  RETURN jsonb_build_object(
    'team_id', v_team_id,
    'account_id', v_uid,
    'club_name', v_club,
    'player_name', v_player
  );
END;
$$;

-- 3. Admin: List all portal accounts joined with team records
CREATE OR REPLACE FUNCTION public.rpc_admin_list_accounts(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public._require_admin_session(p_token);

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'account_id', pa.account_id,
          'role', pa.role,
          'team_id', pa.team_id,
          'club_name', COALESCE(t.club_name, ''),
          'player_name', COALESCE(t.player_name, ''),
          'efootball_user_id', COALESCE(t.efootball_user_id, ''),
          'mobile_number', COALESCE(t.mobile_number, ''),
          'payment_type', COALESCE(t.payment_type, 'Free'),
          'payment_ref', COALESCE(t.payment_ref, ''),
          'club_photo_url', COALESCE(t.club_photo_url, ''),
          'player_photo_url', COALESCE(t.player_photo_url, ''),
          'status', COALESCE(t.status, 'ACTIVE'),
          'is_active', pa.is_active,
          'created_at', pa.created_at
        )
        ORDER BY CASE WHEN pa.role = 'ADMIN' THEN 0 ELSE 1 END, pa.created_at ASC
      )
      FROM public.portal_accounts pa
      LEFT JOIN public.teams t ON t.team_id = pa.team_id
    ),
    '[]'::jsonb
  );
END;
$$;

-- 4. Admin: Register a new team + TEAM portal account
CREATE OR REPLACE FUNCTION public.rpc_admin_register_team(
  p_token text,
  p_player_name text,
  p_club_name text,
  p_account_id text,
  p_pin text,
  p_mobile_number text DEFAULT '',
  p_payment_type text DEFAULT 'Free',
  p_payment_ref text DEFAULT '',
  p_club_photo_url text DEFAULT '',
  p_player_photo_url text DEFAULT '',
  p_club_color text DEFAULT '#00F0FF'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_team_id text;
  v_uid text := trim(COALESCE(p_account_id, ''));
  v_player text := trim(COALESCE(p_player_name, ''));
  v_club text := trim(COALESCE(p_club_name, ''));
  v_pay_type text := COALESCE(NULLIF(trim(p_payment_type), ''), 'Free');
BEGIN
  PERFORM public._require_admin_session(p_token);
  PERFORM pg_advisory_xact_lock(928374652);

  IF length(v_player) < 2 OR length(v_club) < 2 THEN
    RAISE EXCEPTION 'Player name and club name are required.';
  END IF;
  IF length(v_uid) < 3 OR length(v_uid) > 64 THEN
    RAISE EXCEPTION 'Login UID must be between 3 and 64 characters.';
  END IF;
  IF p_pin IS NULL OR length(p_pin) < 4 OR length(p_pin) > 64 THEN
    RAISE EXCEPTION 'PIN must be between 4 and 64 characters.';
  END IF;
  IF v_pay_type NOT IN ('Free', 'Bkash', 'Cash') THEN
    RAISE EXCEPTION 'Invalid payment type.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.portal_accounts WHERE account_id = v_uid) THEN
    RAISE EXCEPTION 'UID "%" already exists.', v_uid;
  END IF;

  v_team_id := public._next_team_id();

  INSERT INTO public.teams (
    team_id, club_name, player_name, efootball_user_id, club_initials,
    club_color, club_accent, club_photo_url, player_photo_url,
    mobile_number, payment_type, payment_ref, status
  ) VALUES (
    v_team_id, v_club, v_player, v_uid, public._make_club_initials(v_club),
    COALESCE(NULLIF(trim(p_club_color), ''), '#00F0FF'), '#F5B700',
    left(COALESCE(p_club_photo_url, ''), 2500000),
    left(COALESCE(p_player_photo_url, ''), 2500000),
    trim(COALESCE(p_mobile_number, '')),
    v_pay_type,
    trim(COALESCE(p_payment_ref, '')),
    'ACTIVE'
  );

  INSERT INTO public.portal_accounts (account_id, role, team_id, pin_hash, is_active)
  VALUES (v_uid, 'TEAM', v_team_id, crypt(p_pin, gen_salt('bf')), true);

  RETURN jsonb_build_object('team_id', v_team_id, 'account_id', v_uid);
END;
$$;

-- 5. Admin: Add or Edit Portal Account (+ linked Team fields)
CREATE OR REPLACE FUNCTION public.rpc_admin_save_account(
  p_token text,
  p_account_id text,
  p_role text,
  p_team_id text DEFAULT NULL,
  p_pin text DEFAULT '',
  p_is_active boolean DEFAULT true,
  p_club_name text DEFAULT NULL,
  p_player_name text DEFAULT NULL,
  p_mobile_number text DEFAULT NULL,
  p_payment_type text DEFAULT NULL,
  p_payment_ref text DEFAULT NULL,
  p_club_photo_url text DEFAULT NULL,
  p_player_photo_url text DEFAULT NULL,
  p_team_status text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid text := trim(COALESCE(p_account_id, ''));
  v_role text := upper(trim(COALESCE(p_role, 'TEAM')));
  v_team_id text := NULLIF(trim(COALESCE(p_team_id, '')), '');
  v_existing public.portal_accounts;
  v_exists boolean;
BEGIN
  PERFORM public._require_admin_session(p_token);

  IF length(v_uid) < 3 OR length(v_uid) > 64 THEN
    RAISE EXCEPTION 'Account UID must be between 3 and 64 characters.';
  END IF;
  IF v_role NOT IN ('ADMIN', 'TEAM') THEN
    RAISE EXCEPTION 'Role must be ADMIN or TEAM.';
  END IF;

  SELECT * INTO v_existing FROM public.portal_accounts WHERE account_id = v_uid FOR UPDATE;
  v_exists := FOUND;

  IF NOT v_exists THEN
    IF p_pin IS NULL OR length(p_pin) < 4 OR length(p_pin) > 64 THEN
      RAISE EXCEPTION 'A PIN (4-64 characters) is required when creating a new account.';
    END IF;

    IF v_role = 'TEAM' AND v_team_id IS NULL THEN
      IF COALESCE(trim(p_club_name), '') = '' OR COALESCE(trim(p_player_name), '') = '' THEN
        RAISE EXCEPTION 'Select an existing team or provide Club Name and Player Name.';
      END IF;
      v_team_id := public._next_team_id();
      INSERT INTO public.teams (
        team_id, club_name, player_name, efootball_user_id, club_initials,
        mobile_number, payment_type, payment_ref, club_photo_url, player_photo_url, status
      ) VALUES (
        v_team_id, trim(p_club_name), trim(p_player_name), v_uid, public._make_club_initials(p_club_name),
        COALESCE(trim(p_mobile_number), ''),
        COALESCE(NULLIF(trim(p_payment_type), ''), 'Free'),
        COALESCE(trim(p_payment_ref), ''),
        left(COALESCE(p_club_photo_url, ''), 2500000),
        left(COALESCE(p_player_photo_url, ''), 2500000),
        COALESCE(NULLIF(trim(p_team_status), ''), 'ACTIVE')
      );
    END IF;

    INSERT INTO public.portal_accounts (account_id, role, team_id, pin_hash, is_active)
    VALUES (v_uid, v_role, CASE WHEN v_role = 'ADMIN' THEN NULL ELSE v_team_id END, crypt(p_pin, gen_salt('bf')), COALESCE(p_is_active, true));
  ELSE
    IF v_role = 'TEAM' AND COALESCE(v_team_id, v_existing.team_id) IS NULL THEN
      RAISE EXCEPTION 'TEAM accounts must be linked to a team.';
    END IF;

    UPDATE public.portal_accounts
    SET role = v_role,
        team_id = CASE WHEN v_role = 'ADMIN' THEN NULL ELSE COALESCE(v_team_id, team_id) END,
        pin_hash = CASE
          WHEN p_pin IS NOT NULL AND length(p_pin) > 0 THEN crypt(p_pin, gen_salt('bf'))
          ELSE pin_hash
        END,
        is_active = COALESCE(p_is_active, is_active),
        failed_attempts = CASE WHEN p_pin IS NOT NULL AND length(p_pin) > 0 THEN 0 ELSE failed_attempts END,
        locked_until = CASE WHEN p_pin IS NOT NULL AND length(p_pin) > 0 THEN NULL ELSE locked_until END,
        updated_at = now()
    WHERE account_id = v_uid;

    -- Also update linked team record when provided
    IF COALESCE(v_team_id, v_existing.team_id) IS NOT NULL THEN
      UPDATE public.teams
      SET club_name = COALESCE(NULLIF(trim(p_club_name), ''), club_name),
          player_name = COALESCE(NULLIF(trim(p_player_name), ''), player_name),
          mobile_number = COALESCE(p_mobile_number, mobile_number),
          payment_type = COALESCE(NULLIF(trim(p_payment_type), ''), payment_type),
          payment_ref = COALESCE(p_payment_ref, payment_ref),
          club_photo_url = CASE
            WHEN p_club_photo_url IS NOT NULL AND length(p_club_photo_url) > 0 THEN left(p_club_photo_url, 2500000)
            ELSE club_photo_url
          END,
          player_photo_url = CASE
            WHEN p_player_photo_url IS NOT NULL AND length(p_player_photo_url) > 0 THEN left(p_player_photo_url, 2500000)
            ELSE player_photo_url
          END,
          status = CASE
            WHEN p_team_status IN ('ACTIVE', 'INACTIVE') THEN p_team_status
            ELSE status
          END
      WHERE team_id = COALESCE(v_team_id, v_existing.team_id);
    END IF;
  END IF;

  RETURN jsonb_build_object('account_id', v_uid, 'role', v_role, 'team_id', v_team_id);
END;
$$;

-- 6. Admin: Delete portal account
CREATE OR REPLACE FUNCTION public.rpc_admin_delete_account(
  p_token text,
  p_account_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session public.portal_sessions;
  v_target public.portal_accounts;
  v_admin_count integer;
BEGIN
  v_session := public._require_admin_session(p_token);

  SELECT * INTO v_target FROM public.portal_accounts WHERE account_id = trim(p_account_id);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account "%" not found.', p_account_id;
  END IF;
  IF v_target.account_id = v_session.account_id THEN
    RAISE EXCEPTION 'You cannot delete your own active admin account.';
  END IF;
  IF v_target.role = 'ADMIN' THEN
    SELECT count(*) INTO v_admin_count FROM public.portal_accounts WHERE role = 'ADMIN';
    IF v_admin_count <= 1 THEN
      RAISE EXCEPTION 'Cannot delete the last remaining ADMIN account.';
    END IF;
  END IF;

  DELETE FROM public.portal_accounts WHERE account_id = v_target.account_id;
  RETURN true;
END;
$$;

-- 7. Admin: Upsert match (full schedule + score + submitted_by edit)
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
  p_is_locked boolean DEFAULT NULL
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
  v_result public.matches;
BEGIN
  v_session := public._require_admin_session(p_token);

  IF p_stage NOT IN ('LEAGUE', 'SEMI_FINAL', 'FINAL') THEN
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

  IF v_match_id IS NULL THEN
    SELECT COALESCE(MAX(NULLIF(regexp_replace(match_id, '[^0-9]', '', 'g'), '')::integer), 0)
    INTO v_max
    FROM public.matches
    WHERE match_id LIKE 'M-%';
    v_match_id := 'M-' || lpad((v_max + 1)::text, 3, '0');
  END IF;

  INSERT INTO public.matches (
    match_id, stage, round_number, match_date, match_time,
    home_team_id, away_team_id, home_score, away_score,
    match_status, is_locked, submitted_by, submission_date,
    updated_by, updated_at
  ) VALUES (
    v_match_id,
    p_stage,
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

-- 8. Admin: Delete match
CREATE OR REPLACE FUNCTION public.rpc_admin_delete_match(
  p_token text,
  p_match_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public._require_admin_session(p_token);
  DELETE FROM public.matches WHERE match_id = p_match_id;
  RETURN true;
END;
$$;

-- 9. Admin: Bulk insert generated league fixtures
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
  v_offset integer := 0;
  v_count integer := 0;
BEGIN
  v_session := public._require_admin_session(p_token);

  IF p_fixtures IS NULL OR jsonb_typeof(p_fixtures) <> 'array' OR jsonb_array_length(p_fixtures) = 0 THEN
    RAISE EXCEPTION 'No fixtures provided.';
  END IF;

  IF COALESCE(p_replace_league, false) THEN
    DELETE FROM public.matches WHERE stage = 'LEAGUE';
  END IF;

  SELECT COALESCE(MAX(NULLIF(regexp_replace(match_id, '[^0-9]', '', 'g'), '')::integer), 0)
  INTO v_offset
  FROM public.matches
  WHERE match_id LIKE 'M-%';

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_fixtures)
  LOOP
    v_count := v_count + 1;
    INSERT INTO public.matches (
      match_id, stage, round_number, match_date, match_time,
      home_team_id, away_team_id, home_score, away_score,
      match_status, is_locked, updated_by, updated_at
    ) VALUES (
      'M-' || lpad((v_offset + v_count)::text, 3, '0'),
      'LEAGUE',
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

-- 10. Admin: Gated Knockout Generators (server-verified league completion & standings)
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
  v_total_league integer;
  v_completed_league integer;
  v_top4 text[];
  v_sf1 public.matches;
  v_sf2 public.matches;
  v_w1 text;
  v_w2 text;
  v_date date := COALESCE(p_match_date, ((now() AT TIME ZONE 'Asia/Dhaka')::date + 1));
BEGIN
  v_session := public._require_admin_session(p_token);

  IF p_stage = 'SEMI_FINAL' THEN
    SELECT count(*), count(*) FILTER (WHERE match_status = 'Completed')
    INTO v_total_league, v_completed_league
    FROM public.matches
    WHERE stage = 'LEAGUE';

    IF v_total_league = 0 THEN
      RAISE EXCEPTION 'No league matches exist yet.';
    END IF;
    IF v_completed_league < v_total_league THEN
      RAISE EXCEPTION 'All league matches must be Completed first (% / % done).', v_completed_league, v_total_league;
    END IF;

    -- Compute top 4 strictly from completed LEAGUE matches (PTS -> GD -> GF -> Club Name)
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
      -- SF-1: #1 vs #3, SF-2: #2 vs #4
      INSERT INTO public.matches (match_id, stage, round_number, match_date, match_time, home_team_id, away_team_id, match_status, is_locked, updated_by, updated_at)
      VALUES
        ('SF-1', 'SEMI_FINAL', 90, v_date, '20:30', v_top4[1], v_top4[3], 'Upcoming', false, v_session.account_id, now()),
        ('SF-2', 'SEMI_FINAL', 90, v_date, '21:30', v_top4[2], v_top4[4], 'Upcoming', false, v_session.account_id, now())
      ON CONFLICT (match_id) DO UPDATE SET
        stage = 'SEMI_FINAL', match_date = EXCLUDED.match_date, match_time = EXCLUDED.match_time,
        home_team_id = EXCLUDED.home_team_id, away_team_id = EXCLUDED.away_team_id,
        home_score = NULL, away_score = NULL, match_status = 'Upcoming', is_locked = false,
        updated_by = v_session.account_id, updated_at = now();
    ELSE
      -- Default SF-1: #1 vs #4, SF-2: #2 vs #3
      INSERT INTO public.matches (match_id, stage, round_number, match_date, match_time, home_team_id, away_team_id, match_status, is_locked, updated_by, updated_at)
      VALUES
        ('SF-1', 'SEMI_FINAL', 90, v_date, '20:30', v_top4[1], v_top4[4], 'Upcoming', false, v_session.account_id, now()),
        ('SF-2', 'SEMI_FINAL', 90, v_date, '21:30', v_top4[2], v_top4[3], 'Upcoming', false, v_session.account_id, now())
      ON CONFLICT (match_id) DO UPDATE SET
        stage = 'SEMI_FINAL', match_date = EXCLUDED.match_date, match_time = EXCLUDED.match_time,
        home_team_id = EXCLUDED.home_team_id, away_team_id = EXCLUDED.away_team_id,
        home_score = NULL, away_score = NULL, match_status = 'Upcoming', is_locked = false,
        updated_by = v_session.account_id, updated_at = now();
    END IF;

    RETURN jsonb_build_object('stage', 'SEMI_FINAL', 'pairing', COALESCE(p_pairing_format, '1v4_2v3'));
  ELSIF p_stage = 'FINAL' THEN
    SELECT * INTO v_sf1 FROM public.matches WHERE match_id = 'SF-1';
    SELECT * INTO v_sf2 FROM public.matches WHERE match_id = 'SF-2';

    IF v_sf1.match_id IS NULL OR v_sf2.match_id IS NULL
       OR v_sf1.match_status <> 'Completed' OR v_sf2.match_status <> 'Completed'
       OR v_sf1.home_score IS NULL OR v_sf1.away_score IS NULL
       OR v_sf2.home_score IS NULL OR v_sf2.away_score IS NULL THEN
      RAISE EXCEPTION 'Both SF-1 and SF-2 must be Completed before generating the Grand Final.';
    END IF;

    IF v_sf1.home_score = v_sf1.away_score OR v_sf2.home_score = v_sf2.away_score THEN
      RAISE EXCEPTION 'Semi-final matches cannot be tied. Update final scorelines first.';
    END IF;

    v_w1 := CASE WHEN v_sf1.home_score > v_sf1.away_score THEN v_sf1.home_team_id ELSE v_sf1.away_team_id END;
    v_w2 := CASE WHEN v_sf2.home_score > v_sf2.away_score THEN v_sf2.home_team_id ELSE v_sf2.away_team_id END;

    INSERT INTO public.matches (match_id, stage, round_number, match_date, match_time, home_team_id, away_team_id, match_status, is_locked, updated_by, updated_at)
    VALUES ('FINAL', 'FINAL', 99, v_date, '22:00', v_w1, v_w2, 'Upcoming', false, v_session.account_id, now())
    ON CONFLICT (match_id) DO UPDATE SET
      stage = 'FINAL', match_date = EXCLUDED.match_date, match_time = EXCLUDED.match_time,
      home_team_id = EXCLUDED.home_team_id, away_team_id = EXCLUDED.away_team_id,
      home_score = NULL, away_score = NULL, match_status = 'Upcoming', is_locked = false,
      updated_by = v_session.account_id, updated_at = now();

    UPDATE public.settings SET final_match_id = 'FINAL', updated_at = now() WHERE id = 1;

    RETURN jsonb_build_object('stage', 'FINAL', 'home_team_id', v_w1, 'away_team_id', v_w2);
  ELSE
    RAISE EXCEPTION 'Invalid knockout stage. Use SEMI_FINAL or FINAL.';
  END IF;
END;
$$;

-- 11. Admin: Rules CRUD
CREATE OR REPLACE FUNCTION public.rpc_admin_save_rule(
  p_token text,
  p_id integer DEFAULT NULL,
  p_display_order integer DEFAULT 1,
  p_category text DEFAULT 'General',
  p_title text DEFAULT '',
  p_body text DEFAULT '',
  p_status text DEFAULT 'ENABLED'
)
RETURNS public.rules
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_rule public.rules;
BEGIN
  PERFORM public._require_admin_session(p_token);

  IF trim(COALESCE(p_title, '')) = '' OR trim(COALESCE(p_body, '')) = '' THEN
    RAISE EXCEPTION 'Rule title and body are required.';
  END IF;
  IF p_status NOT IN ('ENABLED', 'DISABLED') THEN
    RAISE EXCEPTION 'Status must be ENABLED or DISABLED.';
  END IF;

  IF p_id IS NULL THEN
    INSERT INTO public.rules (display_order, category, title, body, status)
    VALUES (GREATEST(1, COALESCE(p_display_order, 1)), COALESCE(NULLIF(trim(p_category), ''), 'General'), trim(p_title), trim(p_body), p_status)
    RETURNING * INTO v_rule;
  ELSE
    UPDATE public.rules
    SET display_order = GREATEST(1, COALESCE(p_display_order, display_order)),
        category = COALESCE(NULLIF(trim(p_category), ''), category),
        title = trim(p_title),
        body = trim(p_body),
        status = p_status
    WHERE id = p_id
    RETURNING * INTO v_rule;
  END IF;

  RETURN v_rule;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_admin_delete_rule(
  p_token text,
  p_id integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public._require_admin_session(p_token);
  DELETE FROM public.rules WHERE id = p_id;
  RETURN true;
END;
$$;

-- 12. Admin: Update Tournament Settings & Registration Portal Window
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
  p_reg_end timestamptz DEFAULT NULL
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

  IF p_tournament_format IS NOT NULL AND p_tournament_format NOT IN ('LEAGUE_ONLY', 'KNOCKOUT') THEN
    RAISE EXCEPTION 'Invalid format. Use KNOCKOUT or LEAGUE_ONLY.';
  END IF;
  IF p_tournament_status IS NOT NULL AND p_tournament_status NOT IN ('REGISTRATION', 'ACTIVE', 'COMPLETED') THEN
    RAISE EXCEPTION 'Invalid tournament status.';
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
      updated_at = now()
  WHERE id = 1
  RETURNING * INTO v_res;

  RETURN v_res;
END;
$$;

-- 13. Admin: Archive Champion to Hall of Fame
CREATE OR REPLACE FUNCTION public.rpc_admin_archive_champion(
  p_token text,
  p_season_label text,
  p_club_name text,
  p_player_name text,
  p_runner_up_club text DEFAULT '',
  p_runner_up_player text DEFAULT '',
  p_photo_url text DEFAULT '',
  p_scoreline text DEFAULT '',
  p_notes text DEFAULT ''
)
RETURNS public.hall_of_fame
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_entry public.hall_of_fame;
BEGIN
  PERFORM public._require_admin_session(p_token);

  IF trim(COALESCE(p_season_label, '')) = '' OR trim(COALESCE(p_club_name, '')) = '' OR trim(COALESCE(p_player_name, '')) = '' THEN
    RAISE EXCEPTION 'Season label, champion club, and player name are required.';
  END IF;

  INSERT INTO public.hall_of_fame (
    season_label, club_name, player_name, runner_up_club, runner_up_player,
    photo_url, scoreline, notes
  ) VALUES (
    trim(p_season_label), trim(p_club_name), trim(p_player_name),
    trim(COALESCE(p_runner_up_club, '')), trim(COALESCE(p_runner_up_player, '')),
    left(COALESCE(p_photo_url, ''), 2500000),
    trim(COALESCE(p_scoreline, '')),
    trim(COALESCE(p_notes, ''))
  )
  RETURNING * INTO v_entry;

  RETURN v_entry;
END;
$$;

-- 14. Explicit EXECUTE Grants
REVOKE ALL ON FUNCTION public.rpc_public_register_team(text, text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_public_register_team(text, text, text, text, text, text, text, text, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_admin_list_accounts(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_list_accounts(text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_admin_register_team(text, text, text, text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_register_team(text, text, text, text, text, text, text, text, text, text, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_admin_save_account(text, text, text, text, text, boolean, text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_save_account(text, text, text, text, text, boolean, text, text, text, text, text, text, text, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_admin_delete_account(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_delete_account(text, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_admin_upsert_match(text, text, text, integer, date, text, text, text, integer, integer, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_upsert_match(text, text, text, integer, date, text, text, text, integer, integer, text, text, boolean) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_admin_delete_match(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_delete_match(text, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_admin_generate_fixtures(text, boolean, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_generate_fixtures(text, boolean, jsonb) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_admin_generate_knockout(text, text, date, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_generate_knockout(text, text, date, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_admin_save_rule(text, integer, integer, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_save_rule(text, integer, integer, text, text, text, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_admin_delete_rule(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_delete_rule(text, integer) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_admin_update_settings(text, text, text, text, text, text, date, text, text, boolean, text, timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_update_settings(text, text, text, text, text, text, date, text, text, boolean, text, timestamptz, timestamptz) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_admin_archive_champion(text, text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_archive_champion(text, text, text, text, text, text, text, text, text) TO anon, authenticated;
