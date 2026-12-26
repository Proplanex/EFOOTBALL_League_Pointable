import { asc, count, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { hallOfFame, matches, rules, settings, teams, users } from './schema.ts';
import { getDhakaDateString, normalizeDhakaDate } from '../lib/dhakaTime.ts';
import type {
  ChampionMode,
  HallOfFameEntry,
  MatchRecord,
  MatchStage,
  MatchStatus,
  RuleItem,
  StandingRow,
  Team,
  TournamentSettings,
  TournamentSnapshot,
  TournamentStatus,
  UserRole,
} from '../types/tournament.ts';

const ADMIN_EMAIL = (process.env['ADMIN_EMAIL'] ?? 'softintrigity@gmail.com').toLowerCase();

function wrapDbError(label: string, error: unknown): never {
  console.error(`${label}:`, error);
  throw new Error('Database operation failed. Please try again later.', { cause: error });
}

const SEED_TEAMS = [
  {
    teamId: 'TM-01',
    clubName: 'Dhaka Dynamos FC',
    playerName: 'Md. Julhash Uddin',
    efootballUserId: 'ASDF-982-4410',
    clubInitials: 'DD',
    clubColor: '#00F0FF',
    clubAccent: '#F5B700',
    clubPhotoUrl: '',
    playerPhotoUrl: '',
    status: 'ACTIVE',
  },
  {
    teamId: 'TM-02',
    clubName: 'Chattogram Mariners',
    playerName: 'Tanvir Ahmed',
    efootballUserId: 'CHTG-412-9083',
    clubInitials: 'CM',
    clubColor: '#38BDF8',
    clubAccent: '#F8FAFC',
    clubPhotoUrl: '',
    playerPhotoUrl: '',
    status: 'ACTIVE',
  },
  {
    teamId: 'TM-03',
    clubName: 'Sylhet Strikers SC',
    playerName: 'Rakibul Hasan',
    efootballUserId: 'SYLT-773-2201',
    clubInitials: 'SS',
    clubColor: '#10B981',
    clubAccent: '#F5B700',
    clubPhotoUrl: '',
    playerPhotoUrl: '',
    status: 'ACTIVE',
  },
  {
    teamId: 'TM-04',
    clubName: 'Rajshahi Royals',
    playerName: 'Mehedi Karim',
    efootballUserId: 'RAJS-509-6634',
    clubInitials: 'RR',
    clubColor: '#F5B700',
    clubAccent: '#0B1120',
    clubPhotoUrl: '',
    playerPhotoUrl: '',
    status: 'ACTIVE',
  },
  {
    teamId: 'TM-05',
    clubName: 'Khulna Titans XI',
    playerName: 'Naimur Rahman',
    efootballUserId: 'KHLN-318-7749',
    clubInitials: 'KT',
    clubColor: '#F43F5E',
    clubAccent: '#F8FAFC',
    clubPhotoUrl: '',
    playerPhotoUrl: '',
    status: 'ACTIVE',
  },
  {
    teamId: 'TM-06',
    clubName: 'Barishal Vanguard',
    playerName: 'Sabbir Hossain',
    efootballUserId: 'BRSL-640-1152',
    clubInitials: 'BV',
    clubColor: '#818CF8',
    clubAccent: '#00F0FF',
    clubPhotoUrl: '',
    playerPhotoUrl: '',
    status: 'ACTIVE',
  },
  {
    teamId: 'TM-07',
    clubName: 'Rangpur Wolves',
    playerName: 'Ariful Islam',
    efootballUserId: 'RNGP-824-5520',
    clubInitials: 'RW',
    clubColor: '#FB923C',
    clubAccent: '#F8FAFC',
    clubPhotoUrl: '',
    playerPhotoUrl: '',
    status: 'ACTIVE',
  },
  {
    teamId: 'TM-08',
    clubName: 'Cumilla Gladiators',
    playerName: 'Farhan Chowdhury',
    efootballUserId: 'CMLG-291-8843',
    clubInitials: 'CG',
    clubColor: '#2DD4BF',
    clubAccent: '#F5B700',
    clubPhotoUrl: '',
    playerPhotoUrl: '',
    status: 'ACTIVE',
  },
];

const SEED_RULES = [
  {
    displayOrder: 1,
    category: 'Registration',
    title: 'রেজিস্ট্রেশন ও দল নিবন্ধন (Free Entry)',
    body: 'এই টুর্নামেন্টে কোনো এন্ট্রি ফি নেই (NO ENTRY FEE)। প্রতিটি প্লেয়ারকে অবশ্যই সঠিক Player Name, Club Name, eFootball User ID এবং পরিষ্কার প্রোফাইল ছবি প্রদান করতে হবে। ভুয়া তথ্য বা ডুপ্লিকেট একাউন্ট ব্যবহার করলে সরাসরি বাতিল করা হবে।',
    status: 'ACTIVE',
  },
  {
    displayOrder: 2,
    category: 'Format',
    title: 'ডাবল রাউন্ড-রবিন ফরম্যাট (Double Round-Robin)',
    body: 'লিগ পর্বে প্রতিটি টিম অন্য প্রতিটি টিমের সাথে দুইবার (Home & Away) খেলবে। পয়েন্ট হিসাব: জয় = ৩ পয়েন্ট, ড্র = ১ পয়েন্ট, পরাজয় = ০ পয়েন্ট। সমান পয়েন্ট হলে ক্রমানুসারে Goal Difference (GD), Goals For (GF), এবং Club Name বিবেচনা করা হবে।',
    status: 'ACTIVE',
  },
  {
    displayOrder: 3,
    category: 'Match Settings',
    title: 'অফিশিয়াল ম্যাচ সেটিংস (Match Settings)',
    body: 'প্রতিটি ম্যাচের জন্য নির্ধারিত সেটিংস অবশ্যই মেনে চলতে হবে:\n• Match Time: 8 Min\n• Injuries: Off\n• Extra Time: Off (লিগ পর্বে) | Penalty: Off\n• Condition: Normal',
    status: 'ACTIVE',
  },
  {
    displayOrder: 4,
    category: 'Network',
    title: 'নেটওয়ার্ক ও ডিসকানেকশন নিয়ম (Disconnection Policy)',
    body: 'ম্যাচ চলাকালীন সংযোগ বিচ্ছিন্ন হলে প্রতিটি টিম স্কোর যাই হোক না কেন সর্বোচ্চ ১টি অতিরিক্ত সুযোগ (1 Extra Chance) পাবে। পুনরায় ডিসকানেক্ট হলে প্রতিপক্ষকে ১-০ গোলে ডিফল্ট বিজয়ী ঘোষণা করা হবে। ইচ্ছাকৃত Rage Quit করলে সরাসরি পরাজয় হিসেবে গণ্য হবে।',
    status: 'ACTIVE',
  },
  {
    displayOrder: 5,
    category: 'Submission',
    title: 'সময়নিষ্ঠা ও স্কোর সাবমিশন (Score Lock & Proof)',
    body: 'নির্ধারিত Asia/Dhaka সময়ে ম্যাচ শুরু করতে হবে। ম্যাচ শেষ হওয়ার পর স্পষ্ট স্ক্রিনশট প্রমাণ রেখে My Team ড্যাশবোর্ড থেকে স্কোর (0-99) সাবমিট করুন। সাবমিট করার পর স্কোরটি স্থায়ীভাবে লক হয়ে যাবে; কোনো ভুল হলে কেবলমাত্র টুর্নামেন্ট অ্যাডমিন তা সংশোধন করতে পারবেন।',
    status: 'ACTIVE',
  },
  {
    displayOrder: 6,
    category: 'Fair Play',
    title: 'ফেয়ার প্লে ও শৃঙ্খলা (Fair Play & Admin Authority)',
    body: 'ব্যাক-পাসিং, সময় নষ্ট করা, গেম গ্লিচ/বাগ ব্যবহার, বা অশালীন ভাষা সম্পূর্ণ নিষিদ্ধ। টুর্নামেন্টের যেকোনো বিতর্ক, নিয়ম লঙ্ঘন বা নকআউট সিডিং বিষয়ে টুর্নামেন্ট অ্যাডমিন (Md. Julhash Uddin)-এর সিদ্ধান্তই চূড়ান্ত।',
    status: 'ACTIVE',
  },
];

const SEED_HOF = [
  {
    seasonLabel: 'Season 1',
    clubName: 'Dhaka Dynamos FC',
    playerName: 'Md. Julhash Uddin',
    runnerUpClub: 'Sylhet Strikers SC',
    runnerUpPlayer: 'Rakibul Hasan',
    photoUrl: '/src/assets/images/hall_of_fame_champion_1798265465306.jpg',
    scoreline: '3 - 2',
    notes: 'Inaugural Master League champion after an unbeaten final stretch and dramatic 88th-minute winner.',
  },
  {
    seasonLabel: 'Season 1 · Golden Boot',
    clubName: 'Rajshahi Royals',
    playerName: 'Mehedi Karim',
    runnerUpClub: 'Chattogram Mariners',
    runnerUpPlayer: 'Tanvir Ahmed',
    photoUrl: '',
    scoreline: '34 Goals',
    notes: 'Top scorer award across 14 Double Round-Robin league fixtures.',
  },
];

/**
 * Standard circle-method round-robin generator.
 */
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
  const hasBye = list.length % 2 === 1;
  if (hasBye) list.push('__BYE__');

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
      // Rotate all except index 0
      const fixed = rotating[0];
      const rest = rotating.slice(1);
      rest.unshift(rest.pop()!);
      rotating.splice(0, rotating.length, fixed, ...rest);
    }
  }

  return fixtures;
}

