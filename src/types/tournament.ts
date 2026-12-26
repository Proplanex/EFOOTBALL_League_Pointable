export type MatchStatus = 'Upcoming' | 'Live' | 'Completed';
export type MatchStage = 'LEAGUE' | 'SEMI_FINAL' | 'FINAL';
export type ChampionMode = 'LEAGUE_ONLY' | 'KNOCKOUT';
export type TournamentStatus = 'REGISTRATION' | 'ACTIVE' | 'COMPLETED';
export type UserRole = 'admin' | 'player';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  linkedTeamId: string | null;
}

export interface Team {
  teamId: string;
  clubName: string;
  playerName: string;
  efootballUserId: string;
  clubInitials: string;
  clubColor: string;
  clubAccent: string;
  clubPhotoUrl: string;
  playerPhotoUrl: string;
  status: string;
  ownerUserId: string | null;
}

export interface MatchRecord {
  matchId: string;
  stage: MatchStage;
  roundNumber: number;
  matchDate: string; // YYYY-MM-DD (Asia/Dhaka)
  matchTime: string; // HH:mm (Asia/Dhaka)
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number | null;
  awayScore: number | null;
  matchStatus: MatchStatus;
  isLocked: boolean;
  submittedBy: string | null;
  submissionDate: string | null;
  updatedBy: string | null;
  updatedAt: string;
}

export interface StandingRow {
  position: number;
  team: Team;
  mp: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  form: ('W' | 'D' | 'L')[];
}

export interface TournamentSettings {
  id: number;
  tournamentName: string;
  seasonLabel: string;
  tournamentFormat: string;
  championMode: ChampionMode;
  tournamentStatus: TournamentStatus;
  finalMatchId: string | null;
  registrationOpensAt: string;
  giftNote: string;
  adminName: string;
}

export interface RuleItem {
  id: number;
  displayOrder: number;
  category: string;
  title: string;
  body: string;
  status: string;
}

export interface HallOfFameEntry {
  id: number;
  seasonLabel: string;
  clubName: string;
  playerName: string;
  runnerUpClub: string;
  runnerUpPlayer: string;
  photoUrl: string;
  scoreline: string;
  notes: string;
}

export interface TournamentSnapshot {
  dhakaToday: string;
  dhakaTomorrow: string;
  dhakaYesterday: string;
  settings: TournamentSettings;
  teams: Team[];
  matches: MatchRecord[];
  standings: StandingRow[];
  rules: RuleItem[];
  hallOfFame: HallOfFameEntry[];
  kpis: {
    totalTeams: number;
    totalMatches: number;
    matchesPlayed: number;
    totalGoals: number;
    liveCount: number;
    leader: StandingRow | null;
  };
}
