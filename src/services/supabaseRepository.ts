import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getDhakaDateString, normalizeDhakaDate } from '../lib/dhakaTime';
import { stripFaceFocus } from '../lib/faceFocus';
import { uploadMediaIfDataUrl } from '../lib/mediaStorage';
import { isReservedRuleCategory } from '../lib/rulesConfig';
import {
  buildGroupStageFixtures,
  buildRoundRobinPairs,
  computeStandings,
} from '../lib/tournamentMath';
import type {
  ChampionMode,
  HallOfFameEntry,
  MatchRecord,
  MatchStage,
  MatchStatus,
  PairingFormat,
  PortalUserRow,
  RuleItem,
  Team,
  TournamentSnapshot,
  TournamentStatus,
  UserProfile,
} from '../types/tournament';
import type {
  GenerateFixturesPayload,
  LinkTeamPayload,
  RegisterTeamPayload,
  SaveAccountPayload,
  SaveMatchPayload,
  SaveRulePayload,
  SnapshotTable,
  TournamentRepository,
  UpdateSettingsPayload,
  UpdateTeamPayload,
} from './repository';

export interface PortalSessionInfo {
  accountId: string;
  role: 'ADMIN' | 'TEAM';
  teamId: string | null;
  expiresAt: string;
}

// Strictly in-memory session storage — never cached in localStorage or sessionStorage.
let inMemoryPortalToken: string | null = null;
let inMemoryPortalSession: PortalSessionInfo | null = null;
let unloadBound = false;
let singletonClient: SupabaseClient | null = null;
let lastAutoPromoteAttemptMs = 0;

const ALL_SNAPSHOT_TABLES: SnapshotTable[] = [
  'teams',
  'matches',
  'settings',
  'rules',
  'hall_of_fame',
];

const REALTIME_DEBOUNCE_MS = 700;

interface CachedSnapshotTables {
  teams: Team[];
  matches: MatchRecord[];
  settings: TournamentSnapshot['settings'];
  allRules: RuleItem[];
  hallOfFame: HallOfFameEntry[];
}

let cachedTables: CachedSnapshotTables | null = null;
let inFlightRequest: {
  tables: Set<SnapshotTable>;
  promise: Promise<TournamentSnapshot>;
} | null = null;

function bindUnloadCleanup(): void {
  if (unloadBound || typeof window === 'undefined') return;
  unloadBound = true;
  const wipe = () => {
    inMemoryPortalToken = null;
    inMemoryPortalSession = null;
  };
  window.addEventListener('pagehide', wipe);
  window.addEventListener('beforeunload', wipe);
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() &&
      (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim(),
  );
}