let seedDone = false;
let seedPromise: Promise<void> | null = null;

async function runSeedChecks(): Promise<void> {
  const [{ value: teamCount }] = await db.select({ value: count() }).from(teams);
  if (teamCount === 0) {
    await db.insert(teams).values(SEED_TEAMS).onConflictDoNothing();
  }

    const [{ value: settingsCount }] = await db.select({ value: count() }).from(settings);
    if (settingsCount === 0) {
      await db
        .insert(settings)
        .values({
          id: 1,
          tournamentName: 'Efootball Super League Season 2',
          seasonLabel: 'Season 2',
          tournamentFormat: 'DOUBLE_ROUND_ROBIN',
          championMode: 'KNOCKOUT',
          tournamentStatus: 'ACTIVE',
          finalMatchId: null,
          registrationOpensAt: '2026-12-07T07:00:00+06:00',
          giftNote:
            'League Champion receives an exciting championship gift presented by Tournament Admin Md. Julhash Uddin.',
          adminName: 'Md. Julhash Uddin',
        })
        .onConflictDoNothing();
    }

    const [{ value: rulesCount }] = await db.select({ value: count() }).from(rules);
    if (rulesCount === 0) {
      await db.insert(rules).values(SEED_RULES);
    }

    const [{ value: hofCount }] = await db.select({ value: count() }).from(hallOfFame);
    if (hofCount === 0) {
      await db.insert(hallOfFame).values(SEED_HOF);
    }

    const [{ value: matchCount }] = await db.select({ value: count() }).from(matches);
    if (matchCount === 0) {
      // Build full 56-match Double Round-Robin starting 6 days before Dhaka today
      // so there are completed rounds, yesterday results, live today matches, tomorrow fixtures & upcoming rounds!
      const startDate = getDhakaDateString(new Date(), -6);
      const teamIds = SEED_TEAMS.map((t) => t.teamId);
      const pairs = buildRoundRobinPairs(teamIds, 2, startDate, 4);

      const scoreSeeds: Array<[number, number]> = [
        [3, 1], [2, 2], [4, 0], [1, 2], // day -6 (completed)
        [2, 0], [1, 3], [2, 1], [0, 0], // day -5
        [3, 2], [1, 1], [2, 0], [3, 1], // day -4
        [4, 2], [0, 1], [2, 2], [1, 0], // day -3
        [2, 1], [3, 0], [1, 2], [2, 2], // day -2
        [3, 2], [1, 0], [2, 3], [4, 1], // day -1 (yesterday results!)
      ];

      const todayStr = getDhakaDateString(new Date(), 0);
      const yesterdayStr = getDhakaDateString(new Date(), -1);

      const rows = pairs.map((p, idx) => {
        const matchId = `M-${String(idx + 1).padStart(3, '0')}`;
        const isPast = p.matchDate <= yesterdayStr;
        const isToday = p.matchDate === todayStr;

        if (isPast && idx < scoreSeeds.length) {
          const [hs, as] = scoreSeeds[idx];
          return {
            matchId,
            stage: 'LEAGUE',
            roundNumber: p.roundNumber,
            matchDate: p.matchDate,
            matchTime: p.matchTime,
            homeTeamId: p.homeTeamId,
            awayTeamId: p.awayTeamId,
            homeScore: hs,
            awayScore: as,
            matchStatus: 'Completed',
            isLocked: true,
            submittedBy: 'seed-admin',
            submissionDate: p.matchDate,
            updatedBy: 'seed-admin',
          };
        }

        if (isToday) {
          // Promote first 2 today matches as Live, next 2 as Upcoming
          const todayIdx = idx % 4;
          const isLive = todayIdx < 2;
          return {
            matchId,
            stage: 'LEAGUE',
            roundNumber: p.roundNumber,
            matchDate: p.matchDate,
            matchTime: p.matchTime,
            homeTeamId: p.homeTeamId,
            awayTeamId: p.awayTeamId,
            homeScore: isLive ? todayIdx + 1 : null,
            awayScore: isLive ? todayIdx : null,
            matchStatus: isLive ? 'Live' : 'Upcoming',
            isLocked: false,
            submittedBy: null,
            submissionDate: null,
            updatedBy: 'seed-admin',
          };
        }

        return {
          matchId,
          stage: 'LEAGUE',
          roundNumber: p.roundNumber,
          matchDate: p.matchDate,
          matchTime: p.matchTime,
          homeTeamId: p.homeTeamId,
          awayTeamId: p.awayTeamId,
          homeScore: null,
          awayScore: null,
          matchStatus: 'Upcoming',
          isLocked: false,
          submittedBy: null,
          submissionDate: null,
          updatedBy: 'seed-admin',
        };
      });

      await db.insert(matches).values(rows).onConflictDoNothing();
    }

  seedDone = true;
}

