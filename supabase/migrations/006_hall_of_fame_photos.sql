-- PitchPulse OS — Migration 006: Hall of Fame Champion & Runner-Up Photos (Manual + Auto-Capture)
-- Run AFTER 001–005 in Supabase SQL Editor. Idempotent & safe to re-run.

-- 1. Add club & runner-up photo columns to hall_of_fame
ALTER TABLE public.hall_of_fame
  ADD COLUMN IF NOT EXISTS club_photo_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS runner_up_photo_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS runner_up_club_photo_url text NOT NULL DEFAULT '';

-- 2. Upgrade rpc_admin_archive_champion to accept & auto-capture all 4 photos from teams
DROP FUNCTION IF EXISTS public.rpc_admin_archive_champion(text, text, text, text, text, text, text, text, text);

CREATE OR REPLACE FUNCTION public.rpc_admin_archive_champion(
  p_token text,
  p_season_label text,
  p_club_name text,
  p_player_name text,
  p_runner_up_club text DEFAULT '',
  p_runner_up_player text DEFAULT '',
  p_photo_url text DEFAULT '',
  p_club_photo_url text DEFAULT '',
  p_runner_up_photo_url text DEFAULT '',
  p_runner_up_club_photo_url text DEFAULT '',
  p_scoreline text DEFAULT '',
  p_notes text DEFAULT ''
)
RETURNS public.hall_of_fame
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_champ_team public.teams;
  v_runner_team public.teams;
  v_champ_player_photo text := left(COALESCE(p_photo_url, ''), 2500000);
  v_champ_club_photo text := left(COALESCE(p_club_photo_url, ''), 2500000);
  v_runner_player_photo text := left(COALESCE(p_runner_up_photo_url, ''), 2500000);
  v_runner_club_photo text := left(COALESCE(p_runner_up_club_photo_url, ''), 2500000);
  v_entry public.hall_of_fame;
BEGIN
  PERFORM public._require_admin_session(p_token);

  IF trim(COALESCE(p_season_label, '')) = '' OR trim(COALESCE(p_club_name, '')) = '' OR trim(COALESCE(p_player_name, '')) = '' THEN
    RAISE EXCEPTION 'Season label, champion club, and player name are required.';
  END IF;

  -- Auto-capture Champion photos from matching teams row when not provided manually
  SELECT * INTO v_champ_team
  FROM public.teams
  WHERE lower(club_name) = lower(trim(p_club_name))
     OR lower(player_name) = lower(trim(p_player_name))
  ORDER BY CASE WHEN lower(club_name) = lower(trim(p_club_name)) THEN 0 ELSE 1 END
  LIMIT 1;

  IF FOUND THEN
    IF v_champ_player_photo = '' THEN
      v_champ_player_photo := COALESCE(v_champ_team.player_photo_url, '');
    END IF;
    IF v_champ_club_photo = '' THEN
      v_champ_club_photo := COALESCE(v_champ_team.club_photo_url, '');
    END IF;
  END IF;

  -- Auto-capture Runner-Up photos from matching teams row when not provided manually
  IF trim(COALESCE(p_runner_up_club, '')) <> '' OR trim(COALESCE(p_runner_up_player, '')) <> '' THEN
    SELECT * INTO v_runner_team
    FROM public.teams
    WHERE (trim(COALESCE(p_runner_up_club, '')) <> '' AND lower(club_name) = lower(trim(p_runner_up_club)))
       OR (trim(COALESCE(p_runner_up_player, '')) <> '' AND lower(player_name) = lower(trim(p_runner_up_player)))
    ORDER BY CASE WHEN lower(club_name) = lower(trim(COALESCE(p_runner_up_club, ''))) THEN 0 ELSE 1 END
    LIMIT 1;

    IF FOUND THEN
      IF v_runner_player_photo = '' THEN
        v_runner_player_photo := COALESCE(v_runner_team.player_photo_url, '');
      END IF;
      IF v_runner_club_photo = '' THEN
        v_runner_club_photo := COALESCE(v_runner_team.club_photo_url, '');
      END IF;
    END IF;
  END IF;

  INSERT INTO public.hall_of_fame (
    season_label, club_name, player_name,
    runner_up_club, runner_up_player,
    photo_url, club_photo_url, runner_up_photo_url, runner_up_club_photo_url,
    scoreline, notes
  ) VALUES (
    trim(p_season_label), trim(p_club_name), trim(p_player_name),
    trim(COALESCE(p_runner_up_club, '')), trim(COALESCE(p_runner_up_player, '')),
    v_champ_player_photo, v_champ_club_photo, v_runner_player_photo, v_runner_club_photo,
    trim(COALESCE(p_scoreline, '')),
    trim(COALESCE(p_notes, ''))
  )
  RETURNING * INTO v_entry;

  RETURN v_entry;