/**
 * Returns a singleton Supabase client configured with persistSession: false so auth tokens
 * never enter localStorage or sessionStorage.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (singletonClient) return singletonClient;
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
  if (!url || !anonKey) return null;

  bindUnloadCleanup();

  singletonClient = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  return singletonClient;
}

export function createEphemeralSupabaseClient(): SupabaseClient | null {
  return getSupabaseClient();
}

export function getInMemoryPortalSession(): PortalSessionInfo | null {
  if (!inMemoryPortalToken || !inMemoryPortalSession) return null;
  if (new Date(inMemoryPortalSession.expiresAt).getTime() <= Date.now()) {
    clearInMemoryPortalSession();
    return null;
  }
  return inMemoryPortalSession;
}

export function clearInMemoryPortalSession(): void {
  inMemoryPortalToken = null;
  inMemoryPortalSession = null;
}

function requireClient(): SupabaseClient {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) are missing.');
  }
  return client;
}

function formatRpcError(err: { message?: string; code?: string }, fnName: string): Error {
  const msg = err.message ?? 'Database request failed.';
  if (err.code === 'PGRST202' || msg.includes(fnName)) {
    const migration =
      fnName === 'rpc_admin_reset_season'
        ? '007_season_reset_rpc.sql'
        : fnName === 'rpc_admin_set_team_groups'
          ? '008_world_cup_group_format.sql'
          : fnName === 'rpc_admin_update_team'
            ? '010_admin_team_photo_edit.sql'
            : fnName.includes('hall_of_fame') || fnName === 'rpc_admin_archive_champion'
              ? '006_hall_of_fame_photos.sql'
              : '005_full_admin_and_registration_rpcs.sql';
    return new Error(
      `This feature requires running supabase/migrations/${migration} in your Supabase SQL Editor first.`,
    );
  }
  return new Error(msg);
}

function requireAdminToken(): string {
  const session = getInMemoryPortalSession();
  if (!session || !inMemoryPortalToken || session.role !== 'ADMIN') {
    throw new Error('Admin session required. Please sign in with your Admin UID and PIN.');
  }
  return inMemoryPortalToken;
}

const DEFAULT_SETTINGS = {
  id: 1,
  tournamentName: 'Efootball Super League Season 2',
  seasonLabel: 'Season 2',
  tournamentFormat: 'DOUBLE_ROUND_ROBIN',
  championMode: 'KNOCKOUT' as ChampionMode,
  tournamentStatus: 'ACTIVE' as TournamentStatus,
  finalMatchId: null as string | null,
  registrationOpensAt: '2026-12-07T07:00:00+06:00',
  giftNote:
    'League Champion receives an exciting championship gift presented by Tournament Admin Md. Julhash Uddin.',
  adminName: 'Md. Julhash Uddin',
  startDate: null as string | null,
  regActive: undefined as boolean | undefined,
  regSeasonTitle: 'Season 2',
  regStart: null as string | null,
  regEnd: null as string | null,
  groupCount: 2,
  advancePerGroup: 2,
  heroDescription: '',
};

export const supabaseTournamentRepository: TournamentRepository = {
  async getSnapshot(changedTables?: SnapshotTable[]): Promise<TournamentSnapshot> {
    const client = requireClient();

    const requested = new Set<SnapshotTable>(
      !cachedTables || !changedTables || changedTables.length === 0
        ? ALL_SNAPSHOT_TABLES
        : changedTables,
    );

    if (inFlightRequest) {
      let covered = true;
      for (const table of requested) {
        if (!inFlightRequest.tables.has(table)) {
          covered = false;
          break;
        }
      }
      if (covered) {
        return inFlightRequest.promise;
      }
      try {
        await inFlightRequest.promise;
      } catch {
        // Proceed to fetch requested tables below.
      }
    }

    const tablesToFetch = new Set<SnapshotTable>(
      !cachedTables ? ALL_SNAPSHOT_TABLES : requested,
    );
    const shouldFetch = (table: SnapshotTable) => !cachedTables || tablesToFetch.has(table);

    const requestPromise = (async (): Promise<TournamentSnapshot> => {
      const [teamsRes, matchesRes, settingsRes, rulesRes, hofRes] = await Promise.all([
        shouldFetch('teams')
          ? client.from('teams').select('*').order('club_name', { ascending: true })
          : Promise.resolve(null),
        shouldFetch('matches')
          ? client
              .from('matches')
              .select('*')
              .order('match_date', { ascending: true })
              .order('match_time', { ascending: true })
              .order('match_id', { ascending: true })
          : Promise.resolve(null),
        shouldFetch('settings')
          ? client.from('settings').select('*').eq('id', 1).maybeSingle()
          : Promise.resolve(null),
        shouldFetch('rules')
          ? client.from('rules').select('*').order('display_order', { ascending: true })
          : Promise.resolve(null),
        shouldFetch('hall_of_fame')
          ? client.from('hall_of_fame').select('*').order('id', { ascending: false })
          : Promise.resolve(null),
      ]);

      if (teamsRes?.error) throw new Error(teamsRes.error.message);
      if (matchesRes?.error) throw new Error(matchesRes.error.message);
      if (settingsRes?.error) throw new Error(settingsRes.error.message);
      if (rulesRes?.error) throw new Error(rulesRes.error.message);
      if (hofRes?.error) throw new Error(hofRes.error.message);

      const prev = cachedTables;

      const teams: Team[] = teamsRes
        ? (teamsRes.data ?? []).map((t: Record<string, unknown>) => ({
            teamId: String(t.team_id),
            clubName: String(t.club_name ?? ''),
            playerName: String(t.player_name ?? ''),
            efootballUserId: String(t.efootball_user_id ?? ''),
            clubInitials: String(t.club_initials ?? 'FC'),
            clubColor: String(t.club_color ?? '#00F0FF'),
            clubAccent: String(t.club_accent ?? '#F5B700'),
            clubPhotoUrl: String(t.club_photo_url ?? ''),
            playerPhotoUrl: String(t.player_photo_url ?? ''),
            status: String(t.status ?? 'ACTIVE'),
            ownerUserId: t.owner_user_id ? String(t.owner_user_id) : null,
            mobileNumber: t.mobile_number ? String(t.mobile_number) : '',
            paymentType: t.payment_type ? String(t.payment_type) : 'Free',
            paymentRef: t.payment_ref ? String(t.payment_ref) : '',
            groupName: t.group_name ? String(t.group_name).toUpperCase() : '',
          }))
        : (prev?.teams ?? []);

      const dhakaToday = getDhakaDateString(new Date(), 0);

      let matches: MatchRecord[];
      if (matchesRes) {
        matches = (matchesRes.data ?? []).map((m: Record<string, unknown>) => ({
          matchId: String(m.match_id),
          stage: String(m.stage ?? 'LEAGUE') as MatchStage,
          groupName: m.group_name ? String(m.group_name).toUpperCase() : '',
          roundNumber: Number(m.round_number ?? 1),
          matchDate: normalizeDhakaDate(String(m.match_date)),
          matchTime: String(m.match_time ?? '21:00'),
          homeTeamId: String(m.home_team_id),
          awayTeamId: String(m.away_team_id),
          homeScore:
            m.home_score === null || m.home_score === undefined ? null : Number(m.home_score),
          awayScore:
            m.away_score === null || m.away_score === undefined ? null : Number(m.away_score),
          matchStatus: String(m.match_status ?? 'Upcoming') as MatchStatus,
          isLocked: Boolean(m.is_locked),
          submittedBy: m.submitted_by ? String(m.submitted_by) : null,
          submissionDate: m.submission_date ? String(m.submission_date) : null,
          updatedBy: m.updated_by ? String(m.updated_by) : null,
          updatedAt: m.updated_at ? String(m.updated_at) : new Date().toISOString(),
        }));

        const hasUpcomingToday = matches.some(
          (m) => m.matchDate === dhakaToday && m.matchStatus === 'Upcoming',
        );
        if (hasUpcomingToday && Date.now() - lastAutoPromoteAttemptMs > 15_000) {
          try {
            const promoted = await autoPromoteTodaysMatches(client);
            if (promoted > 0) {
              lastAutoPromoteAttemptMs = 0;
              for (const m of matches) {
                if (m.matchDate === dhakaToday && m.matchStatus === 'Upcoming') {
                  m.matchStatus = 'Live';
                }
              }
            } else {
              lastAutoPromoteAttemptMs = Date.now();
            }
          } catch {
            lastAutoPromoteAttemptMs = Date.now();
          }
        }
      } else {
        matches = prev?.matches ?? [];
      }

      const settings: TournamentSnapshot['settings'] = settingsRes
        ? (() => {
            const s = settingsRes.data as Record<string, unknown> | null;
            return s
              ? {
                  id: Number(s.id ?? 1),
                  tournamentName: String(s.tournament_name ?? DEFAULT_SETTINGS.tournamentName),
                  seasonLabel: String(s.season_label ?? DEFAULT_SETTINGS.seasonLabel),
                  tournamentFormat:
                    String(s.tournament_format ?? 'KNOCKOUT') === 'GROUP_KNOCKOUT'
                      ? 'WORLD_CUP_GROUPS'
                      : 'DOUBLE_ROUND_ROBIN',
                  championMode: String(s.tournament_format ?? 'KNOCKOUT') as ChampionMode,
                  tournamentStatus: String(s.tournament_status ?? 'ACTIVE') as TournamentStatus,
                  finalMatchId: s.final_match_id ? String(s.final_match_id) : null,
                  registrationOpensAt: String(
                    s.registration_opens_at ?? DEFAULT_SETTINGS.registrationOpensAt,
                  ),
                  giftNote: String(s.gift_note ?? DEFAULT_SETTINGS.giftNote),
                  adminName: String(s.admin_name ?? DEFAULT_SETTINGS.adminName),
                  startDate: s.start_date ? normalizeDhakaDate(String(s.start_date)) : null,
                  regActive: typeof s.reg_active === 'boolean' ? s.reg_active : undefined,
                  regSeasonTitle: s.reg_season_title
                    ? String(s.reg_season_title)
                    : String(s.season_label ?? 'Season 2'),
                  regStart: s.reg_start ? String(s.reg_start) : null,
                  regEnd: s.reg_end ? String(s.reg_end) : null,
                  groupCount: s.group_count === 4 || s.group_count === 8 ? Number(s.group_count) : 2,
                  advancePerGroup: s.advance_per_group === 1 ? 1 : 2,
                  heroDescription: typeof s.hero_description === 'string' ? s.hero_description : '',
                }
              : DEFAULT_SETTINGS;
          })()
        : (prev?.settings ?? DEFAULT_SETTINGS);

      const allRules: RuleItem[] = rulesRes
        ? (rulesRes.data ?? []).map((r: Record<string, unknown>) => ({
            id: Number(r.id),
            displayOrder: Number(r.display_order ?? 1),
            category: String(r.category ?? 'General'),
            title: String(r.title ?? ''),
            body: String(r.body ?? ''),
            status: String(r.status ?? 'ENABLED'),
          }))
        : (prev?.allRules ?? []);

      const hallOfFame: HallOfFameEntry[] = hofRes
        ? (hofRes.data ?? []).map((h: Record<string, unknown>) => ({
            id: Number(h.id),
            seasonLabel: String(h.season_label ?? ''),
            clubName: String(h.club_name ?? ''),
            playerName: String(h.player_name ?? ''),
            runnerUpClub: String(h.runner_up_club ?? ''),
            runnerUpPlayer: String(h.runner_up_player ?? ''),
            photoUrl: String(h.photo_url ?? ''),
            clubPhotoUrl: String(h.club_photo_url ?? ''),
            runnerUpPhotoUrl: String(h.runner_up_photo_url ?? ''),
            runnerUpClubPhotoUrl: String(h.runner_up_club_photo_url ?? ''),
            scoreline: String(h.scoreline ?? ''),
            notes: String(h.notes ?? ''),
          }))
        : (prev?.hallOfFame ?? []);

      cachedTables = { teams, matches, settings, allRules, hallOfFame };

      const rules = allRules.filter(
        (r) => r.status !== 'DISABLED' && !isReservedRuleCategory(r.category),
      );
      const standings = computeStandings(teams, matches);
      const completed = matches.filter((m) => m.matchStatus === 'Completed');
      const totalGoals = completed.reduce(
        (sum, m) => sum + (m.homeScore ?? 0) + (m.awayScore ?? 0),
        0,
      );
      const liveCount = matches.filter((m) => m.matchStatus === 'Live').length;

      return {
        dhakaToday,
        dhakaTomorrow: getDhakaDateString(new Date(), 1),
        dhakaYesterday: getDhakaDateString(new Date(), -1),
        settings,
        teams,
        matches,
        standings,
        rules,
        allRules,
        hallOfFame,
        kpis: {
          totalTeams: teams.length,
          totalMatches: matches.length,
          matchesPlayed: completed.length,
          totalGoals,
          liveCount,
          leader: standings[0] ?? null,
        },
      };
    })();

    const currentEntry = { tables: tablesToFetch, promise: requestPromise };
    inFlightRequest = currentEntry;

    try {
      return await requestPromise;
    } finally {
      if (inFlightRequest === currentEntry) {
        inFlightRequest = null;
      }
    }
  },

  async getProfile(): Promise<UserProfile> {
    const portal = getInMemoryPortalSession();
    if (portal) {
      return {
        uid: portal.accountId,
        email: portal.accountId,
        displayName: portal.accountId,
        role: portal.role === 'ADMIN' ? 'admin' : 'player',
        linkedTeamId: portal.teamId,
      };
    }

    const client = requireClient();
    const { data: userData, error: userErr } = await client.auth.getUser();
    if (userErr || !userData.user) {
      throw new Error('Please sign in first.');
    }
    const uid = userData.user.id;
    const email = userData.user.email ?? '';
    const displayName =
      typeof userData.user.user_metadata?.full_name === 'string'
        ? userData.user.user_metadata.full_name
        : email.split('@')[0] || 'Player';

    const { data: prof } = await client
      .from('user_profiles')
      .select('role, team_id')
      .eq('user_id', uid)
      .maybeSingle();

    const isAdmin = prof?.role === 'ADMIN';
    return {
      uid,
      email,
      displayName,
      role: isAdmin ? 'admin' : 'player',
      linkedTeamId: prof?.team_id ? String(prof.team_id) : null,
    };
  },

  async linkTeam(payload: LinkTeamPayload): Promise<void> {
    const client = requireClient();
    const { data: userData } = await client.auth.getUser();
    if (!userData.user) throw new Error('Please sign in first.');

    const [clubPhotoUrl, playerPhotoUrl] = await Promise.all([
      uploadMediaIfDataUrl(client, payload.clubPhotoUrl, 'clubs'),
      uploadMediaIfDataUrl(client, payload.playerPhotoUrl, 'players'),
    ]);

    if (payload.mode === 'claim' && payload.teamId) {
      const { error } = await client
        .from('teams')
        .update({
          efootball_user_id: payload.efootballUserId ?? '',
          club_photo_url: clubPhotoUrl ?? '',
          player_photo_url: playerPhotoUrl ?? '',
        })
        .eq('team_id', payload.teamId);
      if (error) {
        throw new Error(
          'Team assignment requires an admin to link your account in user_profiles or teams.owner_user_id.',
        );
      }
      return;
    }

    if (payload.mode === 'create' && payload.clubName && payload.playerName) {
      const { count } = await client.from('teams').select('*', { count: 'exact', head: true });
      const teamId = `TM-${String((count ?? 0) + 1).padStart(2, '0')}`;
      const initials =
        payload.clubName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() ?? '')
          .join('') || 'FC';

      const { error } = await client.from('teams').insert({
        team_id: teamId,
        club_name: payload.clubName,
        player_name: payload.playerName,
        efootball_user_id: payload.efootballUserId ?? '',
        club_initials: initials,
        club_color: payload.clubColor ?? '#00F0FF',
        club_accent: '#F5B700',
        club_photo_url: clubPhotoUrl ?? '',
        player_photo_url: playerPhotoUrl ?? '',
        status: 'ACTIVE',
        owner_user_id: userData.user.id,
      });
      if (error) throw new Error(error.message);
    }
  },

  async registerPublicTeam(
    payload: RegisterTeamPayload,
  ): Promise<{ teamId: string; accountId: string }> {
    const client = requireClient();
    const [clubPhotoUrl, playerPhotoUrl] = await Promise.all([
      uploadMediaIfDataUrl(client, payload.clubPhotoUrl, 'clubs'),
      uploadMediaIfDataUrl(client, payload.playerPhotoUrl, 'players'),
    ]);
    const { data, error } = await client.rpc('rpc_public_register_team', {
      p_player_name: payload.playerName,
      p_club_name: payload.clubName,
      p_account_id: payload.accountId,
      p_pin: payload.pin,
      p_mobile_number: payload.mobileNumber,
      p_payment_type: payload.paymentType,
      p_payment_ref: payload.paymentRef,
      p_club_photo_url: clubPhotoUrl ?? '',
      p_player_photo_url: playerPhotoUrl ?? '',
    });
    if (error) throw formatRpcError(error, 'rpc_public_register_team');
    const row = data as { team_id: string; account_id: string };
    return { teamId: row.team_id, accountId: row.account_id };
  },

  async listPortalAccounts(): Promise<PortalUserRow[]> {
    const client = requireClient();
    const token = requireAdminToken();
    const { data, error } = await client.rpc('rpc_admin_list_accounts', { p_token: token });
    if (error) throw formatRpcError(error, 'rpc_admin_list_accounts');
    const rows = Array.isArray(data) ? data : [];
    return rows.map((r: Record<string, unknown>) => ({
      accountId: String(r.account_id ?? ''),
      role: String(r.role ?? 'TEAM') as 'ADMIN' | 'TEAM',
      teamId: r.team_id ? String(r.team_id) : null,
      clubName: String(r.club_name ?? ''),
      playerName: String(r.player_name ?? ''),
      efootballUserId: String(r.efootball_user_id ?? ''),
      mobileNumber: String(r.mobile_number ?? ''),
      paymentType: String(r.payment_type ?? 'Free'),
      paymentRef: String(r.payment_ref ?? ''),
      clubPhotoUrl: String(r.club_photo_url ?? ''),
      playerPhotoUrl: String(r.player_photo_url ?? ''),
      status: String(r.status ?? 'ACTIVE'),
      isActive: Boolean(r.is_active ?? true),
      createdAt: String(r.created_at ?? ''),
    }));
  },

  async adminRegisterTeam(
    payload: RegisterTeamPayload,
  ): Promise<{ teamId: string; accountId: string }> {
    const client = requireClient();
    const token = requireAdminToken();
    const [clubPhotoUrl, playerPhotoUrl] = await Promise.all([
      uploadMediaIfDataUrl(client, payload.clubPhotoUrl, 'clubs'),
      uploadMediaIfDataUrl(client, payload.playerPhotoUrl, 'players'),
    ]);
    const { data, error } = await client.rpc('rpc_admin_register_team', {
      p_token: token,
      p_player_name: payload.playerName,
      p_club_name: payload.clubName,
      p_account_id: payload.accountId,
      p_pin: payload.pin,
      p_mobile_number: payload.mobileNumber,
      p_payment_type: payload.paymentType,
      p_payment_ref: payload.paymentRef,
      p_club_photo_url: clubPhotoUrl ?? '',
      p_player_photo_url: playerPhotoUrl ?? '',
      p_club_color: payload.clubColor ?? '#00F0FF',
    });
    if (error) throw formatRpcError(error, 'rpc_admin_register_team');
    const row = data as { team_id: string; account_id: string };
    return { teamId: row.team_id, accountId: row.account_id };
  },

  async adminUpdateTeam(payload: UpdateTeamPayload): Promise<void> {
    const client = requireClient();
    const token = requireAdminToken();
    const [clubPhotoUrl, playerPhotoUrl] = await Promise.all([
      uploadMediaIfDataUrl(client, payload.clubPhotoUrl, 'clubs'),
      uploadMediaIfDataUrl(client, payload.playerPhotoUrl, 'players'),
    ]);
    const { error } = await client.rpc('rpc_admin_update_team', {
      p_token: token,
      p_team_id: payload.teamId,
      p_club_name: payload.clubName ?? null,
      p_player_name: payload.playerName ?? null,
      p_mobile_number: payload.mobileNumber ?? null,
      p_payment_type: payload.paymentType ?? null,
      p_payment_ref: payload.paymentRef ?? null,
      p_club_color: payload.clubColor ?? null,
      p_club_photo_url: clubPhotoUrl === undefined ? null : clubPhotoUrl,
      p_player_photo_url: playerPhotoUrl === undefined ? null : playerPhotoUrl,
      p_team_status: payload.teamStatus ?? null,
    });

    if (!error) return;

    // If migration 010 isn't applied yet, gracefully fall back to rpc_admin_save_account
    // for teams that already have a linked portal account (supports photo upload/replace).
    if (error.code === 'PGRST202' || (error.message ?? '').includes('rpc_admin_update_team')) {
      const clearingPhoto = clubPhotoUrl === '' || playerPhotoUrl === '';
      if (clearingPhoto) {
        throw formatRpcError(error, 'rpc_admin_update_team');
      }

      const accounts = await this.listPortalAccounts();
      const linked = accounts.find((a) => a.teamId === payload.teamId);
      if (!linked) {
        throw formatRpcError(error, 'rpc_admin_update_team');
      }

      const { error: saveErr } = await client.rpc('rpc_admin_save_account', {
        p_token: token,
        p_account_id: linked.accountId,
        p_role: linked.role,
        p_team_id: linked.teamId,
        p_pin: '',
        p_is_active: linked.isActive,
        p_club_name: payload.clubName ?? null,
        p_player_name: payload.playerName ?? null,
        p_mobile_number: payload.mobileNumber ?? null,
        p_payment_type: payload.paymentType ?? null,
        p_payment_ref: payload.paymentRef ?? null,
        p_club_photo_url: clubPhotoUrl ?? null,
        p_player_photo_url: playerPhotoUrl ?? null,
        p_team_status: payload.teamStatus ?? null,
      });
      if (saveErr) throw formatRpcError(saveErr, 'rpc_admin_save_account');
      return;
    }

    throw formatRpcError(error, 'rpc_admin_update_team');
  },

  async savePortalAccount(payload: SaveAccountPayload): Promise<void> {
    const client = requireClient();
    const token = requireAdminToken();
    const [clubPhotoUrl, playerPhotoUrl] = await Promise.all([
      uploadMediaIfDataUrl(client, payload.clubPhotoUrl, 'clubs'),
      uploadMediaIfDataUrl(client, payload.playerPhotoUrl, 'players'),
    ]);
    const { error } = await client.rpc('rpc_admin_save_account', {
      p_token: token,
      p_account_id: payload.accountId,
      p_role: payload.role,
      p_team_id: payload.teamId ?? null,
      p_pin: payload.pin ?? '',
      p_is_active: payload.isActive ?? true,
      p_club_name: payload.clubName ?? null,
      p_player_name: payload.playerName ?? null,
      p_mobile_number: payload.mobileNumber ?? null,
      p_payment_type: payload.paymentType ?? null,
      p_payment_ref: payload.paymentRef ?? null,
      p_club_photo_url: clubPhotoUrl ?? null,
      p_player_photo_url: playerPhotoUrl ?? null,
      p_team_status: payload.teamStatus ?? null,
    });
    if (error) throw formatRpcError(error, 'rpc_admin_save_account');
  },

  async deletePortalAccount(accountId: string): Promise<void> {
    const client = requireClient();
    const token = requireAdminToken();
    const { error } = await client.rpc('rpc_admin_delete_account', {
      p_token: token,
      p_account_id: accountId,
    });
    if (error) throw formatRpcError(error, 'rpc_admin_delete_account');
  },

  async submitScore(matchId: string, homeScore: number, awayScore: number): Promise<void> {
    const client = requireClient();
    if (getInMemoryPortalSession()) {
      await rpcSubmitMatchResult(client, matchId, homeScore, awayScore);
      return;
    }
    const { error } = await client.rpc('submit_team_match_result', {
      p_match_id: matchId,
      p_home_score: homeScore,
      p_away_score: awayScore,
    });
    if (error) throw new Error(error.message);
  },

  async saveMatch(payload: SaveMatchPayload): Promise<void> {
    const client = requireClient();
    const portal = getInMemoryPortalSession();
    if (portal && portal.role === 'ADMIN' && inMemoryPortalToken) {
      const { error } = await client.rpc('rpc_admin_upsert_match', {
        p_token: inMemoryPortalToken,
        p_match_id: payload.matchId?.trim() || null,
        p_stage: payload.stage,
        p_round_number: payload.roundNumber,
        p_match_date: normalizeDhakaDate(payload.matchDate),
        p_match_time: payload.matchTime,
        p_home_team_id: payload.homeTeamId,
        p_away_team_id: payload.awayTeamId,
        p_home_score: payload.homeScore,
        p_away_score: payload.awayScore,
        p_match_status: payload.matchStatus,
        p_submitted_by: payload.submittedBy ?? null,
        p_is_locked: payload.isLocked ?? payload.matchStatus === 'Completed',
        p_group_name: payload.stage === 'GROUP' ? (payload.groupName ?? '').toUpperCase() : '',
      });
      if (!error) return;
      // Fallback to legacy 13-arg RPC if migration 008 has not been executed yet
      if (
        payload.stage !== 'GROUP' &&
        payload.stage !== 'ROUND_OF_16' &&
        payload.stage !== 'QUARTER_FINAL' &&
        error.code === 'PGRST202'
      ) {
        const legacy = await client.rpc('rpc_admin_upsert_match', {
          p_token: inMemoryPortalToken,
          p_match_id: payload.matchId?.trim() || null,
          p_stage: payload.stage,
          p_round_number: payload.roundNumber,
          p_match_date: normalizeDhakaDate(payload.matchDate),
          p_match_time: payload.matchTime,
          p_home_team_id: payload.homeTeamId,
          p_away_team_id: payload.awayTeamId,
          p_home_score: payload.homeScore,
          p_away_score: payload.awayScore,
          p_match_status: payload.matchStatus,
          p_submitted_by: payload.submittedBy ?? null,
          p_is_locked: payload.isLocked ?? payload.matchStatus === 'Completed',
        });
        if (!legacy.error) return;
      }
      // Fallback to 002 RPC when only updating existing match scores
      if (payload.matchId?.trim() && (error.code === 'PGRST202' || error.message.includes('rpc_admin_upsert_match'))) {
        await rpcAdminSetMatchResult(
          client,
          payload.matchId.trim(),
          payload.homeScore,
          payload.awayScore,
          payload.matchStatus,
          payload.isLocked ?? payload.matchStatus === 'Completed',
        );
        return;
      }
      if (
        error.code === 'PGRST202' &&
        (payload.stage === 'GROUP' || payload.stage === 'ROUND_OF_16' || payload.stage === 'QUARTER_FINAL')
      ) {
        throw new Error(
          'World Cup Group stages require running supabase/migrations/008_world_cup_group_format.sql in your Supabase SQL Editor first.',
        );
      }
      throw formatRpcError(error, 'rpc_admin_upsert_match');
    }

    const { data: userData } = await client.auth.getUser();
    const actor = userData.user?.id ?? 'admin';
    const matchDate = normalizeDhakaDate(payload.matchDate);

    let matchId = payload.matchId?.trim();
    if (!matchId) {
      const { count } = await client.from('matches').select('*', { count: 'exact', head: true });
      matchId = `M-${String((count ?? 0) + 1).padStart(3, '0')}`;
    }

    const { error } = await client.from('matches').upsert({
      match_id: matchId,
      stage: payload.stage,
      group_name: payload.stage === 'GROUP' ? (payload.groupName ?? '').toUpperCase() : '',
      round_number: payload.roundNumber,
      match_date: matchDate,
      match_time: payload.matchTime,
      home_team_id: payload.homeTeamId,
      away_team_id: payload.awayTeamId,
      home_score: payload.homeScore,
      away_score: payload.awayScore,
      match_status: payload.matchStatus,
      is_locked: payload.isLocked ?? payload.matchStatus === 'Completed',
      submitted_by: payload.submittedBy ?? (payload.matchStatus === 'Completed' ? actor : null),
      submission_date: payload.matchStatus === 'Completed' ? getDhakaDateString() : null,
      updated_by: actor,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
  },

  async deleteMatch(matchId: string): Promise<void> {
    const client = requireClient();
    const portal = getInMemoryPortalSession();
    if (portal && portal.role === 'ADMIN' && inMemoryPortalToken) {
      const { error } = await client.rpc('rpc_admin_delete_match', {
        p_token: inMemoryPortalToken,
        p_match_id: matchId,
      });
      if (error) throw formatRpcError(error, 'rpc_admin_delete_match');
      return;
    }
    const { error } = await client.from('matches').delete().eq('match_id', matchId);
    if (error) throw new Error(error.message);
  },

  async generateFixtures(payload: GenerateFixturesPayload): Promise<{ createdCount: number }> {
    const client = requireClient();
    const startNorm = normalizeDhakaDate(payload.startDate);
    const endNorm = normalizeDhakaDate(payload.endDate);
    if (endNorm < startNorm) {
      throw new Error('End date must be on or after the start date.');
    }

    const isGroupMode = payload.mode === 'GROUP';

    let pairs: Array<{
      stage: 'LEAGUE' | 'GROUP';
      groupName: string;
      roundNumber: number;
      matchDate: string;
      matchTime: string;
      homeTeamId: string;
      awayTeamId: string;
    }> = [];

    if (isGroupMode) {
      const snap = await this.getSnapshot(['teams', 'settings']);
      const groupCount = payload.groupCount ?? snap.settings.groupCount ?? 2;
      const generated = buildGroupStageFixtures(
        snap.teams,
        groupCount,
        payload.legs,
        startNorm,
        payload.matchesPerDay,
      );
      if (generated.length === 0) {
        throw new Error('Assign at least 2 active teams per group before generating group fixtures.');
      }
      pairs = generated;
    } else {
      const { data: teamRows, error: teamErr } = await client
        .from('teams')
        .select('team_id')
        .eq('status', 'ACTIVE')
        .order('club_name', { ascending: true });
      if (teamErr) throw new Error(teamErr.message);

      const teamIds = (teamRows ?? []).map((t: { team_id: string }) => t.team_id);
      if (teamIds.length < 2) {
        throw new Error('At least 2 active teams are required to generate fixtures.');
      }
      pairs = buildRoundRobinPairs(teamIds, payload.legs, startNorm, payload.matchesPerDay).map(
        (p) => ({ stage: 'LEAGUE' as const, groupName: '', ...p }),
      );
    }

    const lastDate = pairs[pairs.length - 1]?.matchDate;
    if (lastDate && lastDate > endNorm) {
      throw new Error(`Date range is too short. Extend end date to at least ${lastDate}.`);
    }

    const portal = getInMemoryPortalSession();
    if (portal && portal.role === 'ADMIN' && inMemoryPortalToken) {
      const { data, error } = await client.rpc('rpc_admin_generate_fixtures', {
        p_token: inMemoryPortalToken,
        p_replace_league: payload.replaceLeague,
        p_fixtures: pairs.map((p) => ({
          stage: p.stage,
          group_name: p.groupName,
          round_number: p.roundNumber,
          match_date: p.matchDate,
          match_time: p.matchTime,
          home_team_id: p.homeTeamId,
          away_team_id: p.awayTeamId,
        })),
      });
      if (error) throw formatRpcError(error, 'rpc_admin_generate_fixtures');
      const res = data as { created_count?: number } | null;
      return { createdCount: Number(res?.created_count ?? pairs.length) };
    }

    if (payload.replaceLeague) {
      const { error: delErr } = await client
        .from('matches')
        .delete()
        .eq('stage', isGroupMode ? 'GROUP' : 'LEAGUE');
      if (delErr) throw new Error(delErr.message);
    }

    const { count } = await client.from('matches').select('*', { count: 'exact', head: true });
    const offset = count ?? 0;

    const { data: userData } = await client.auth.getUser();
    const actor = userData.user?.id ?? 'admin';

    const rows = pairs.map((p, idx) => ({
      match_id: `M-${String(offset + idx + 1).padStart(3, '0')}`,
      stage: p.stage,
      group_name: p.groupName,
      round_number: p.roundNumber,
      match_date: p.matchDate,
      match_time: p.matchTime,
      home_team_id: p.homeTeamId,
      away_team_id: p.awayTeamId,
      home_score: null,
      away_score: null,
      match_status: 'Upcoming',
      is_locked: false,
      updated_by: actor,
    }));

    const { error: insErr } = await client.from('matches').insert(rows);
    if (insErr) throw new Error(insErr.message);
    return { createdCount: rows.length };
  },

  async setTeamGroups(assignments: Array<{ teamId: string; groupName: string }>): Promise<{ updatedCount: number }> {
    const client = requireClient();
    const token = requireAdminToken();
    const { data, error } = await client.rpc('rpc_admin_set_team_groups', {
      p_token: token,
      p_assignments: assignments.map((a) => ({
        team_id: a.teamId,
        group_name: a.groupName.trim().toUpperCase(),
      })),
    });
    if (error) throw formatRpcError(error, 'rpc_admin_set_team_groups');
    const res = (data ?? {}) as Record<string, unknown>;
    return { updatedCount: Number(res.updated_count ?? assignments.length) };
  },

  async generateRoundOf16(matchDate: string): Promise<void> {
    const client = requireClient();
    const normDate = normalizeDhakaDate(matchDate);
    const token = requireAdminToken();
    const { error } = await client.rpc('rpc_admin_generate_knockout', {
      p_token: token,
      p_stage: 'ROUND_OF_16',
      p_match_date: normDate,
      p_pairing_format: '1v4_2v3',
    });
    if (error) {
      if (error.message.includes('Invalid knockout stage')) {
        throw new Error(
          'Round of 16 requires running supabase/migrations/008_world_cup_group_format.sql in your Supabase SQL Editor first.',
        );
      }
      throw formatRpcError(error, 'rpc_admin_generate_knockout');
    }
  },

  async generateQuarterFinals(matchDate: string): Promise<void> {
    const client = requireClient();
    const normDate = normalizeDhakaDate(matchDate);
    const token = requireAdminToken();
    const { error } = await client.rpc('rpc_admin_generate_knockout', {
      p_token: token,
      p_stage: 'QUARTER_FINAL',
      p_match_date: normDate,
      p_pairing_format: '1v4_2v3',
    });
    if (error) {
      if (error.message.includes('Invalid knockout stage')) {
        throw new Error(
          'Quarter-Finals require running supabase/migrations/008_world_cup_group_format.sql in your Supabase SQL Editor first.',
        );
      }
      throw formatRpcError(error, 'rpc_admin_generate_knockout');
    }
  },

  async generateSemiFinals(matchDate: string, pairingFormat: PairingFormat = '1v4_2v3'): Promise<void> {
    const client = requireClient();
    const normDate = normalizeDhakaDate(matchDate);
    const portal = getInMemoryPortalSession();
    if (portal && portal.role === 'ADMIN' && inMemoryPortalToken) {
      const { error } = await client.rpc('rpc_admin_generate_knockout', {
        p_token: inMemoryPortalToken,
        p_stage: 'SEMI_FINAL',
        p_match_date: normDate,
        p_pairing_format: pairingFormat,
      });
      if (error) throw formatRpcError(error, 'rpc_admin_generate_knockout');
      return;
    }

    const snap = await this.getSnapshot(['teams', 'matches']);
    if (snap.standings.length < 4) {
      throw new Error('At least 4 teams are required for semi-finals.');
    }
    const [s1, s2, s3, s4] = snap.standings;
    const { data: userData } = await client.auth.getUser();
    const actor = userData.user?.id ?? 'admin';
    const sf1Away = pairingFormat === '1v3_2v4' ? s3 : s4;
    const sf2Away = pairingFormat === '1v3_2v4' ? s4 : s3;

    const { error } = await client.from('matches').upsert([
      {
        match_id: 'SF-1',
        stage: 'SEMI_FINAL',
        round_number: 90,
        match_date: normDate,
        match_time: '20:30',
        home_team_id: s1.team.teamId,
        away_team_id: sf1Away.team.teamId,
        home_score: null,
        away_score: null,
        match_status: 'Upcoming',
        is_locked: false,
        updated_by: actor,
      },
      {
        match_id: 'SF-2',
        stage: 'SEMI_FINAL',
        round_number: 90,
        match_date: normDate,
        match_time: '21:30',
        home_team_id: s2.team.teamId,
        away_team_id: sf2Away.team.teamId,
        home_score: null,
        away_score: null,
        match_status: 'Upcoming',
        is_locked: false,
        updated_by: actor,
      },
    ]);
    if (error) throw new Error(error.message);
  },

  async generateGrandFinal(matchDate: string): Promise<void> {
    const client = requireClient();
    const normDate = normalizeDhakaDate(matchDate);
    const portal = getInMemoryPortalSession();
    if (portal && portal.role === 'ADMIN' && inMemoryPortalToken) {
      const { error } = await client.rpc('rpc_admin_generate_knockout', {
        p_token: inMemoryPortalToken,
        p_stage: 'FINAL',
        p_match_date: normDate,
        p_pairing_format: '1v4_2v3',
      });
      if (error) throw formatRpcError(error, 'rpc_admin_generate_knockout');
      return;
    }

    const { data: sfRows, error: sfErr } = await client
      .from('matches')
      .select('*')
      .in('match_id', ['SF-1', 'SF-2']);
    if (sfErr) throw new Error(sfErr.message);

    const sf1 = sfRows?.find((m: Record<string, unknown>) => m.match_id === 'SF-1');
    const sf2 = sfRows?.find((m: Record<string, unknown>) => m.match_id === 'SF-2');
    if (
      !sf1 ||
      !sf2 ||
      sf1.match_status !== 'Completed' ||
      sf2.match_status !== 'Completed' ||
      sf1.home_score === null ||
      sf1.away_score === null ||
      sf2.home_score === null ||
      sf2.away_score === null
    ) {
      throw new Error('Both SF-1 and SF-2 must be Completed before generating the Final.');
    }
    if (sf1.home_score === sf1.away_score || sf2.home_score === sf2.away_score) {
      throw new Error('Semi-final matches cannot be tied. Update final scorelines first.');
    }

    const w1 = sf1.home_score > sf1.away_score ? sf1.home_team_id : sf1.away_team_id;
    const w2 = sf2.home_score > sf2.away_score ? sf2.home_team_id : sf2.away_team_id;
    const { data: userData } = await client.auth.getUser();
    const actor = userData.user?.id ?? 'admin';

    const { error } = await client.from('matches').upsert({
      match_id: 'FINAL',
      stage: 'FINAL',
      round_number: 99,
      match_date: normDate,
      match_time: '22:00',
      home_team_id: w1,
      away_team_id: w2,
      home_score: null,
      away_score: null,
      match_status: 'Upcoming',
      is_locked: false,
      updated_by: actor,
    });
    if (error) throw new Error(error.message);

    await client
      .from('settings')
      .update({ final_match_id: 'FINAL', updated_at: new Date().toISOString() })
      .eq('id', 1);
  },

  async saveRule(payload: SaveRulePayload): Promise<void> {
    const client = requireClient();
    const token = requireAdminToken();
    const { error } = await client.rpc('rpc_admin_save_rule', {
      p_token: token,
      p_id: payload.id ?? null,
      p_display_order: payload.displayOrder,
      p_category: payload.category,
      p_title: payload.title,
      p_body: payload.body,
      p_status: payload.status,
    });
    if (error) throw formatRpcError(error, 'rpc_admin_save_rule');
  },

  async deleteRule(id: number): Promise<void> {
    const client = requireClient();
    const token = requireAdminToken();
    const { error } = await client.rpc('rpc_admin_delete_rule', {
      p_token: token,
      p_id: id,
    });
    if (error) throw formatRpcError(error, 'rpc_admin_delete_rule');
  },

  async updateSettings(payload: UpdateSettingsPayload): Promise<void> {
    const client = requireClient();
    const portal = getInMemoryPortalSession();
    if (portal && portal.role === 'ADMIN' && inMemoryPortalToken) {
      const { error } = await client.rpc('rpc_admin_update_settings', {
        p_token: inMemoryPortalToken,
        p_tournament_name: payload.tournamentName ?? null,
        p_season_label: payload.seasonLabel ?? null,
        p_tournament_format: payload.championMode ?? null,
        p_tournament_status: payload.tournamentStatus ?? null,
        p_final_match_id: payload.finalMatchId === undefined ? null : (payload.finalMatchId ?? ''),
        p_start_date: payload.startDate ? normalizeDhakaDate(payload.startDate) : null,
        p_gift_note: payload.giftNote ?? null,
        p_admin_name: payload.adminName ?? null,
        p_reg_active: payload.regActive ?? null,
        p_reg_season_title: payload.regSeasonTitle ?? null,
        p_reg_start: payload.regStart ?? null,
        p_reg_end: payload.regEnd ?? null,
        p_group_count: payload.groupCount ?? null,
        p_advance_per_group: payload.advancePerGroup ?? null,
        p_hero_description: payload.heroDescription ?? null,
      });
      if (!error) return;
      if (error.code === 'PGRST202') {
        // Fallback to migration 008 signature if migration 009 is not yet executed
        const v8 = await client.rpc('rpc_admin_update_settings', {
          p_token: inMemoryPortalToken,
          p_tournament_name: payload.tournamentName ?? null,
          p_season_label: payload.seasonLabel ?? null,
          p_tournament_format: payload.championMode ?? null,
          p_tournament_status: payload.tournamentStatus ?? null,
          p_final_match_id: payload.finalMatchId === undefined ? null : (payload.finalMatchId ?? ''),
          p_start_date: payload.startDate ? normalizeDhakaDate(payload.startDate) : null,
          p_gift_note: payload.giftNote ?? null,
          p_admin_name: payload.adminName ?? null,
          p_reg_active: payload.regActive ?? null,
          p_reg_season_title: payload.regSeasonTitle ?? null,
          p_reg_start: payload.regStart ?? null,
          p_reg_end: payload.regEnd ?? null,
          p_group_count: payload.groupCount ?? null,
          p_advance_per_group: payload.advancePerGroup ?? null,
        });
        if (!v8.error) {
          if (payload.heroDescription !== undefined) {
            throw new Error(
              'Settings saved, except the Banner Subtitle requires running supabase/migrations/009_hero_description.sql in your Supabase SQL Editor.',
            );
          }
          return;
        }
        if (payload.championMode !== 'GROUP_KNOCKOUT') {
          const legacy = await client.rpc('rpc_admin_update_settings', {
            p_token: inMemoryPortalToken,
            p_tournament_name: payload.tournamentName ?? null,
            p_season_label: payload.seasonLabel ?? null,
            p_tournament_format: payload.championMode ?? null,
            p_tournament_status: payload.tournamentStatus ?? null,
            p_final_match_id: payload.finalMatchId === undefined ? null : (payload.finalMatchId ?? ''),
            p_start_date: payload.startDate ? normalizeDhakaDate(payload.startDate) : null,
            p_gift_note: payload.giftNote ?? null,
            p_admin_name: payload.adminName ?? null,
            p_reg_active: payload.regActive ?? null,
            p_reg_season_title: payload.regSeasonTitle ?? null,
            p_reg_start: payload.regStart ?? null,
            p_reg_end: payload.regEnd ?? null,
          });
          if (!legacy.error) return;
        }
      }
      if (error.code === 'PGRST202' && payload.championMode === 'GROUP_KNOCKOUT') {
        throw new Error(
          'World Cup Group Format requires running supabase/migrations/008_world_cup_group_format.sql in your Supabase SQL Editor first.',
        );
      }
      throw formatRpcError(error, 'rpc_admin_update_settings');
    }

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (payload.tournamentName !== undefined) updateData.tournament_name = payload.tournamentName;
    if (payload.seasonLabel !== undefined) updateData.season_label = payload.seasonLabel;
    if (payload.championMode !== undefined) updateData.tournament_format = payload.championMode;
    if (payload.tournamentStatus !== undefined) updateData.tournament_status = payload.tournamentStatus;
    if (payload.finalMatchId !== undefined) updateData.final_match_id = payload.finalMatchId;
    if (payload.giftNote !== undefined) updateData.gift_note = payload.giftNote;
    if (payload.adminName !== undefined) updateData.admin_name = payload.adminName;
    if (payload.groupCount !== undefined) updateData.group_count = payload.groupCount;
    if (payload.advancePerGroup !== undefined) updateData.advance_per_group = payload.advancePerGroup;
    if (payload.heroDescription !== undefined) updateData.hero_description = payload.heroDescription;
    if (payload.registrationOpensAt !== undefined) {
      updateData.registration_opens_at = payload.registrationOpensAt;
    }

    const { error } = await client.from('settings').update(updateData).eq('id', 1);
    if (error) throw new Error(error.message);
  },

  async addHallOfFame(payload): Promise<void> {
    const client = requireClient();
    const [photoUrl, clubPhotoUrl, runnerUpPhotoUrl, runnerUpClubPhotoUrl] = await Promise.all([
      uploadMediaIfDataUrl(client, payload.photoUrl, 'hof'),
      uploadMediaIfDataUrl(client, payload.clubPhotoUrl, 'hof'),
      uploadMediaIfDataUrl(client, payload.runnerUpPhotoUrl, 'hof'),
      uploadMediaIfDataUrl(client, payload.runnerUpClubPhotoUrl, 'hof'),
    ]);
    const portal = getInMemoryPortalSession();
    if (portal && portal.role === 'ADMIN' && inMemoryPortalToken) {
      const { error } = await client.rpc('rpc_admin_archive_champion', {
        p_token: inMemoryPortalToken,
        p_season_label: payload.seasonLabel,
        p_club_name: payload.clubName,
        p_player_name: payload.playerName,
        p_runner_up_club: payload.runnerUpClub ?? '',
        p_runner_up_player: payload.runnerUpPlayer ?? '',
        p_photo_url: photoUrl ?? '',
        p_club_photo_url: clubPhotoUrl ?? '',
        p_runner_up_photo_url: runnerUpPhotoUrl ?? '',
        p_runner_up_club_photo_url: runnerUpClubPhotoUrl ?? '',
        p_scoreline: payload.scoreline ?? '',
        p_notes: payload.notes ?? '',
      });
      if (error) throw formatRpcError(error, 'rpc_admin_archive_champion');
      return;
    }

    const { error } = await client.from('hall_of_fame').insert({
      season_label: payload.seasonLabel,
      club_name: payload.clubName,
      player_name: payload.playerName,
      runner_up_club: payload.runnerUpClub ?? '',
      runner_up_player: payload.runnerUpPlayer ?? '',
      photo_url: photoUrl ?? '',
      club_photo_url: clubPhotoUrl ?? '',
      runner_up_photo_url: runnerUpPhotoUrl ?? '',
      runner_up_club_photo_url: runnerUpClubPhotoUrl ?? '',
      scoreline: payload.scoreline ?? '',
      notes: payload.notes ?? '',
    });
    if (error) throw new Error(error.message);
  },

  async updateHallOfFame(id, payload): Promise<void> {
    const client = requireClient();
    const token = requireAdminToken();
    const [photoUrl, clubPhotoUrl, runnerUpPhotoUrl, runnerUpClubPhotoUrl] = await Promise.all([
      uploadMediaIfDataUrl(client, payload.photoUrl, 'hof'),
      uploadMediaIfDataUrl(client, payload.clubPhotoUrl, 'hof'),
      uploadMediaIfDataUrl(client, payload.runnerUpPhotoUrl, 'hof'),
      uploadMediaIfDataUrl(client, payload.runnerUpClubPhotoUrl, 'hof'),
    ]);
    const { error } = await client.rpc('rpc_admin_update_hall_of_fame', {
      p_token: token,
      p_id: id,
      p_season_label: payload.seasonLabel ?? null,
      p_club_name: payload.clubName ?? null,
      p_player_name: payload.playerName ?? null,
      p_runner_up_club: payload.runnerUpClub ?? null,
      p_runner_up_player: payload.runnerUpPlayer ?? null,
      p_photo_url: photoUrl === undefined ? null : photoUrl,
      p_club_photo_url: clubPhotoUrl === undefined ? null : clubPhotoUrl,
      p_runner_up_photo_url: runnerUpPhotoUrl === undefined ? null : runnerUpPhotoUrl,
      p_runner_up_club_photo_url:
        runnerUpClubPhotoUrl === undefined ? null : runnerUpClubPhotoUrl,
      p_scoreline: payload.scoreline ?? null,
      p_notes: payload.notes ?? null,
    });
    if (error) throw formatRpcError(error, 'rpc_admin_update_hall_of_fame');
  },

  async deleteHallOfFame(id): Promise<void> {
    const client = requireClient();
    const token = requireAdminToken();
    const { error } = await client.rpc('rpc_admin_delete_hall_of_fame', {
      p_token: token,
      p_id: id,
    });
    if (error) throw formatRpcError(error, 'rpc_admin_delete_hall_of_fame');
  },

  async resetSeason(payload) {
    const client = requireClient();
    const token = requireAdminToken();
    const { data, error } = await client.rpc('rpc_admin_reset_season', {
      p_token: token,
      p_clear_matches: payload.clearMatches,
      p_clear_teams: payload.clearTeams,
      p_clear_team_users: payload.clearTeamUsers,
      p_archive_current_champion: payload.archiveCurrentChampion,
      p_next_season_label: payload.nextSeasonLabel?.trim() || null,
    });
    if (error) throw formatRpcError(error, 'rpc_admin_reset_season');
    const row = (data ?? {}) as Record<string, unknown>;
    return {
      archived: Boolean(row.archived),
      deletedMatches: Number(row.deleted_matches ?? 0),
      deletedTeamUsers: Number(row.deleted_team_users ?? 0),
      deletedTeams: Number(row.deleted_teams ?? 0),
    };
  },

  subscribe(onUpdate: (changedTables?: SnapshotTable[]) => void): () => void {
    const client = getSupabaseClient();
    if (!client) return () => {};

    const pendingTables = new Set<SnapshotTable>();
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleTable = (table: SnapshotTable) => {
      pendingTables.add(table);
      if (debounceTimer !== null) {
        clearTimeout(debounceTimer);
      }
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        const batch = Array.from(pendingTables);
        pendingTables.clear();
        if (batch.length > 0) {
          onUpdate(batch);
        }
      }, REALTIME_DEBOUNCE_MS);
    };

    const channel = client
      .channel('pitchpulse-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, () =>
        scheduleTable('matches'),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'teams' }, () =>
        scheduleTable('teams'),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, () =>
        scheduleTable('settings'),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rules' }, () =>
        scheduleTable('rules'),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'hall_of_fame' }, () =>
        scheduleTable('hall_of_fame'),
      )
      .subscribe();

    return () => {
      if (debounceTimer !== null) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      pendingTables.clear();
      void client.removeChannel(channel);
    };
  },
};

/**
 * Optional Custom PIN / Portal RPC helpers (for migration 002 & 004).
 * Raw tokens are NEVER saved to localStorage or sessionStorage.
 */