export async function ensureSeedData(): Promise<void> {
  if (seedDone) return;
  if (!seedPromise) {
    seedPromise = runSeedChecks().catch((error) => {
      seedPromise = null;
      wrapDbError('Seed initialization failed', error);
    });
  }
  return seedPromise;
}

export async function getOrCreateUser(uid: string, email: string, displayName = '') {
  try {
    const normalizedEmail = email.toLowerCase();
    const isSeedAdmin = normalizedEmail === ADMIN_EMAIL;

    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const current = existing[0];
      const nextRole: UserRole = isSeedAdmin ? 'admin' : (current.role as UserRole);
      const updated = await db
        .update(users)
        .set({
          email: normalizedEmail,
          displayName: displayName || current.displayName,
          role: nextRole,
        })
        .where(eq(users.uid, uid))
        .returning();
      return updated[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        displayName,
        role: isSeedAdmin ? 'admin' : 'player',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: normalizedEmail },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('User upsert failed', error);
  }
}

export async function getUserByUid(uid: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    wrapDbError('User fetch failed', error);
  }
}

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

export async function getTournamentSnapshot(): Promise<TournamentSnapshot> {
  await ensureSeedData();
  try {
    const [teamRows, matchRows, settingsRows, ruleRows, hofRows] = await Promise.all([
      db.select().from(teams).orderBy(asc(teams.clubName)),
      db.select().from(matches).orderBy(asc(matches.matchDate), asc(matches.matchTime), asc(matches.matchId)),
      db.select().from(settings).where(eq(settings.id, 1)).limit(1),
      db.select().from(rules).orderBy(asc(rules.displayOrder)),
      db.select().from(hallOfFame).orderBy(desc(hallOfFame.id)),
    ]);

    const mappedTeams: Team[] = teamRows.map((t) => ({
      teamId: t.teamId,
      clubName: t.clubName,
      playerName: t.playerName,
      efootballUserId: t.efootballUserId,
      clubInitials: t.clubInitials,
      clubColor: t.clubColor,
      clubAccent: t.clubAccent,
      clubPhotoUrl: t.clubPhotoUrl,
      playerPhotoUrl: t.playerPhotoUrl,
      status: t.status,
      ownerUserId: t.ownerUserId,
    }));

    const mappedMatches: MatchRecord[] = matchRows.map((m) => ({
      matchId: m.matchId,
      stage: m.stage as MatchStage,
      roundNumber: m.roundNumber,
      matchDate: normalizeDhakaDate(m.matchDate),
      matchTime: m.matchTime,
      homeTeamId: m.homeTeamId,
      awayTeamId: m.awayTeamId,
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      matchStatus: m.matchStatus as MatchStatus,
      isLocked: m.isLocked,
      submittedBy: m.submittedBy,
      submissionDate: m.submissionDate,
      updatedBy: m.updatedBy,
      updatedAt: m.updatedAt ? m.updatedAt.toISOString() : new Date().toISOString(),
    }));

    const sRow = settingsRows[0];
    const mappedSettings: TournamentSettings = sRow
      ? {
          id: sRow.id,
          tournamentName: sRow.tournamentName,
          seasonLabel: sRow.seasonLabel,
          tournamentFormat: sRow.tournamentFormat,
          championMode: sRow.championMode as ChampionMode,
          tournamentStatus: sRow.tournamentStatus as TournamentStatus,
          finalMatchId: sRow.finalMatchId,
          registrationOpensAt: sRow.registrationOpensAt,
          giftNote: sRow.giftNote,
          adminName: sRow.adminName,
        }
      : {
          id: 1,
          tournamentName: 'Efootball Super League Season 2',
          seasonLabel: 'Season 2',
          tournamentFormat: 'DOUBLE_ROUND_ROBIN',
          championMode: 'KNOCKOUT',
          tournamentStatus: 'ACTIVE',
          finalMatchId: null,
          registrationOpensAt: '2026-12-07T07:00:00+06:00',
          giftNote: 'League Champion receives an exciting gift from Tournament Admin Md. Julhash Uddin.',
          adminName: 'Md. Julhash Uddin',
        };

    const mappedRules: RuleItem[] = ruleRows.map((r) => ({
      id: r.id,
      displayOrder: r.displayOrder,
      category: r.category,
      title: r.title,
      body: r.body,
      status: r.status,
    }));

    const mappedHof: HallOfFameEntry[] = hofRows.map((h) => ({
      id: h.id,
      seasonLabel: h.seasonLabel,
      clubName: h.clubName,
      playerName: h.playerName,
      runnerUpClub: h.runnerUpClub,
      runnerUpPlayer: h.runnerUpPlayer,
      photoUrl: h.photoUrl,
      scoreline: h.scoreline,
      notes: h.notes,
    }));

    const standings = computeStandings(mappedTeams, mappedMatches);
    const completed = mappedMatches.filter((m) => m.matchStatus === 'Completed');
    const totalGoals = completed.reduce(
      (sum, m) => sum + (m.homeScore ?? 0) + (m.awayScore ?? 0),
      0,
    );
    const liveCount = mappedMatches.filter((m) => m.matchStatus === 'Live').length;

    return {
      dhakaToday: getDhakaDateString(new Date(), 0),
      dhakaTomorrow: getDhakaDateString(new Date(), 1),
      dhakaYesterday: getDhakaDateString(new Date(), -1),
      settings: mappedSettings,
      teams: mappedTeams,
      matches: mappedMatches,
      standings,
      rules: mappedRules,
      hallOfFame: mappedHof,
      kpis: {
        totalTeams: mappedTeams.length,
        totalMatches: mappedMatches.length,
        matchesPlayed: completed.length,
        totalGoals,
        liveCount,
        leader: standings[0] ?? null,
      },
    };
  } catch (error) {
    wrapDbError('Tournament snapshot query failed', error);
  }
}

