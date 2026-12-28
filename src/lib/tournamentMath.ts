import { getDhakaDateString, normalizeDhakaDate } from './dhakaTime';
import type { MatchRecord, StandingRow, Team } from '../types/tournament';

export const GROUP_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const;

export function getGroupLetters(groupCount: number): string[] {
  const safe = groupCount === 4 || groupCount === 8 ? groupCount : 2;
  return GROUP_LETTERS.slice(0, safe);
}

export function computeStandings(
  teamRows: Team[],
  matchRows: MatchRecord[],
  stageFilter: 'ALL_TABLE' | 'LEAGUE' | 'GROUP' = 'ALL_TABLE',
  groupFilter?: string,
): StandingRow[] {
  const statsMap = new Map<
    string,
    {
      team: Team;
      mp: number;
      w: number;
      d: number;
      l: number;
      gf: number;
      ga: number;
      pts: number;
      form: Array<{ date: string; res: 'W' | 'D' | 'L' }>;
    }
  >();

  for (const t of teamRows) {
    statsMap.set(t.teamId, { team: t, mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] });
  }

  for (const m of matchRows) {
    if (stageFilter === 'LEAGUE' && m.stage !== 'LEAGUE') continue;
    if (stageFilter === 'GROUP' && m.stage !== 'GROUP') continue;
    if (stageFilter === 'ALL_TABLE' && m.stage !== 'LEAGUE' && m.stage !== 'GROUP') continue;
    if (groupFilter && m.groupName && m.groupName.toUpperCase() !== groupFilter.toUpperCase()) {
      continue;
    }
    if (m.matchStatus !== 'Completed' || m.homeScore === null || m.awayScore === null) continue;
    const home = statsMap.get(m.homeTeamId);
    const away = statsMap.get(m.awayTeamId);
    if (!home || !away) continue;

    home.mp++;
    away.mp++;
    home.gf += m.homeScore;
    home.ga += m.awayScore;
    away.gf += m.awayScore;
    away.ga += m.homeScore;

    if (m.homeScore > m.awayScore) {
      home.w++;
      home.pts += 3;
      away.l++;
      home.form.push({ date: m.matchDate, res: 'W' });
      away.form.push({ date: m.matchDate, res: 'L' });
    } else if (m.homeScore < m.awayScore) {
      away.w++;
      away.pts += 3;
      home.l++;
      away.form.push({ date: m.matchDate, res: 'W' });
      home.form.push({ date: m.matchDate, res: 'L' });
    } else {
      home.d++;
      away.d++;
      home.pts += 1;
      away.pts += 1;
      home.form.push({ date: m.matchDate, res: 'D' });
      away.form.push({ date: m.matchDate, res: 'D' });
    }
  }

  const list = Array.from(statsMap.values()).map((s) => ({
    team: s.team,
    mp: s.mp,
    w: s.w,
    d: s.d,
    l: s.l,
    gf: s.gf,
    ga: s.ga,
    gd: s.gf - s.ga,
    pts: s.pts,
    form: s.form
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-5)
      .map((f) => f.res),
  }));

  // PTS -> GD -> GF -> Club Name
  list.sort((a, b) => {
    if (b.pts !== a.pts) return b.pts - a.pts;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.team.clubName.localeCompare(b.team.clubName);
  });

  return list.map((row, idx) => ({ position: idx + 1, ...row }));
}

export interface GroupStandingTable {
  groupName: string;
  standings: StandingRow[];
  matchesTotal: number;
  matchesCompleted: number;
}

export function computeGroupStandings(
  teamRows: Team[],
  matchRows: MatchRecord[],
  groupCount = 2,
): GroupStandingTable[] {
  const letters = getGroupLetters(groupCount);
  const discovered = new Set<string>(letters);
  for (const t of teamRows) {
    const g = (t.groupName ?? '').trim().toUpperCase();
    if (g) discovered.add(g);
  }
  const ordered = Array.from(discovered).sort();

  return ordered.map((groupName) => {
    const groupTeams = teamRows.filter(
      (t) => (t.groupName ?? '').trim().toUpperCase() === groupName,
    );
    const teamIdSet = new Set(groupTeams.map((t) => t.teamId));
    const groupMatches = matchRows.filter(
      (m) =>
        m.stage === 'GROUP' &&
        ((m.groupName ?? '').trim().toUpperCase() === groupName ||
          (!(m.groupName ?? '').trim() &&
            teamIdSet.has(m.homeTeamId) &&
            teamIdSet.has(m.awayTeamId))),
    );
    return {
      groupName,
      standings: computeStandings(groupTeams, groupMatches, 'GROUP', groupName),
      matchesTotal: groupMatches.length,
      matchesCompleted: groupMatches.filter((m) => m.matchStatus === 'Completed').length,
    };
  });
}