export async function portalLogin(
  client: SupabaseClient,
  accountId: string,
  pin: string,
): Promise<PortalSessionInfo> {
  bindUnloadCleanup();
  const { data, error } = await client.rpc('portal_login', {
    p_account_id: accountId.trim(),
    p_pin: pin,
  });
  if (error) throw new Error(error.message);

  const payload = data as {
    token: string;
    account_id: string;
    role: 'ADMIN' | 'TEAM';
    team_id: string | null;
    expires_at: string;
  };

  inMemoryPortalToken = payload.token;
  inMemoryPortalSession = {
    accountId: payload.account_id,
    role: payload.role,
    teamId: payload.team_id,
    expiresAt: payload.expires_at,
  };

  return inMemoryPortalSession;
}

export async function getPortalAdminSetupStatus(
  client: SupabaseClient,
): Promise<{ needsSetup: boolean; available: boolean }> {
  const { data, error } = await client.rpc('portal_admin_setup_status');
  if (error) {
    return { needsSetup: false, available: false };
  }
  const payload = data as { needs_setup?: boolean } | null;
  return { needsSetup: Boolean(payload?.needs_setup), available: true };
}

export async function claimFirstAdmin(
  client: SupabaseClient,
  accountId: string,
  pin: string,
): Promise<PortalSessionInfo> {
  bindUnloadCleanup();
  const { data, error } = await client.rpc('portal_claim_first_admin', {
    p_account_id: accountId.trim(),
    p_pin: pin,
  });
  if (error) throw new Error(error.message);

  const payload = data as {
    token: string;
    account_id: string;
    role: 'ADMIN' | 'TEAM';
    team_id: string | null;
    expires_at: string;
  };

  inMemoryPortalToken = payload.token;
  inMemoryPortalSession = {
    accountId: payload.account_id,
    role: payload.role,
    teamId: payload.team_id,
    expiresAt: payload.expires_at,
  };

  return inMemoryPortalSession;
}