export async function linkOrUpdateTeamForUser(
  uid: string,
  payload: {
    mode: 'claim' | 'create';
    teamId?: string;
    clubName?: string;
    playerName?: string;
    efootballUserId?: string;
    clubColor?: string;
    clubPhotoUrl?: string;
    playerPhotoUrl?: string;
  },
) {
  try {
    if (payload.mode === 'claim' && payload.teamId) {
      const rows = await db
        .select()
        .from(teams)
        .where(eq(teams.teamId, payload.teamId))
        .limit(1);
      if (rows.length === 0) throw new Error('TEAM_NOT_FOUND');
      const target = rows[0];
      if (target.ownerUserId && target.ownerUserId !== uid) {
        throw new Error('TEAM_ALREADY_CLAIMED');
      }
      // Clear any previous link for this user
      await db.update(teams).set({ ownerUserId: null }).where(eq(teams.ownerUserId, uid));
      const updated = await db
        .update(teams)
        .set({
          ownerUserId: uid,
          efootballUserId: payload.efootballUserId ?? target.efootballUserId,
          clubPhotoUrl: payload.clubPhotoUrl ?? target.clubPhotoUrl,
          playerPhotoUrl: payload.playerPhotoUrl ?? target.playerPhotoUrl,
        })
        .where(eq(teams.teamId, payload.teamId))
        .returning();
      return updated[0];
    }

    if (payload.mode === 'create' && payload.clubName && payload.playerName) {
      const existing = await db.select({ value: count() }).from(teams);
      const nextNum = (existing[0]?.value ?? 0) + 1;
      const teamId = `TM-${String(nextNum).padStart(2, '0')}`;
      const initials = payload.clubName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('') || 'FC';

      await db.update(teams).set({ ownerUserId: null }).where(eq(teams.ownerUserId, uid));
      const inserted = await db
        .insert(teams)
        .values({
          teamId,
          clubName: payload.clubName,
          playerName: payload.playerName,
          efootballUserId: payload.efootballUserId ?? '',
          clubInitials: initials,
          clubColor: payload.clubColor ?? '#00F0FF',
          clubAccent: '#F5B700',
          clubPhotoUrl: payload.clubPhotoUrl ?? '',
          playerPhotoUrl: payload.playerPhotoUrl ?? '',
          status: 'ACTIVE',
          ownerUserId: uid,
        })
        .returning();
      return inserted[0];
    }

    throw new Error('INVALID_TEAM_PAYLOAD');
  } catch (error) {
    if (
      error instanceof Error &&
      ['TEAM_NOT_FOUND', 'TEAM_ALREADY_CLAIMED', 'INVALID_TEAM_PAYLOAD'].includes(error.message)
    ) {
      throw error;
    }
    wrapDbError('Team update failed', error);
  }
}

