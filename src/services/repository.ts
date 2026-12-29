import { authFetch } from '../lib/firebase';
import {
  isSupabaseConfigured,
  supabaseTournamentRepository,
} from './supabaseRepository';
import type {
  ChampionMode,
  MatchStage,
  MatchStatus,
  PairingFormat,
  PaymentType,
  PortalUserRow,
  TournamentSnapshot,
  TournamentStatus,
  UserProfile,
} from '../types/tournament';

export type SnapshotTable =
  | 'teams'
  | 'matches'
  | 'settings'
  | 'rules'
  | 'hall_of_fame';

export interface LinkTeamPayload {
  mode: 'claim' | 'create';
  teamId?: string;
  clubName?: string;
  playerName?: string;
  efootballUserId?: string;
  clubColor?: string;
  clubPhotoUrl?: string;
  playerPhotoUrl?: string;
}

export interface RegisterTeamPayload {
  playerName: string;
  clubName: string;
  accountId: string;
  pin: string;
  mobileNumber: string;
  paymentType: PaymentType;
  paymentRef: string;
  clubPhotoUrl: string;
  playerPhotoUrl: string;
  clubColor?: string;
}

export interface UpdateTeamPayload {
  teamId: string;
  clubName?: string;
  playerName?: string;
  mobileNumber?: string;
  paymentType?: PaymentType | string;
  paymentRef?: string;
  clubColor?: string;
  clubPhotoUrl?: string;
  playerPhotoUrl?: string;
  teamStatus?: 'ACTIVE' | 'INACTIVE' | string;
}

export interface SaveAccountPayload {
  accountId: string;
  role: 'ADMIN' | 'TEAM';
  teamId?: string | null;
  pin?: string;
  isActive?: boolean;
  clubName?: string;
  playerName?: string;
  mobileNumber?: string;
  paymentType?: string;
  paymentRef?: string;
  clubPhotoUrl?: string;
  playerPhotoUrl?: string;
  teamStatus?: string;
}

export interface SaveMatchPayload {
  matchId?: string;
  stage: MatchStage;
  groupName?: string;
  roundNumber: number;
  matchDate: string;
  matchTime: string;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number | null;
  awayScore: number | null;
  matchStatus: MatchStatus;
  submittedBy?: string | null;
  isLocked?: boolean;
}

export interface GenerateFixturesPayload {
  legs: number;
  startDate: string;
  endDate: string;
  matchesPerDay: number;
  replaceLeague: boolean;
  mode?: 'LEAGUE' | 'GROUP';
  groupCount?: number;
}

export interface SaveRulePayload {
  id?: number | null;
  displayOrder: number;
  category: string;
  title: string;
  body: string;
  status: 'ENABLED' | 'DISABLED';
}

export interface UpdateSettingsPayload {
  tournamentName?: string;
  seasonLabel?: string;
  championMode?: ChampionMode;
  tournamentStatus?: TournamentStatus;
  finalMatchId?: string | null;
  startDate?: string | null;
  giftNote?: string;
  adminName?: string;
  registrationOpensAt?: string;
  regActive?: boolean;
  regSeasonTitle?: string;
  regStart?: string | null;
  regEnd?: string | null;
  groupCount?: number;
  advancePerGroup?: number;
  heroDescription?: string;
}

export interface HallOfFamePayload {
  seasonLabel: string;
  clubName: string;
  playerName: string;
  runnerUpClub?: string;
  runnerUpPlayer?: string;
  photoUrl?: string;
  clubPhotoUrl?: string;
  runnerUpPhotoUrl?: string;
  runnerUpClubPhotoUrl?: string;
  scoreline?: string;
  notes?: string;
}

export interface ResetSeasonPayload {
  clearMatches: boolean;
  clearTeams: boolean;
  clearTeamUsers: boolean;
  archiveCurrentChampion: boolean;
  nextSeasonLabel?: string;
}

export interface ResetSeasonResult {
  archived: boolean;
  deletedMatches: number;
  deletedTeamUsers: number;
  deletedTeams: number;
}

export interface TournamentRepository {
  getSnapshot(changedTables?: SnapshotTable[]): Promise<TournamentSnapshot>;
  getProfile(): Promise<UserProfile>;
  linkTeam(payload: LinkTeamPayload): Promise<void>;
  registerPublicTeam(payload: RegisterTeamPayload): Promise<{ teamId: string; accountId: string }>;
  listPortalAccounts(): Promise<PortalUserRow[]>;
  adminRegisterTeam(payload: RegisterTeamPayload): Promise<{ teamId: string; accountId: string }>;
  adminUpdateTeam(payload: UpdateTeamPayload): Promise<void>;
  savePortalAccount(payload: SaveAccountPayload): Promise<void>;
  deletePortalAccount(accountId: string): Promise<void>;
  submitScore(matchId: string, homeScore: number, awayScore: number): Promise<void>;
  saveMatch(payload: SaveMatchPayload): Promise<void>;
  deleteMatch(matchId: string): Promise<void>;
  generateFixtures(payload: GenerateFixturesPayload): Promise<{ createdCount: number }>;
  setTeamGroups(assignments: Array<{ teamId: string; groupName: string }>): Promise<{ updatedCount: number }>;
  generateRoundOf16(matchDate: string): Promise<void>;
  generateQuarterFinals(matchDate: string): Promise<void>;
  generateSemiFinals(matchDate: string, pairingFormat?: PairingFormat): Promise<void>;
  generateGrandFinal(matchDate: string): Promise<void>;
  saveRule(payload: SaveRulePayload): Promise<void>;
  deleteRule(id: number): Promise<void>;
  updateSettings(payload: UpdateSettingsPayload): Promise<void>;
  addHallOfFame(payload: HallOfFamePayload): Promise<void>;
  updateHallOfFame(id: number, payload: Partial<HallOfFamePayload>): Promise<void>;
  deleteHallOfFame(id: number): Promise<void>;
  resetSeason(payload: ResetSeasonPayload): Promise<ResetSeasonResult>;
  subscribe(onUpdate: (changedTables?: SnapshotTable[]) => void): () => void;
}