export async function portalLogout(client: SupabaseClient): Promise<void> {
  const token = inMemoryPortalToken;
  clearInMemoryPortalSession();
  if (!token) return;
  const { error } = await client.rpc('portal_logout', { p_token: token });
  if (error) throw new Error(error.message);
}

export async function autoPromoteTodaysMatches(client: SupabaseClient): Promise<number> {
  const { data, error } = await client.rpc('auto_promote_todays_matches');
  if (error) throw new Error(error.message);
  return typeof data === 'number' ? data : 0;
}

export async function rpcSubmitMatchResult(
  client: SupabaseClient,
  matchId: string,
  homeScore: number,
  awayScore: number,
): Promise<void> {
  if (!inMemoryPortalToken) {
    throw new Error('Not signed in. Please authenticate first.');
  }
  const { error } = await client.rpc('rpc_submit_match_result', {
    p_token: inMemoryPortalToken,
    p_match_id: matchId,
    p_home_score: homeScore,
    p_away_score: awayScore,
  });
  if (error) throw new Error(error.message);
}

export async function rpcAdminSetMatchResult(
  client: SupabaseClient,
  matchId: string,
  homeScore: number | null,
  awayScore: number | null,
  matchStatus: MatchStatus,
  lock = true,
): Promise<void> {
  if (!inMemoryPortalToken) {
    throw new Error('Admin session required.');
  }
  const { error } = await client.rpc('rpc_admin_set_match_result', {
    p_token: inMemoryPortalToken,
    p_match_id: matchId,
    p_home_score: homeScore,
    p_away_score: awayScore,
    p_match_status: matchStatus,
    p_lock: lock,
  });
  if (error) throw new Error(error.message);
}

