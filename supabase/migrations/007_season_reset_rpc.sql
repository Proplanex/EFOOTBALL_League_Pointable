-- eFootball Hub — Migration 007: Admin Archive & Season Reset RPC
-- Safely archives the current Champion & Runner-Up (with all 4 photos) to Hall of Fame
-- and clears matches, team accounts, and registered clubs for a new season — while ALWAYS
-- preserving ADMIN portal accounts, permanent Hall of Fame records, and tournament rules.
-- Run AFTER 001–006 in Supabase SQL Editor. Idempotent & safe to re-run.

CREATE OR REPLACE FUNCTION public.rpc_admin_reset_season(
  p_token text,
  p_clear_matches boolean DEFAULT true,
  p_clear_teams boolean DEFAULT true,
  p_clear_team_users boolean DEFAULT true,
  p_archive_current_champion boolean DEFAULT true,
  p_next_season_label text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_settings public.settings;
  v_final public.matches;
  v_home_team public.teams;
  v_away_team public.teams;
  v_champ_team public.teams;
  v_runner_team public.teams;
  v_champ_score text := '';
  v_archived boolean := false;
  v_deleted_matches integer := 0;
  v_deleted_team_users integer := 0;
  v_deleted_teams integer := 0;
  v_has_completed boolean := false;
  v_winner_id text;
  v_runner_id text;
  v_archive_label text;
BEGIN
  PERFORM public._require_admin_session(p_token);

  SELECT * INTO v_settings FROM public.settings WHERE id = 1;
  v_archive_label := COALESCE(NULLIF(trim(v_settings.season_label), ''), 'Season');

  -- 1. Optional: Auto-archive current Champion & Runner-Up (with all 4 photos) before clearing
  IF COALESCE(p_archive_current_champion, true) THEN
    SELECT EXISTS (
      SELECT 1 FROM public.matches WHERE match_status = 'Completed'
    ) INTO v_has_completed;

    -- Case A: Completed non-tied Grand Final
    SELECT * INTO v_final
    FROM public.matches
    WHERE (stage = 'FINAL' OR match_id = v_settings.final_match_id)
      AND match_status = 'Completed'
      AND home_score IS NOT NULL
      AND away_score IS NOT NULL
      AND home_score <> away_score
    ORDER BY updated_at DESC
    LIMIT 1;

    IF FOUND THEN
      SELECT * INTO v_home_team FROM public.teams WHERE team_id = v_final.home_team_id;
      SELECT * INTO v_away_team FROM public.teams WHERE team_id = v_final.away_team_id;
      IF v_final.home_score > v_final.away_score THEN
        v_champ_team := v_home_team;
        v_runner_team := v_away_team;
        v_champ_score := format('%s %s - %s %s', v_home_team.club_name, v_final.home_score, v_final.away_score, v_away_team.club_name);
      ELSE
        v_champ_team := v_away_team;
        v_runner_team := v_home_team;
        v_champ_score := format('%s %s - %s %s', v_away_team.club_name, v_final.away_score, v_final.home_score, v_home_team.club_name);
      END IF;
    ELSIF v_has_completed THEN
      -- Case B: Top 2 clubs from league standings
      WITH stats AS (
        SELECT
          t.team_id,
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
          END), 0) AS gf,
          t.club_name
        FROM public.teams t
        LEFT JOIN public.matches m
          ON m.stage = 'LEAGUE'
         AND m.match_status = 'Completed'
         AND m.home_score IS NOT NULL
         AND m.away_score IS NOT NULL
         AND (m.home_team_id = t.team_id OR m.away_team_id = t.team_id)
        GROUP BY t.team_id, t.club_name
        ORDER BY pts DESC, gd DESC, gf DESC, t.club_name ASC
        LIMIT 2
      )
      SELECT
        (SELECT team_id FROM stats OFFSET 0 LIMIT 1),
        (SELECT team_id FROM stats OFFSET 1 LIMIT 1)
      INTO v_winner_id, v_runner_id;

      IF v_winner_id IS NOT NULL THEN
        SELECT * INTO v_champ_team FROM public.teams WHERE team_id = v_winner_id;
        IF v_runner_id IS NOT NULL THEN
          SELECT * INTO v_runner_team FROM public.teams WHERE team_id = v_runner_id;
        END IF;
        SELECT format('%s PTS (GD %s%s)',
          COALESCE(SUM(CASE
            WHEN m.home_team_id = v_winner_id AND m.home_score > m.away_score THEN 3
            WHEN m.away_team_id = v_winner_id AND m.away_score > m.home_score THEN 3
            WHEN (m.home_team_id = v_winner_id OR m.away_team_id = v_winner_id) AND m.home_score = m.away_score THEN 1
            ELSE 0
          END), 0),
          CASE WHEN COALESCE(SUM(CASE
            WHEN m.home_team_id = v_winner_id THEN m.home_score - m.away_score
            WHEN m.away_team_id = v_winner_id THEN m.away_score - m.home_score
            ELSE 0
          END), 0) >= 0 THEN '+' ELSE '' END,
          COALESCE(SUM(CASE
            WHEN m.home_team_id = v_winner_id THEN m.home_score - m.away_score
            WHEN m.away_team_id = v_winner_id THEN m.away_score - m.home_score
            ELSE 0
          END), 0)
        ) INTO v_champ_score
        FROM public.matches m
        WHERE m.stage = 'LEAGUE'
          AND m.match_status = 'Completed'
          AND (m.home_team_id = v_winner_id OR m.away_team_id = v_winner_id);
      END IF;
    END IF;

    -- Insert into hall_of_fame only if not already archived for this exact season & champion
    IF v_champ_team.team_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.hall_of_fame
      WHERE lower(season_label) = lower(v_archive_label)
        AND lower(club_name) = lower(v_champ_team.club_name)
    ) THEN
      INSERT INTO public.hall_of_fame (
        season_label, club_name, player_name,
        runner_up_club, runner_up_player,
        photo_url, club_photo_url, runner_up_photo_url, runner_up_club_photo_url,
        scoreline, notes
      ) VALUES (
        v_archive_label,
        v_champ_team.club_name,
        v_champ_team.player_name,
        COALESCE(v_runner_team.club_name, ''),
        COALESCE(v_runner_team.player_name, ''),
        COALESCE(v_champ_team.player_photo_url, ''),
        COALESCE(v_champ_team.club_photo_url, ''),
        COALESCE(v_runner_team.player_photo_url, ''),
        COALESCE(v_runner_team.club_photo_url, ''),
        v_champ_score,
        'Auto-archived during season reset'
      );
      v_archived := true;
    END IF;
  END IF;

  -- 2. Clear settings.final_match_id FK before deleting matches
  UPDATE public.settings
  SET final_match_id = NULL,
      tournament_status = 'REGISTRATION',
      season_label = COALESCE(NULLIF(trim(p_next_season_label), ''), season_label),
      updated_at = now()
  WHERE id = 1;

  -- 3. Clear matches
  IF COALESCE(p_clear_matches, true) THEN
    DELETE FROM public.matches WHERE match_id IS NOT NULL;
    GET DIAGNOSTICS v_deleted_matches = ROW_COUNT;
  END IF;

  -- 4. Clear TEAM accounts only (NEVER delete ADMIN accounts!)
  IF COALESCE(p_clear_team_users, true) THEN
    DELETE FROM public.portal_sessions WHERE role = 'TEAM';
    DELETE FROM public.portal_accounts WHERE role = 'TEAM';
    GET DIAGNOSTICS v_deleted_team_users = ROW_COUNT;
  END IF;

  -- 5. Clear registered teams (unlink user_profiles first; safe if matches still exist only when matches cleared)
  IF COALESCE(p_clear_teams, true) THEN
    IF NOT COALESCE(p_clear_matches, true) THEN
      DELETE FROM public.matches WHERE match_id IS NOT NULL;
      GET DIAGNOSTICS v_deleted_matches = ROW_COUNT;
    END IF;
    UPDATE public.user_profiles SET team_id = NULL WHERE team_id IS NOT NULL;
    DELETE FROM public.teams WHERE team_id IS NOT NULL;
    GET DIAGNOSTICS v_deleted_teams = ROW_COUNT;
  END IF;

  RETURN jsonb_build_object(
    'archived', v_archived,
    'deleted_matches', v_deleted_matches,
    'deleted_team_users', v_deleted_team_users,
    'deleted_teams', v_deleted_teams
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_reset_season(text, boolean, boolean, boolean, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_admin_reset_season(text, boolean, boolean, boolean, boolean, text) TO anon, authenticated;
