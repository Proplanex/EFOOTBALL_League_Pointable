-- eFootball Hub — Migration 009: Editable Hero Banner Description
-- Adds hero_description to public.settings and updates rpc_admin_update_settings.
-- Run AFTER 001–008 in Supabase SQL Editor. Idempotent & safe to re-run.

ALTER TABLE public.settings
  ADD COLUMN IF NOT EXISTS hero_description text NOT NULL DEFAULT '';

DROP FUNCTION IF EXISTS public.rpc_admin_update_settings(
  text, text, text, text, text, text, date, text, text, boolean, text, timestamptz, timestamptz, integer, integer
);
DROP FUNCTION IF EXISTS public.rpc_admin_update_settings(
  text, text, text, text, text, text, date, text, text, boolean, text, timestamptz, timestamptz, integer, integer, text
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
  p_advance_per_group integer DEFAULT NULL,
  p_hero_description text DEFAULT NULL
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
      hero_description = COALESCE(p_hero_description, hero_description),
      updated_at = now()
  WHERE id = 1
  RETURNING * INTO v_res;

  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_update_settings(
  text, text, text, text, text, text, date, text, text, boolean, text, timestamptz, timestamptz, integer, integer, text
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_update_settings(
  text, text, text, text, text, text, date, text, text, boolean, text, timestamptz, timestamptz, integer, integer, text
) TO anon, authenticated;
