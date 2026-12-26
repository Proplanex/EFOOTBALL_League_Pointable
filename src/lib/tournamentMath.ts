import { getDhakaDateString, normalizeDhakaDate } from './dhakaTime';
import type { MatchRecord, StandingRow, Team } from '../types/tournament';

export function computeStandings(teamRows: Team[], matchRows: MatchRecord[]): StandingRow[] {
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
    if (m.stage !== 'LEAGUE') continue;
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

  const [sy, sm, sd] = normalizeDhakaDate(startDate).split('-').map(Number);
  const baseUtc = new Date(Date.UTC(sy, sm - 1, sd, 6, 0, 0));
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
        const dayOffset = Math.floor(matchCounter / matchesPerDay);
        const slotIdx = matchCounter % matchesPerDay;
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