function isInlineDataImage(url: string | undefined): boolean {
  if (!url) return false;
  return stripFaceFocus(url.trim()).startsWith('data:image/');
}

export interface InlinePhotoCounts {
  teamPhotos: number;
  hofPhotos: number;
  total: number;
}

export function countInlineBase64Photos(snapshot: TournamentSnapshot): InlinePhotoCounts {
  let teamPhotos = 0;
  for (const t of snapshot.teams) {
    if (isInlineDataImage(t.clubPhotoUrl)) teamPhotos += 1;
    if (isInlineDataImage(t.playerPhotoUrl)) teamPhotos += 1;
  }

  let hofPhotos = 0;
  for (const h of snapshot.hallOfFame) {
    if (isInlineDataImage(h.photoUrl)) hofPhotos += 1;
    if (isInlineDataImage(h.clubPhotoUrl)) hofPhotos += 1;
    if (isInlineDataImage(h.runnerUpPhotoUrl)) hofPhotos += 1;
    if (isInlineDataImage(h.runnerUpClubPhotoUrl)) hofPhotos += 1;
  }

  return { teamPhotos, hofPhotos, total: teamPhotos + hofPhotos };
}

export interface PhotoMigrationResult {
  migratedPhotos: number;
  updatedTeams: number;
  updatedHofEntries: number;
  failedItems: string[];
}

