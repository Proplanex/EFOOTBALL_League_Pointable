import { authFetch } from '../lib/firebase';
import type {
  ChampionMode,
  MatchStage,
  MatchStatus,
  TournamentSnapshot,
  TournamentStatus,
  UserProfile,
} from '../types/tournament';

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

export interface SaveMatchPayload {
  matchId?: string;
  stage: MatchStage;
  roundNumber: number;
  matchDate: string;
  matchTime: string;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number | null;
  awayScore: number | null;
  matchStatus: MatchStatus;
  isLocked?: boolean;
}

export interface GenerateFixturesPayload {
  legs: number;
  startDate: string;
  endDate: string;
  matchesPerDay: number;
  replaceLeague: boolean;
}

export interface TournamentRepository {
  getSnapshot(): Promise<TournamentSnapshot>;
  getProfile(): Promise<UserProfile>;
  linkTeam(payload: LinkTeamPayload): Promise<void>;
  submitScore(matchId: string, homeScore: number, awayScore: number): Promise<void>;
  saveMatch(payload: SaveMatchPayload): Promise<void>;
  deleteMatch(matchId: string): Promise<void>;
  generateFixtures(payload: GenerateFixturesPayload): Promise<{ createdCount: number }>;
  generateSemiFinals(matchDate: string): Promise<void>;
  generateGrandFinal(matchDate: string): Promise<void>;
  updateSettings(payload: {
    championMode?: ChampionMode;
    tournamentStatus?: TournamentStatus;
    giftNote?: string;
    registrationOpensAt?: string;
  }): Promise<void>;
  addHallOfFame(payload: {
    seasonLabel: string;
    clubName: string;
    playerName: string;
    runnerUpClub?: string;
    runnerUpPlayer?: string;
    photoUrl?: string;
    scoreline?: string;
    notes?: string;
  }): Promise<void>;
  subscribe(onUpdate: () => void): () => void;
}

async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error || fallback;
  } catch {
    return fallback;
  }
}

export const apiTournamentRepository: TournamentRepository = {
  async getSnapshot(): Promise<TournamentSnapshot> {
    const res = await fetch('/api/tournament', { cache: 'no-store' });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load tournament data.'));
    return (await res.json()) as TournamentSnapshot;
  },

  async getProfile(): Promise<UserProfile> {
    const res = await authFetch('/api/me');
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load user profile.'));
    return (await res.json()) as UserProfile;
  },

  async linkTeam(payload: LinkTeamPayload): Promise<void> {
    const res = await authFetch('/api/my-team/link', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save team link.'));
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

  async updateSettings(payload): Promise<void> {
    const res = await authFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to update settings.'));
  },

  async addHallOfFame(payload): Promise<void> {
    const res = await authFetch('/api/admin/hall-of-fame', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save Hall of Fame entry.'));
  },

  subscribe(onUpdate: () => void): () => void {
    const source = new EventSource('/api/events');
    const handler = () => onUpdate();
    source.addEventListener('matches_updated', handler);
    source.addEventListener('teams_updated', handler);
    source.addEventListener('settings_updated', handler);
    return () => {
      source.close();
    };
  },
};