export async function submitPlayerScoreTransactional(
  uid: string,
  isAdmin: boolean,
  matchId: string,
  homeScore: number,
  awayScore: number,
) {
  try {
    return await db.transaction(async (tx) => {
      const matchRows = await tx
        .select()
        .from(matches)
        .where(eq(matches.matchId, matchId))
        .limit(1);
      if (matchRows.length === 0) {
        throw new Error('MATCH_NOT_FOUND');
      }
      const m = matchRows[0];

      if (!isAdmin) {
        const homeTeam = await tx
          .select()
          .from(teams)
          .where(eq(teams.teamId, m.homeTeamId))
          .limit(1);
        const awayTeam = await tx
          .select()
          .from(teams)
          .where(eq(teams.teamId, m.awayTeamId))
          .limit(1);

        const isParticipant =
          homeTeam[0]?.ownerUserId === uid || awayTeam[0]?.ownerUserId === uid;
        if (!isParticipant) {
          throw new Error('NOT_PARTICIPANT');
        }
        if (m.isLocked || m.matchStatus === 'Completed') {
          throw new Error('MATCH_LOCKED');
        }
        if (m.matchStatus !== 'Live') {
          throw new Error('MATCH_NOT_LIVE');
        }
      }

      const todayDhaka = getDhakaDateString();
      const updated = await tx
        .update(matches)
        .set({
          homeScore,
          awayScore,
          matchStatus: 'Completed',
          isLocked: true,
          submittedBy: m.submittedBy ?? uid,
          submissionDate: m.submissionDate ?? todayDhaka,
          updatedBy: uid,
          updatedAt: new Date(),
        })
        .where(eq(matches.matchId, matchId))
        .returning();
      return updated[0];
    });
  } catch (error) {
    if (
      error instanceof Error &&
      ['MATCH_NOT_FOUND', 'NOT_PARTICIPANT', 'MATCH_LOCKED', 'MATCH_NOT_LIVE'].includes(
        error.message,
      )
    ) {
      throw error;
    }
    wrapDbError('Score submission failed', error);
  }
}