export function buildRoundRobinPairs(
  teamIds: string[],
  legs: number,
  startDate: string,
  matchesPerDay = 4,
): Array<{
  roundNumber: number;
  matchDate: string;
  matchTime: string;
  homeTeamId: string;
  awayTeamId: string;
}> {
  const list = [...teamIds];
  if (list.length < 2) return [];
  if (list.length % 2 === 1) list.push('__BYE__');

  const n = list.length;
  const roundsPerLeg = n - 1;
  const slots = ['20:00', '20:45', '21:30', '22:15', '23:00', '19:15'];
  const fixtures: Array<{
    roundNumber: number;
    matchDate: string;
    matchTime: string;
    homeTeamId: string;
    awayTeamId: string;
  }> = [];

  const safeMatchesPerDay =
    Number.isFinite(matchesPerDay) && matchesPerDay >= 1
      ? Math.floor(matchesPerDay)
      : 1;
  const [sy, sm, sd] = normalizeDhakaDate(startDate).split('-').map(Number);
  const rawBaseUtc = new Date(Date.UTC(sy, sm - 1, sd, 6, 0, 0));
  const baseUtc = Number.isFinite(rawBaseUtc.getTime()) ? rawBaseUtc : new Date();
  let matchCounter = 0;

  for (let leg = 0; leg < legs; leg++) {
    const rotating = [...list];
    for (let r = 0; r < roundsPerLeg; r++) {
      const roundNumber = leg * roundsPerLeg + r + 1;
      for (let i = 0; i < n / 2; i++) {
        const a = rotating[i];
        const b = rotating[n - 1 - i];
        if (a === '__BYE__' || b === '__BYE__') continue;
        const flip = leg % 2 === 1;
        const homeTeamId = flip ? b : a;
        const awayTeamId = flip ? a : b;
        const dayOffset = Math.floor(matchCounter / safeMatchesPerDay);
        const slotIdx = matchCounter % safeMatchesPerDay;
        const matchDate = getDhakaDateString(baseUtc, dayOffset);
        fixtures.push({
          roundNumber,
          matchDate,
          matchTime: slots[slotIdx % slots.length],
          homeTeamId,
          awayTeamId,
        });
        matchCounter++;
      }
      const fixed = rotating[0];
      const rest = rotating.slice(1);
      rest.unshift(rest.pop()!);
      rotating.splice(0, rotating.length, fixed, ...rest);
    }
  }

  return fixtures;
}

/**
 * Generates World Cup-style group-stage fixtures, interleaving matchdays across groups
 * so each day mixes matches from multiple groups.
 */
export function buildGroupStageFixtures(
  teams: Team[],
  groupCount: number,
  legs: number,
  startDate: string,
  matchesPerDay = 4,
): Array<{
  stage: 'GROUP';
  groupName: string;
  roundNumber: number;
  matchDate: string;
  matchTime: string;
  homeTeamId: string;
  awayTeamId: string;
}> {
  const letters = getGroupLetters(groupCount);
  const perGroup = new Map<
    string,
    Array<{ groupName: string; roundNumber: number; homeTeamId: string; awayTeamId: string }>
  >();

  let maxRound = 0;
  for (const g of letters) {
    const ids = teams
      .filter((t) => t.status === 'ACTIVE' && (t.groupName ?? '').trim().toUpperCase() === g)
      .map((t) => t.teamId);
    if (ids.length < 2) continue;
    const raw = buildRoundRobinPairs(ids, legs, startDate, matchesPerDay);
    const tagged = raw.map((r) => {
      if (r.roundNumber > maxRound) maxRound = r.roundNumber;
      return {
        groupName: g,
        roundNumber: r.roundNumber,
        homeTeamId: r.homeTeamId,
        awayTeamId: r.awayTeamId,
      };
    });
    perGroup.set(g, tagged);
  }

  const ordered: Array<{
    groupName: string;
    roundNumber: number;
    homeTeamId: string;
    awayTeamId: string;
  }> = [];

  for (let round = 1; round <= maxRound; round++) {
    for (const g of letters) {
      const groupList = perGroup.get(g) ?? [];
      for (const item of groupList) {
        if (item.roundNumber === round) ordered.push(item);
      }
    }
  }

  const safeMatchesPerDay =
    Number.isFinite(matchesPerDay) && matchesPerDay >= 1
      ? Math.floor(matchesPerDay)
      : 1;
  const slots = ['19:30', '20:15', '21:00', '21:45', '22:30', '23:15'];
  const [sy, sm, sd] = normalizeDhakaDate(startDate).split('-').map(Number);
  const rawBaseUtc = new Date(Date.UTC(sy, sm - 1, sd, 6, 0, 0));
  const baseUtc = Number.isFinite(rawBaseUtc.getTime()) ? rawBaseUtc : new Date();

  return ordered.map((item, idx) => {
    const dayOffset = Math.floor(idx / safeMatchesPerDay);
    const slotIdx = idx % safeMatchesPerDay;
    return {
      stage: 'GROUP' as const,
      groupName: item.groupName,
      roundNumber: item.roundNumber,
      matchDate: getDhakaDateString(baseUtc, dayOffset),
      matchTime: slots[slotIdx % slots.length],
      homeTeamId: item.homeTeamId,
      awayTeamId: item.awayTeamId,
    };
  });
}

/**
 * Randomly distributes active teams evenly into Groups A, B, ... (World Cup pot draw).
 */
export function buildRandomGroupDraw(
  teams: Team[],
  groupCount: number,
): Array<{ teamId: string; groupName: string }> {
  const letters = getGroupLetters(groupCount);
  const active = teams.filter((t) => t.status === 'ACTIVE');
  const shuffled = [...active];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.map((t, idx) => ({
    teamId: t.teamId,
    groupName: letters[idx % letters.length],
  }));
}

export function getMatchStageLabel(stage: string, groupName?: string, roundNumber?: number): string {
  switch (stage) {
    case 'GROUP':
      return groupName ? `Group ${groupName} · MD ${roundNumber ?? 1}` : `Group · MD ${roundNumber ?? 1}`;
    case 'ROUND_OF_16':
      return 'Round of 16';
    case 'QUARTER_FINAL':
      return 'Quarter-Final';
    case 'SEMI_FINAL':
      return 'Semi-Final';
    case 'FINAL':
      return 'Grand Final';
    default:
      return `Round ${roundNumber ?? 1}`;
  }
}

export function getTournamentModeLabel(mode: string): string {
  switch (mode) {
    case 'GROUP_KNOCKOUT':
      return 'World Cup (Groups + Knockout)';
    case 'LEAGUE_ONLY':
      return 'League Only';
    default:
      return 'League + Top-4 Knockout';
  }
}
