# PitchPulse OS — Supabase Migrations

Run these SQL scripts in order inside the Supabase SQL Editor (or via `supabase db push`):

1. **`migrations/001_init_pitchpulse.sql`** *(Required for Supabase Auth + RLS)*
   - Creates `teams`, `matches`, `settings`, `rules` (`ENABLED` / `DISABLED`), `hall_of_fame`, and `user_profiles`.
   - Enables Row-Level Security on every table with `public.is_admin()` and `public.my_team_id()` (`SECURITY DEFINER`, `SET search_path = public`).
   - Allows public `SELECT` on tournament tables; restricts `user_profiles` reads to self or admin.
   - Grants full `ALL` writes to admins, plus guarded team-owner `UPDATE` on their own `teams` row.
   - Provides `submit_team_match_result(p_match_id, p_home_score, p_away_score)` with ownership verification, `Asia/Dhaka` match-day validation, and permanent lock-after-submit.

2. **`migrations/002_portal_pin_rpc.sql`** *(Optional / Parallel Custom PIN & Session RPC Flow)*
   - Creates `portal_accounts` (bcrypt PIN hashes via `pgcrypto`) and `portal_sessions` (SHA-256 token hashes) with RLS enabled and no public policies.
   - Revokes direct `INSERT`/`UPDATE`/`DELETE`/`TRUNCATE` on `teams`, `matches`, and `settings` for `anon`/`authenticated`.
   - Provides `portal_login`, `portal_logout`, `auto_promote_todays_matches`, `rpc_submit_match_result`, and `rpc_admin_set_match_result` with explicit `GRANT EXECUTE` permissions.
   - Seed accounts manually using strong unique PINs (never commit plaintext PINs):
     ```sql
     INSERT INTO public.portal_accounts (account_id, role, team_id, pin_hash)
     VALUES ('admin-main', 'ADMIN', NULL, crypt('<STRONG_ADMIN_PIN>', gen_salt('bf')));
     ```

Client helpers in `src/services/supabaseRepository.ts` keep all session tokens strictly in JavaScript memory (never `localStorage` or `sessionStorage`) and clear them on logout or page close.