export async function migrateInlinePhotosToStorage(
  snapshot: TournamentSnapshot,
  onProgress?: (done: number, total: number) => void,
): Promise<PhotoMigrationResult> {
  const client = requireClient();
  requireAdminToken();

  const counts = countInlineBase64Photos(snapshot);
  if (counts.total === 0) {
    return { migratedPhotos: 0, updatedTeams: 0, updatedHofEntries: 0, failedItems: [] };
  }

  let done = 0;
  let migratedPhotos = 0;
  let updatedTeams = 0;
  let updatedHofEntries = 0;
  const failedItems: string[] = [];

  const uploadOrThrowIfNotConfigured = async (
    url: string,
    folder: 'players' | 'clubs' | 'hof',
  ): Promise<string> => {
    const uploaded = await uploadMediaIfDataUrl(client, url, folder, { throwOnError: true });
    if (!uploaded || isInlineDataImage(uploaded)) {
      throw new Error('Upload to pitchpulse-media did not return a Storage URL.');
    }
    return uploaded;
  };

  for (const team of snapshot.teams) {
    const needClub = isInlineDataImage(team.clubPhotoUrl);
    const needPlayer = isInlineDataImage(team.playerPhotoUrl);
    if (!needClub && !needPlayer) continue;

    let nextClub: string | undefined;
    let nextPlayer: string | undefined;

    if (needClub) {
      nextClub = await uploadOrThrowIfNotConfigured(team.clubPhotoUrl, 'clubs');
      done += 1;
      onProgress?.(done, counts.total);
    }
    if (needPlayer) {
      nextPlayer = await uploadOrThrowIfNotConfigured(team.playerPhotoUrl, 'players');
      done += 1;
      onProgress?.(done, counts.total);
    }

    try {
      await supabaseTournamentRepository.adminUpdateTeam({
        teamId: team.teamId,
        clubPhotoUrl: nextClub,
        playerPhotoUrl: nextPlayer,
      });
      updatedTeams += 1;
      migratedPhotos += (nextClub ? 1 : 0) + (nextPlayer ? 1 : 0);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Update failed';
      failedItems.push(`${team.clubName} (${msg})`);
    }
  }

  for (const hof of snapshot.hallOfFame) {
    const needPhoto = isInlineDataImage(hof.photoUrl);
    const needClub = isInlineDataImage(hof.clubPhotoUrl);
    const needRunner = isInlineDataImage(hof.runnerUpPhotoUrl);
    const needRunnerClub = isInlineDataImage(hof.runnerUpClubPhotoUrl);
    if (!needPhoto && !needClub && !needRunner && !needRunnerClub) continue;

    let nextPhoto: string | undefined;
    let nextClub: string | undefined;
    let nextRunner: string | undefined;
    let nextRunnerClub: string | undefined;

    if (needPhoto && hof.photoUrl) {
      nextPhoto = await uploadOrThrowIfNotConfigured(hof.photoUrl, 'hof');
      done += 1;
      onProgress?.(done, counts.total);
    }
    if (needClub && hof.clubPhotoUrl) {
      nextClub = await uploadOrThrowIfNotConfigured(hof.clubPhotoUrl, 'hof');
      done += 1;
      onProgress?.(done, counts.total);
    }
    if (needRunner && hof.runnerUpPhotoUrl) {
      nextRunner = await uploadOrThrowIfNotConfigured(hof.runnerUpPhotoUrl, 'hof');
      done += 1;
      onProgress?.(done, counts.total);
    }
    if (needRunnerClub && hof.runnerUpClubPhotoUrl) {
      nextRunnerClub = await uploadOrThrowIfNotConfigured(hof.runnerUpClubPhotoUrl, 'hof');
      done += 1;
      onProgress?.(done, counts.total);
    }

    try {
      await supabaseTournamentRepository.updateHallOfFame(hof.id, {
        photoUrl: nextPhoto,
        clubPhotoUrl: nextClub,
        runnerUpPhotoUrl: nextRunner,
        runnerUpClubPhotoUrl: nextRunnerClub,
      });
      updatedHofEntries += 1;
      migratedPhotos +=
        (nextPhoto ? 1 : 0) +
        (nextClub ? 1 : 0) +
        (nextRunner ? 1 : 0) +
        (nextRunnerClub ? 1 : 0);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Update failed';
      failedItems.push(`Hall of Fame ${hof.seasonLabel} (${msg})`);
    }
  }

  return { migratedPhotos, updatedTeams, updatedHofEntries, failedItems };
}

