-- Migration 010: Direct Admin Team & Photo Editing + Photo Clearing Support
-- 1. Adds rpc_admin_update_team so admins can edit any team's player photo, club logo, and details
--    directly from Admin -> Teams (even if no portal account is linked).
-- 2. Upgrades rpc_admin_save_account so passing '' for p_club_photo_url or p_player_photo_url
--    clears the photo (NULL keeps the existing value).

CREATE OR REPLACE FUNCTION public.rpc_admin_update_team(
  p_token text,
  p_team_id text,
  p_club_name text DEFAULT NULL,
  p_player_name text DEFAULT NULL,
  p_mobile_number text DEFAULT NULL,
  p_payment_type text DEFAULT NULL,
  p_payment_ref text DEFAULT NULL,
  p_club_color text DEFAULT NULL,
  p_club_photo_url text DEFAULT NULL,
  p_player_photo_url text DEFAULT NULL,
  p_team_status text DEFAULT NULL
)
RETURNS public.teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_team_id text := trim(COALESCE(p_team_id, ''));
  v_result public.teams;
BEGIN
  PERFORM public._require_admin_session(p_token);

  IF v_team_id = '' THEN
    RAISE EXCEPTION 'Team ID is required.';
  END IF;

  UPDATE public.teams
  SET
    club_name = COALESCE(NULLIF(trim(p_club_name), ''), club_name),
    club_initials = CASE
      WHEN p_club_name IS NOT NULL AND trim(p_club_name) <> ''
        THEN public._make_club_initials(trim(p_club_name))
      ELSE club_initials
    END,
    player_name = COALESCE(NULLIF(trim(p_player_name), ''), player_name),
    mobile_number = COALESCE(p_mobile_number, mobile_number),
    payment_type = COALESCE(NULLIF(trim(p_payment_type), ''), payment_type),
    payment_ref = COALESCE(p_payment_ref, payment_ref),
    club_color = COALESCE(NULLIF(trim(p_club_color), ''), club_color),
    club_photo_url = CASE
      WHEN p_club_photo_url IS NULL THEN club_photo_url
      ELSE left(p_club_photo_url, 2500000)
    END,
    player_photo_url = CASE
      WHEN p_player_photo_url IS NULL THEN player_photo_url
      ELSE left(p_player_photo_url, 2500000)
    END,
    status = CASE
      WHEN p_team_status IN ('ACTIVE', 'INACTIVE') THEN p_team_status
      ELSE status
    END
  WHERE team_id = v_team_id
  RETURNING * INTO v_result;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team "%" not found.', v_team_id;
  END IF;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_admin_update_team(
  text, text, text, text, text, text, text, text, text, text, text
) TO anon, authenticated;

-- Upgrade rpc_admin_save_account so '' clears club_photo_url / player_photo_url while NULL keeps existing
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

    IF COALESCE(v_team_id, v_existing.team_id) IS NOT NULL THEN
      UPDATE public.teams
      SET club_name = COALESCE(NULLIF(trim(p_club_name), ''), club_name),
          club_initials = CASE
            WHEN p_club_name IS NOT NULL AND trim(p_club_name) <> ''
              THEN public._make_club_initials(trim(p_club_name))
            ELSE club_initials
          END,
          player_name = COALESCE(NULLIF(trim(p_player_name), ''), player_name),
          mobile_number = COALESCE(p_mobile_number, mobile_number),
          payment_type = COALESCE(NULLIF(trim(p_payment_type), ''), payment_type),
          payment_ref = COALESCE(p_payment_ref, payment_ref),
          club_photo_url = CASE
            WHEN p_club_photo_url IS NULL THEN club_photo_url
            ELSE left(p_club_photo_url, 2500000)
          END,
          player_photo_url = CASE
            WHEN p_player_photo_url IS NULL THEN player_photo_url
            ELSE left(p_player_photo_url, 2500000)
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
