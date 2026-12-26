import type { MatchRecord, TournamentSettings, TournamentSnapshot } from '../types/tournament';

export type RegistrationWindowState = 'DISABLED' | 'UPCOMING' | 'OPEN' | 'CLOSED';

export interface RegistrationStatus {
  state: RegistrationWindowState;
  label: string;
  targetIso: string | null;
  isOpen: boolean;
  seasonTitle: string;
}

export function getRegistrationStatus(
  settings: TournamentSettings,
  nowMs: number = Date.now(),
): RegistrationStatus {
  const seasonTitle = settings.regSeasonTitle?.trim() || settings.seasonLabel;

  // Explicit portal toggle from migration 005
  if (settings.regActive !== undefined) {
    if (!settings.regActive) {
      return {
        state: 'DISABLED',
        label: 'Registration Paused',
        targetIso: null,
        isOpen: false,
        seasonTitle,
      };
    }

    const startMs = settings.regStart ? new Date(settings.regStart).getTime() : NaN;
    const endMs = settings.regEnd ? new Date(settings.regEnd).getTime() : NaN;

    if (!Number.isNaN(startMs) && nowMs < startMs) {
      return {
        state: 'UPCOMING',
        label: 'Registration Opens In',
        targetIso: settings.regStart ?? null,
        isOpen: false,
        seasonTitle,
      };
    }
    if (!Number.isNaN(endMs) && nowMs > endMs) {
      return {
        state: 'CLOSED',
        label: 'Registration Closed',
        targetIso: null,
        isOpen: false,
        seasonTitle,
      };
    }

    return {
      state: 'OPEN',
      label: !Number.isNaN(endMs) ? 'Registration Closes In' : 'Registration Open',
      targetIso: !Number.isNaN(endMs) ? (settings.regEnd ?? null) : null,
      isOpen: true,
      seasonTitle,
    };
  }

  // Legacy fallback using registrationOpensAt
  const legacyMs = new Date(settings.registrationOpensAt).getTime();
  if (!Number.isNaN(legacyMs) && nowMs < legacyMs) {
    return {
      state: 'UPCOMING',
      label: 'Registration Countdown',
      targetIso: settings.registrationOpensAt,
      isOpen: false,
      seasonTitle,
    };
  }

  return {
    state: settings.tournamentStatus === 'REGISTRATION' ? 'OPEN' : 'DISABLED',
    label: settings.tournamentStatus === 'REGISTRATION' ? 'Registration Open' : 'League Stage Active',
    targetIso: null,
    isOpen: settings.tournamentStatus === 'REGISTRATION',
    seasonTitle,
  };
}

function areAllNonTiedCompleted(list: MatchRecord[], expectedCount: number): boolean {
  if (list.length < expectedCount) return false;
  return list.every(
    (m) =>
      m.matchStatus === 'Completed' &&
      m.homeScore !== null &&
      m.awayScore !== null &&
      m.homeScore !== m.awayScore,
  );
}

export function getLeagueProgress(snapshot: TournamentSnapshot) {
  const isGroupMode = snapshot.settings.championMode === 'GROUP_KNOCKOUT';
  const stageMatches = snapshot.matches.filter((m) =>
    isGroupMode ? m.stage === 'GROUP' : m.stage === 'LEAGUE',
  );
  const completed = stageMatches.filter((m) => m.matchStatus === 'Completed').length;
  const total = stageMatches.length;
  const allCompleted = total > 0 && completed === total;

  const r16Matches = snapshot.matches.filter((m) => m.stage === 'ROUND_OF_16');
  const qfMatches = snapshot.matches.filter((m) => m.stage === 'QUARTER_FINAL');
  const sf1 = snapshot.matches.find((m) => m.matchId === 'SF-1') ?? null;
  const sf2 = snapshot.matches.find((m) => m.matchId === 'SF-2') ?? null;
  const sfMatches = snapshot.matches.filter((m) => m.stage === 'SEMI_FINAL');

  const r16Done = areAllNonTiedCompleted(r16Matches, 8);
  const qfDone = areAllNonTiedCompleted(qfMatches, 4);
  const sfBothCompleted = Boolean(
    sf1 &&
      sf2 &&
      sf1.matchStatus === 'Completed' &&
      sf2.matchStatus === 'Completed' &&
      sf1.homeScore !== null &&
      sf1.awayScore !== null &&
      sf2.homeScore !== null &&
      sf2.awayScore !== null &&
      sf1.homeScore !== sf1.awayScore &&
      sf2.homeScore !== sf2.awayScore,
  );

  const finalMatch =
    snapshot.matches.find(
      (m) => m.stage === 'FINAL' || m.matchId === snapshot.settings.finalMatchId,
    ) ?? null;

  const groupCount = snapshot.settings.groupCount ?? 2;
  const advancePerGroup = snapshot.settings.advancePerGroup ?? 2;
  const qualifierCount = groupCount * advancePerGroup;

  return {
    isGroupMode,
    stageLabel: isGroupMode ? 'group matches' : 'league matches',
    completed,
    total,
    allCompleted,
    groupCount,
    advancePerGroup,
    qualifierCount,
    r16Matches,
    qfMatches,
    sfMatches,
    r16Done,
    qfDone,
    sf1,
    sf2,
    sfBothCompleted,
    finalMatch,
  };
}

export function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  // Format in Asia/Dhaka (+06:00) for clean datetime-local display
  const dhakaMs = d.getTime() + 6 * 3600 * 1000;
  return new Date(dhakaMs).toISOString().slice(0, 16);
}

export function fromDhakaDatetimeLocal(val: string): string | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00+06:00`;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}