END;
$$;

-- 3. Update existing Hall of Fame record (manual photo uploads & text edits)
CREATE OR REPLACE FUNCTION public.rpc_admin_update_hall_of_fame(
  p_token text,
  p_id integer,
  p_season_label text DEFAULT NULL,
  p_club_name text DEFAULT NULL,
  p_player_name text DEFAULT NULL,
  p_runner_up_club text DEFAULT NULL,
  p_runner_up_player text DEFAULT NULL,
  p_photo_url text DEFAULT NULL,
  p_club_photo_url text DEFAULT NULL,
  p_runner_up_photo_url text DEFAULT NULL,
  p_runner_up_club_photo_url text DEFAULT NULL,
  p_scoreline text DEFAULT NULL,
  p_notes text DEFAULT NULL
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

  IF p_id IS NULL THEN
    RAISE EXCEPTION 'Hall of Fame record ID is required.';
  END IF;

  UPDATE public.hall_of_fame
  SET season_label = COALESCE(NULLIF(trim(p_season_label), ''), season_label),
      club_name = COALESCE(NULLIF(trim(p_club_name), ''), club_name),
      player_name = COALESCE(NULLIF(trim(p_player_name), ''), player_name),
      runner_up_club = COALESCE(trim(p_runner_up_club), runner_up_club),
      runner_up_player = COALESCE(trim(p_runner_up_player), runner_up_player),
      photo_url = CASE WHEN p_photo_url IS NULL THEN photo_url ELSE left(p_photo_url, 2500000) END,
      club_photo_url = CASE WHEN p_club_photo_url IS NULL THEN club_photo_url ELSE left(p_club_photo_url, 2500000) END,
      runner_up_photo_url = CASE WHEN p_runner_up_photo_url IS NULL THEN runner_up_photo_url ELSE left(p_runner_up_photo_url, 2500000) END,
      runner_up_club_photo_url = CASE WHEN p_runner_up_club_photo_url IS NULL THEN runner_up_club_photo_url ELSE left(p_runner_up_club_photo_url, 2500000) END,
      scoreline = COALESCE(trim(p_scoreline), scoreline),
      notes = COALESCE(trim(p_notes), notes)
  WHERE id = p_id
  RETURNING * INTO v_entry;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Hall of Fame record % not found.', p_id;
  END IF;

  RETURN v_entry;
END;
$$;

-- 4. Delete Hall of Fame record
CREATE OR REPLACE FUNCTION public.rpc_admin_delete_hall_of_fame(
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
  DELETE FROM public.hall_of_fame WHERE id = p_id;
  RETURN true;
END;
$$;

-- 5. Explicit EXECUTE grants
REVOKE ALL ON FUNCTION public.rpc_admin_archive_champion(text, text, text, text, text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_archive_champion(text, text, text, text, text, text, text, text, text, text, text, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_admin_update_hall_of_fame(text, integer, text, text, text, text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_update_hall_of_fame(text, integer, text, text, text, text, text, text, text, text, text, text, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_admin_delete_hall_of_fame(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_delete_hall_of_fame(text, integer) TO anon, authenticated;