export async function adminCreateOrUpdateMatch(
  adminUid: string,
  payload: {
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
  },
) {
  try {
    const normalizedDate = normalizeDhakaDate(payload.matchDate);
    if (payload.matchId) {
      const existing = await db
        .select()
        .from(matches)
        .where(eq(matches.matchId, payload.matchId))
        .limit(1);
      if (existing.length > 0) {
        const updated = await db
          .update(matches)
          .set({
            stage: payload.stage,
            roundNumber: payload.roundNumber,
            matchDate: normalizedDate,
            matchTime: payload.matchTime,
            homeTeamId: payload.homeTeamId,
            awayTeamId: payload.awayTeamId,
            homeScore: payload.homeScore,
            awayScore: payload.awayScore,
            matchStatus: payload.matchStatus,
            isLocked: payload.isLocked ?? payload.matchStatus === 'Completed',
            updatedBy: adminUid,
            updatedAt: new Date(),
          })
          .where(eq(matches.matchId, payload.matchId))
          .returning();
        return updated[0];
      }
    }

    const [{ value: matchCount }] = await db.select({ value: count() }).from(matches);
    const matchId =
      payload.matchId?.trim() || `M-${String(matchCount + 1).padStart(3, '0')}`;
    const inserted = await db
      .insert(matches)
      .values({
        matchId,
        stage: payload.stage,
        roundNumber: payload.roundNumber,
        matchDate: normalizedDate,
        matchTime: payload.matchTime,
        homeTeamId: payload.homeTeamId,
        awayTeamId: payload.awayTeamId,
        homeScore: payload.homeScore,
        awayScore: payload.awayScore,
        matchStatus: payload.matchStatus,
        isLocked: payload.isLocked ?? payload.matchStatus === 'Completed',
        submittedBy: payload.matchStatus === 'Completed' ? adminUid : null,
        submissionDate: payload.matchStatus === 'Completed' ? getDhakaDateString() : null,
        updatedBy: adminUid,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('Admin match save failed', error);
  }
}

export async function adminDeleteMatch(matchId: string) {
  try {
    await db.delete(matches).where(eq(matches.matchId, matchId));
  } catch (error) {
    wrapDbError('Admin match delete failed', error);
  }
}

export async function adminGenerateFixtures(
  adminUid: string,
  legs: number,
  startDate: string,
  endDate: string,
  matchesPerDay: number,
  replaceLeague: boolean,
) {
  try {
    const startNorm = normalizeDhakaDate(startDate);
    const endNorm = normalizeDhakaDate(endDate);
    if (endNorm < startNorm) {
      throw new Error('INVALID_DATE_RANGE');
    }

    const activeTeams = await db
      .select()
      .from(teams)
      .where(eq(teams.status, 'ACTIVE'))
      .orderBy(asc(teams.clubName));
    if (activeTeams.length < 2) {
      throw new Error('NOT_ENOUGH_TEAMS');
    }

    const pairs = buildRoundRobinPairs(
      activeTeams.map((t) => t.teamId),
      legs,
      startNorm,
      matchesPerDay,
    );

    const lastGenerated = pairs[pairs.length - 1]?.matchDate;
    if (lastGenerated && lastGenerated > endNorm) {
      throw new Error(`DATE_RANGE_TOO_SHORT:${lastGenerated}`);
    }

    return await db.transaction(async (tx) => {
      if (replaceLeague) {
        await tx.delete(matches).where(eq(matches.stage, 'LEAGUE'));
      }
      const existing = await tx.select({ value: count() }).from(matches);
      const offset = existing[0]?.value ?? 0;

      const rows = pairs.map((p, idx) => ({
        matchId: `M-${String(offset + idx + 1).padStart(3, '0')}`,
        stage: 'LEAGUE',
        roundNumber: p.roundNumber,
        matchDate: p.matchDate,
        matchTime: p.matchTime,
        homeTeamId: p.homeTeamId,
        awayTeamId: p.awayTeamId,
        homeScore: null,
        awayScore: null,
        matchStatus: 'Upcoming',
        isLocked: false,
        submittedBy: null,
        submissionDate: null,
        updatedBy: adminUid,
      }));
      await tx.insert(matches).values(rows);
      return { createdCount: rows.length };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'INVALID_DATE_RANGE' ||
        error.message === 'NOT_ENOUGH_TEAMS' ||
        error.message.startsWith('DATE_RANGE_TOO_SHORT:'))
    ) {
      throw error;
    }
    wrapDbError('Fixture generator failed', error);
  }
}

export async function adminGenerateSemiFinals(adminUid: string, matchDate: string) {
  try {
    const snap = await getTournamentSnapshot();
    if (snap.standings.length < 4) {
      throw new Error('NOT_ENOUGH_TEAMS');
    }
    const [s1, s2, s3, s4] = snap.standings;
    const normDate = normalizeDhakaDate(matchDate);

    await db.transaction(async (tx) => {
      await tx.delete(matches).where(eq(matches.matchId, 'SF-1'));
      await tx.delete(matches).where(eq(matches.matchId, 'SF-2'));
      await tx.insert(matches).values([
        {
          matchId: 'SF-1',
          stage: 'SEMI_FINAL',
          roundNumber: 90,
          matchDate: normDate,
          matchTime: '20:30',
          homeTeamId: s1.team.teamId,
          awayTeamId: s4.team.teamId,
          homeScore: null,
          awayScore: null,
          matchStatus: 'Upcoming',
          isLocked: false,
          updatedBy: adminUid,
        },
        {
          matchId: 'SF-2',
          stage: 'SEMI_FINAL',
          roundNumber: 90,
          matchDate: normDate,
          matchTime: '21:30',
          homeTeamId: s2.team.teamId,
          awayTeamId: s3.team.teamId,
          homeScore: null,
          awayScore: null,
          matchStatus: 'Upcoming',
          isLocked: false,
          updatedBy: adminUid,
        },
      ]);
    });
    return { sf1: `${s1.team.clubName} vs ${s4.team.clubName}`, sf2: `${s2.team.clubName} vs ${s3.team.clubName}` };
  } catch (error) {
    if (error instanceof Error && error.message === 'NOT_ENOUGH_TEAMS') throw error;
    wrapDbError('Semi-final generation failed', error);
  }
}

export async function adminGenerateGrandFinal(adminUid: string, matchDate: string) {
  try {
    const sfRows = await db
      .select()
      .from(matches)
      .where(eq(matches.stage, 'SEMI_FINAL'))
      .orderBy(asc(matches.matchId));
    const sf1 = sfRows.find((m) => m.matchId === 'SF-1');
    const sf2 = sfRows.find((m) => m.matchId === 'SF-2');
    if (
      !sf1 ||
      !sf2 ||
      sf1.matchStatus !== 'Completed' ||
      sf2.matchStatus !== 'Completed' ||
      sf1.homeScore === null ||
      sf1.awayScore === null ||
      sf2.homeScore === null ||
      sf2.awayScore === null
    ) {
      throw new Error('SEMI_FINALS_INCOMPLETE');
    }
    if (sf1.homeScore === sf1.awayScore || sf2.homeScore === sf2.awayScore) {
      throw new Error('SEMI_FINALS_TIED');
    }

    const w1 = sf1.homeScore > sf1.awayScore ? sf1.homeTeamId : sf1.awayTeamId;
    const w2 = sf2.homeScore > sf2.awayScore ? sf2.homeTeamId : sf2.awayTeamId;
    const normDate = normalizeDhakaDate(matchDate);

    await db.transaction(async (tx) => {
      await tx.delete(matches).where(eq(matches.matchId, 'FINAL'));
      await tx.insert(matches).values({
        matchId: 'FINAL',
        stage: 'FINAL',
        roundNumber: 99,
        matchDate: normDate,
        matchTime: '22:00',
        homeTeamId: w1,
        awayTeamId: w2,
        homeScore: null,
        awayScore: null,
        matchStatus: 'Upcoming',
        isLocked: false,
        updatedBy: adminUid,
      });
      await tx
        .update(settings)
        .set({ finalMatchId: 'FINAL', updatedAt: new Date() })
        .where(eq(settings.id, 1));
    });

    return { matchId: 'FINAL', homeTeamId: w1, awayTeamId: w2 };
  } catch (error) {
    if (
      error instanceof Error &&
      ['SEMI_FINALS_INCOMPLETE', 'SEMI_FINALS_TIED'].includes(error.message)
    ) {
      throw error;
    }
    wrapDbError('Grand Final generation failed', error);
  }
}

export async function adminUpdateSettings(payload: {
  championMode?: ChampionMode;
  tournamentStatus?: TournamentStatus;
  giftNote?: string;
  registrationOpensAt?: string;
}) {
  try {
    const existing = await db.select().from(settings).where(eq(settings.id, 1)).limit(1);
    const current = existing[0];
    if (!current) throw new Error('SETTINGS_MISSING');
    const updated = await db
      .update(settings)
      .set({
        championMode: payload.championMode ?? current.championMode,
        tournamentStatus: payload.tournamentStatus ?? current.tournamentStatus,
        giftNote: payload.giftNote ?? current.giftNote,
        registrationOpensAt: payload.registrationOpensAt ?? current.registrationOpensAt,
        updatedAt: new Date(),
      })
      .where(eq(settings.id, 1))
      .returning();
    return updated[0];
  } catch (error) {
    wrapDbError('Settings update failed', error);
  }
}

export async function adminAddHallOfFame(payload: {
  seasonLabel: string;
  clubName: string;
  playerName: string;
  runnerUpClub?: string;
  runnerUpPlayer?: string;
  photoUrl?: string;
  scoreline?: string;
  notes?: string;
}) {
  try {
    const inserted = await db
      .insert(hallOfFame)
      .values({
        seasonLabel: payload.seasonLabel,
        clubName: payload.clubName,
        playerName: payload.playerName,
        runnerUpClub: payload.runnerUpClub ?? '',
        runnerUpPlayer: payload.runnerUpPlayer ?? '',
        photoUrl: payload.photoUrl ?? '',
        scoreline: payload.scoreline ?? '',
        notes: payload.notes ?? '',
      })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('Hall of Fame insert failed', error);
  }
}
