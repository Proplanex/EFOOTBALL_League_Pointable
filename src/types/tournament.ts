export type MatchStatus = 'Upcoming' | 'Live' | 'Completed';
export type MatchStage =
  | 'LEAGUE'
  | 'GROUP'
  | 'ROUND_OF_16'
  | 'QUARTER_FINAL'
  | 'SEMI_FINAL'
  | 'FINAL';
export type ChampionMode = 'LEAGUE_ONLY' | 'KNOCKOUT' | 'GROUP_KNOCKOUT';
export type TournamentStatus = 'REGISTRATION' | 'ACTIVE' | 'COMPLETED';
export type UserRole = 'admin' | 'player';
export type PaymentType = 'Free' | 'Bkash' | 'Cash';
export type PairingFormat = '1v3_2v4' | '1v4_2v3';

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
  mobileNumber?: string;
  paymentType?: string;
  paymentRef?: string;
  groupName?: string;
}

export interface PortalUserRow {
  accountId: string;
  role: 'ADMIN' | 'TEAM';
  teamId: string | null;
  clubName: string;
  playerName: string;
  efootballUserId: string;
  mobileNumber: string;
  paymentType: string;
  paymentRef: string;
  clubPhotoUrl: string;
  playerPhotoUrl: string;
  status: string;
  isActive: boolean;
  createdAt: string;
}

export interface MatchRecord {
  matchId: string;
  stage: MatchStage;
  groupName?: string;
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
  startDate?: string | null;
  regActive?: boolean;
  regSeasonTitle?: string;
  regStart?: string | null;
  regEnd?: string | null;
  groupCount?: number;
  advancePerGroup?: number;
  heroDescription?: string;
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
  clubPhotoUrl?: string;
  runnerUpPhotoUrl?: string;
  runnerUpClubPhotoUrl?: string;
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
  allRules?: RuleItem[];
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