async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error || fallback;
  } catch {
    return fallback;
  }
}

async function readJsonResponse<T>(res: Response, fallback: string): Promise<T> {
  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Supabase is not configured for this deployment. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Vercel Project Settings → Environment Variables, then redeploy.',
    );
  }
  if (!res.ok) {
    throw new Error(await parseError(res, fallback));
  }
  return (await res.json()) as T;
}

const expressCloudSqlRepository: TournamentRepository = {
  async getSnapshot(): Promise<TournamentSnapshot> {
    const res = await fetch('/api/tournament', { cache: 'no-store' });
    return readJsonResponse<TournamentSnapshot>(res, 'Failed to load tournament data.');
  },

  async getProfile(): Promise<UserProfile> {
    const res = await authFetch('/api/me');
    return readJsonResponse<UserProfile>(res, 'Failed to load user profile.');
  },

  async linkTeam(payload: LinkTeamPayload): Promise<void> {
    const res = await authFetch('/api/my-team/link', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save team link.'));
  },

  async registerPublicTeam(): Promise<{ teamId: string; accountId: string }> {
    throw new Error('Public UID registration requires Supabase backend (migration 005).');
  },

  async listPortalAccounts(): Promise<PortalUserRow[]> {
    return [];
  },

  async adminRegisterTeam(): Promise<{ teamId: string; accountId: string }> {
    throw new Error('Admin team UID registration requires Supabase backend (migration 005).');
  },

  async adminUpdateTeam(): Promise<void> {
    throw new Error('Admin team photo editing requires Supabase backend (migration 010).');
  },

  async savePortalAccount(): Promise<void> {
    throw new Error('Portal user management requires Supabase backend (migration 005).');
  },

  async deletePortalAccount(): Promise<void> {
    throw new Error('Portal user management requires Supabase backend (migration 005).');
  },

  async submitScore(matchId: string, homeScore: number, awayScore: number): Promise<void> {
    const res = await authFetch(`/api/matches/${encodeURIComponent(matchId)}/score`, {
      method: 'POST',
      body: JSON.stringify({ homeScore, awayScore }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to submit score.'));
  },

  async saveMatch(payload: SaveMatchPayload): Promise<void> {
    const res = await authFetch('/api/admin/matches', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save match.'));
  },

  async deleteMatch(matchId: string): Promise<void> {
    const res = await authFetch(`/api/admin/matches/${encodeURIComponent(matchId)}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to delete match.'));
  },

  async generateFixtures(payload: GenerateFixturesPayload): Promise<{ createdCount: number }> {
    const res = await authFetch('/api/admin/generate-fixtures', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to generate fixtures.'));
    return (await res.json()) as { createdCount: number };
  },

  async setTeamGroups(): Promise<{ updatedCount: number }> {
    throw new Error('World Cup group assignment requires Supabase backend (migration 008).');
  },

  async generateRoundOf16(): Promise<void> {
    throw new Error('Round of 16 generation requires Supabase backend (migration 008).');
  },

  async generateQuarterFinals(): Promise<void> {
    throw new Error('Quarter-Final generation requires Supabase backend (migration 008).');
  },

  async generateSemiFinals(matchDate: string): Promise<void> {
    const res = await authFetch('/api/admin/generate-semis', {
      method: 'POST',
      body: JSON.stringify({ matchDate }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to generate semi-finals.'));
  },

  async generateGrandFinal(matchDate: string): Promise<void> {
    const res = await authFetch('/api/admin/generate-final', {
      method: 'POST',
      body: JSON.stringify({ matchDate }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to generate Grand Final.'));
  },

  async saveRule(): Promise<void> {
    throw new Error('Rules editing requires Supabase backend (migration 005).');
  },

  async deleteRule(): Promise<void> {
    throw new Error('Rules editing requires Supabase backend (migration 005).');
  },

  async updateSettings(payload: UpdateSettingsPayload): Promise<void> {
    const res = await authFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to update settings.'));
  },

  async addHallOfFame(payload: HallOfFamePayload): Promise<void> {
    const res = await authFetch('/api/admin/hall-of-fame', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save Hall of Fame entry.'));
  },

  async updateHallOfFame(): Promise<void> {
    throw new Error('Editing Hall of Fame photos requires Supabase backend (migration 006).');
  },

  async deleteHallOfFame(): Promise<void> {
    throw new Error('Deleting Hall of Fame entries requires Supabase backend (migration 006).');
  },

  async resetSeason(): Promise<ResetSeasonResult> {
    throw new Error('Season reset requires Supabase backend (migration 007).');
  },

  subscribe(onUpdate: (changedTables?: SnapshotTable[]) => void): () => void {
    const source = new EventSource('/api/events');
    const onMatches = () => onUpdate(['matches']);
    const onTeams = () => onUpdate(['teams']);
    const onSettings = () => onUpdate(['settings']);
    source.addEventListener('matches_updated', onMatches);
    source.addEventListener('teams_updated', onTeams);
    source.addEventListener('settings_updated', onSettings);
    return () => {
      source.close();
    };
  },
};

export const usingSupabaseBackend = isSupabaseConfigured();

/**
 * Active repository switches automatically to Supabase + Realtime whenever
 * VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are configured (Vercel & AI Studio).
 */
export const apiTournamentRepository: TournamentRepository = usingSupabaseBackend
  ? supabaseTournamentRepository
  : expressCloudSqlRepository;
