import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Crown,
  Flame,
  Gift,
  History,
  Swords,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { ClubCrest } from './ClubCrest';
import { KnockoutClashCard } from './KnockoutClashCard';
import { SmartFaceImage } from './SmartFaceImage';
import { usePhotoZoom } from './PhotoZoom';
import { getLeagueProgress, getRegistrationStatus } from '../lib/registration';
import { computeGroupStandings } from '../lib/tournamentMath';
import type { Team, TournamentSnapshot } from '../types/tournament';

interface HeroSlideshowProps {
  snapshot: TournamentSnapshot;
  teamsById: Map<string, Team>;
  onNavigate: (tab: 'standings' | 'matches' | 'rules' | 'champions' | 'my-team' | 'register') => void;
  onOpenKnockout?: () => void;
}

const HERO_STADIUM_IMG = '/src/assets/images/hero_cyber_stadium_1798265463364.jpg';
const SLIDE_COUNT = 5;
const SLIDE_INTERVAL_MS = 6000;

function useCountdown(targetIso: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  if (!targetIso) {
    return { now, active: false, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const targetMs = new Date(targetIso).getTime();
  const diff = targetMs - now;
  if (Number.isNaN(targetMs) || diff <= 0) {
    return { now, active: false, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSec = Math.floor(diff / 1000);
  return {
    now,
    active: true,
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
  };
}

function findMatchingTeam(teams: Team[], clubName: string, playerName: string): Team | undefined {
  const club = clubName.trim().toLowerCase();
  const player = playerName.trim().toLowerCase();
  if (!club && !player) return undefined;
  return (
    teams.find((t) => club && t.clubName.trim().toLowerCase() === club) ??
    teams.find((t) => player && t.playerName.trim().toLowerCase() === player)
  );
}

const BASE_SLIDE_LABELS = [
  'Announcement',
  'Season History',
  'League Leader',
  'Top Scorer Team',
] as const;

export function HeroSlideshow({
  snapshot,
  teamsById,
  onNavigate,
  onOpenKnockout,
}: HeroSlideshowProps) {
  const { openZoom } = usePhotoZoom();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [tickNow, setTickNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setTickNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SLIDE_COUNT);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [paused, activeIndex]);

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + SLIDE_COUNT) % SLIDE_COUNT);
  }, []);

  const goNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % SLIDE_COUNT);
  }, []);

  const regStatus = getRegistrationStatus(snapshot.settings, tickNow);
  const countdown = useCountdown(regStatus.targetIso);
  const progress = getLeagueProgress(snapshot);
  const isLeagueOnly = snapshot.settings.championMode === 'LEAGUE_ONLY';
  const isGroupMode = snapshot.settings.championMode === 'GROUP_KNOCKOUT';
  const groupCount = snapshot.settings.groupCount ?? 2;
  const advancePerGroup = snapshot.settings.advancePerGroup ?? 2;
  const groupTables = useMemo(
    () =>
      isGroupMode
        ? computeGroupStandings(snapshot.teams, snapshot.matches, groupCount)
        : [],
    [isGroupMode, snapshot.teams, snapshot.matches, groupCount],
  );
  const pad = (n: number) => String(n).padStart(2, '0');

  const leader = snapshot.standings[0] ?? null;
  const hasPlayedAny = snapshot.standings.some((s) => s.mp > 0);

  const sortedScorers = useMemo(() => {
    if (snapshot.standings.length === 0) return [];
    return [...snapshot.standings].sort((a, b) => {
      if (b.gf !== a.gf) return b.gf - a.gf;
      if (b.gd !== a.gd) return b.gd - a.gd;
      return a.mp - b.mp;
    });
  }, [snapshot.standings]);

  const topScorerRow = sortedScorers[0] ?? null;
  const secondScorerRow = sortedScorers[1] && sortedScorers[1].gf > 0 ? sortedScorers[1] : null;

  const groupStageStats = useMemo(() => {
    if (!isGroupMode) {
      return {
        totalMatches: 0,
        completedMatches: 0,
        liveMatches: 0,
        totalGoals: 0,
        pct: 0,
        nextMatch: null as (typeof snapshot.matches)[number] | null,
      };
    }
    const groupMatches = snapshot.matches.filter((m) => m.stage === 'GROUP');
    const completed = groupMatches.filter(
      (m) => m.matchStatus === 'Completed' && m.homeScore !== null && m.awayScore !== null,
    );
    const live = groupMatches.filter((m) => m.matchStatus === 'Live');
    const totalGoals = completed.reduce(
      (sum, m) => sum + (m.homeScore ?? 0) + (m.awayScore ?? 0),
      0,
    );
    const totalMatches = groupMatches.length;
    const completedMatches = completed.length;
    const pct = totalMatches > 0 ? Math.round((completedMatches / totalMatches) * 100) : 0;
    const upcoming = groupMatches
      .filter((m) => m.matchStatus === 'Upcoming')
      .sort((a, b) => a.matchDate.localeCompare(b.matchDate) || a.matchTime.localeCompare(b.matchTime));
    const nextMatch = live[0] ?? upcoming[0] ?? null;
    return {
      totalMatches,
      completedMatches,
      liveMatches: live.length,
      totalGoals,
      pct,
      nextMatch,
    };
  }, [isGroupMode, snapshot.matches]);

  const recentCompleted = useMemo(() => {
    return snapshot.matches
      .filter((m) => m.matchStatus === 'Completed' && m.homeScore !== null && m.awayScore !== null)
      .sort((a, b) => b.matchDate.localeCompare(a.matchDate) || b.matchTime.localeCompare(a.matchTime))
      .slice(0, 3);
  }, [snapshot.matches]);

  const sortBySchedule = (a: (typeof snapshot.matches)[number], b: (typeof snapshot.matches)[number]) =>
    a.matchDate.localeCompare(b.matchDate) ||
    a.matchTime.localeCompare(b.matchTime) ||
    a.matchId.localeCompare(b.matchId);

  const qfMatches = useMemo(
    () => snapshot.matches.filter((m) => m.stage === 'QUARTER_FINAL').sort(sortBySchedule),
    [snapshot.matches],
  );
  const sfMatches = useMemo(
    () => snapshot.matches.filter((m) => m.stage === 'SEMI_FINAL').sort(sortBySchedule),
    [snapshot.matches],
  );
  const koFinalMatches = useMemo(
    () =>
      snapshot.matches
        .filter(
          (m) =>
            m.stage === 'FINAL' ||
            (Boolean(snapshot.settings.finalMatchId) && m.matchId === snapshot.settings.finalMatchId),
        )
        .slice(0, 1),
    [snapshot.matches, snapshot.settings.finalMatchId],
  );

  // Automatically preview the 4 Quarter-Final clashes the moment the Group Stage ends
  // (A1 vs B2, B1 vs A2, C1 vs D2, D1 vs C2) even before official QF matches are generated.
  const isGroupStageComplete =
    isGroupMode &&
    groupStageStats.totalMatches > 0 &&
    groupStageStats.completedMatches >= groupStageStats.totalMatches;

  const autoQfPairings = useMemo(() => {
    if (!isGroupStageComplete || qfMatches.length > 0 || groupTables.length !== 4 || advancePerGroup !== 2) {
      return [];
    }
    const [gA, gB, gC, gD] = groupTables;
    const pairs = [
      { label: 'QF 1 · A1 vs B2', homeTeam: gA?.standings[0]?.team, awayTeam: gB?.standings[1]?.team },
      { label: 'QF 2 · B1 vs A2', homeTeam: gB?.standings[0]?.team, awayTeam: gA?.standings[1]?.team },
      { label: 'QF 3 · C1 vs D2', homeTeam: gC?.standings[0]?.team, awayTeam: gD?.standings[1]?.team },
      { label: 'QF 4 · D1 vs C2', homeTeam: gD?.standings[0]?.team, awayTeam: gC?.standings[1]?.team },
    ];
    return pairs.every((p) => p.homeTeam && p.awayTeam) ? pairs : [];
  }, [isGroupStageComplete, qfMatches.length, groupTables, advancePerGroup]);

  const knockoutSlideMode: 'FINAL' | 'SEMI_FINAL' | 'QUARTER_FINAL' | null = isLeagueOnly
    ? null
    : koFinalMatches.length > 0
      ? 'FINAL'
      : sfMatches.length > 0
        ? 'SEMI_FINAL'
        : qfMatches.length > 0 || autoQfPairings.length === 4
          ? 'QUARTER_FINAL'
          : null;

  // Slide 5 Champion logic:
  // 1) If current tournament has a crowned Champion (completed non-tied Final, or completed LEAGUE_ONLY with matches) -> show Current Champion.
  // 2) Otherwise (not announced yet, or after clearing/resetting before a new tournament starts) -> show Previous Tournament Champion from Hall of Fame.
  const finalMatch = !isLeagueOnly
    ? snapshot.matches.find(
        (m) => m.stage === 'FINAL' || m.matchId === snapshot.settings.finalMatchId,
      )
    : undefined;
  const isCurrentFinalDone = Boolean(
    finalMatch &&
      finalMatch.matchStatus === 'Completed' &&
      finalMatch.homeScore !== null &&
      finalMatch.awayScore !== null &&
      finalMatch.homeScore !== finalMatch.awayScore,
  );
  const isCurrentLeagueDone = Boolean(
    isLeagueOnly &&
      snapshot.settings.tournamentStatus === 'COMPLETED' &&
      hasPlayedAny &&
      leader,
  );
  const prevChampion = snapshot.hallOfFame[0] ?? null;

  let champSlide: {
    isCurrent: boolean;
    badge: string;
    seasonLabel: string;
    clubName: string;
    playerName: string;
    scoreline: string;
    notes: string;
    runnerUpClub: string;
    runnerUpPlayer: string;
    champPlayerPhoto: string;
    champClubPhoto: string;
    runnerPlayerPhoto: string;
    runnerClubPhoto: string;
  } | null = null;

  if (isCurrentFinalDone && finalMatch) {
    const homeWon = (finalMatch.homeScore ?? 0) > (finalMatch.awayScore ?? 0);
    const champTeam = teamsById.get(homeWon ? finalMatch.homeTeamId : finalMatch.awayTeamId);
    const runnerTeam = teamsById.get(homeWon ? finalMatch.awayTeamId : finalMatch.homeTeamId);
    const cClub = champTeam?.clubName ?? 'Champion';
    const rClub = runnerTeam?.clubName ?? '';
    champSlide = {
      isCurrent: true,
      badge: 'Current Tournament Champion',
      seasonLabel: snapshot.settings.seasonLabel,
      clubName: cClub,
      playerName: champTeam?.playerName ?? '',
      scoreline: `${cClub} ${homeWon ? finalMatch.homeScore : finalMatch.awayScore} – ${homeWon ? finalMatch.awayScore : finalMatch.homeScore} ${rClub}`,
      notes: snapshot.settings.giftNote,
      runnerUpClub: rClub,
      runnerUpPlayer: runnerTeam?.playerName ?? '',
      champPlayerPhoto: champTeam?.playerPhotoUrl ?? '',
      champClubPhoto: champTeam?.clubPhotoUrl ?? '',
      runnerPlayerPhoto: runnerTeam?.playerPhotoUrl ?? '',
      runnerClubPhoto: runnerTeam?.clubPhotoUrl ?? '',
    };
  } else if (isCurrentLeagueDone && leader) {
    const s2 = snapshot.standings[1] ?? null;
    champSlide = {
      isCurrent: true,
      badge: 'Current League Champion',
      seasonLabel: snapshot.settings.seasonLabel,
      clubName: leader.team.clubName,
      playerName: leader.team.playerName,
      scoreline: `${leader.pts} PTS · GD ${leader.gd >= 0 ? '+' : ''}${leader.gd}`,
      notes: snapshot.settings.giftNote,
      runnerUpClub: s2?.team.clubName ?? '',
      runnerUpPlayer: s2?.team.playerName ?? '',
      champPlayerPhoto: leader.team.playerPhotoUrl,
      champClubPhoto: leader.team.clubPhotoUrl,
      runnerPlayerPhoto: s2?.team.playerPhotoUrl ?? '',
      runnerClubPhoto: s2?.team.clubPhotoUrl ?? '',
    };
  } else if (prevChampion) {
    const prevChampTeam = findMatchingTeam(
      snapshot.teams,
      prevChampion.clubName,
      prevChampion.playerName,
    );
    const prevRunnerTeam = findMatchingTeam(
      snapshot.teams,
      prevChampion.runnerUpClub,
      prevChampion.runnerUpPlayer,
    );
    champSlide = {
      isCurrent: false,
      badge: 'Previous Tournament Champion',
      seasonLabel: prevChampion.seasonLabel,
      clubName: prevChampion.clubName,
      playerName: prevChampion.playerName,
      scoreline: prevChampion.scoreline || 'Official Champion',
      notes: prevChampion.notes,
      runnerUpClub: prevChampion.runnerUpClub,
      runnerUpPlayer: prevChampion.runnerUpPlayer,
      champPlayerPhoto: prevChampion.photoUrl || prevChampTeam?.playerPhotoUrl || '',
      champClubPhoto: prevChampion.clubPhotoUrl || prevChampTeam?.clubPhotoUrl || '',
      runnerPlayerPhoto: prevChampion.runnerUpPhotoUrl || prevRunnerTeam?.playerPhotoUrl || '',
      runnerClubPhoto: prevChampion.runnerUpClubPhotoUrl || prevRunnerTeam?.clubPhotoUrl || '',
    };
  }

  const slideLabels = [
    BASE_SLIDE_LABELS[0],
    BASE_SLIDE_LABELS[1],
    knockoutSlideMode === 'FINAL'
      ? 'Grand Final'
      : knockoutSlideMode === 'SEMI_FINAL'
        ? 'Semi-Finals'
        : knockoutSlideMode === 'QUARTER_FINAL'
          ? 'Quarter-Finals'
          : isGroupMode
            ? 'Group Leaders'
            : BASE_SLIDE_LABELS[2],
    BASE_SLIDE_LABELS[3],
    champSlide?.isCurrent ? 'Current Champion' : 'Previous Champion',
  ];

  const pctComplete =
    progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0;

  return (
    <section
      aria-label="Tournament highlights slideshow"
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0B1120]"
    >
      {/* Background Arena Image + Measured Contrast Scrim */}
      <img
        src={HERO_STADIUM_IMG}
        alt="Efootball Super League cyber stadium arena"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover opacity-45"
      />
      <div
        className="absolute inset-0 bg-gradient-to-r from-[#050811] via-[#050811]/90 to-[#050811]/55"
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 bg-gradient-to-t from-[#050811] via-transparent to-transparent"
        aria-hidden="true"
      />

      {/* Slide 4 Full-Bleed Right-Side Top Scorer Portrait (Desktop, matches Champion Banner) */}
      {activeIndex === 3 && topScorerRow && topScorerRow.gf > 0 && topScorerRow.team.playerPhotoUrl && (
        <div
          key="slide-3-backdrop-photo"
          className="ef-slide-in-ltr hidden lg:block absolute top-0 right-0 bottom-0 w-[44%] z-[5] overflow-hidden"
        >
          <SmartFaceImage
            src={topScorerRow.team.playerPhotoUrl}
            alt={`${topScorerRow.team.playerName} (${topScorerRow.team.clubName}) top scorer team`}
            referrerPolicy="no-referrer"
            targetY={0.42}
            maxZoom={1.18}
            onClick={() =>
              openZoom(
                topScorerRow.team.playerPhotoUrl,
                `Top Scorer Team · ${topScorerRow.team.playerName} (${topScorerRow.team.clubName} · ${topScorerRow.gf} Goals)`,
              )
            }
            className="h-full w-full object-cover cursor-pointer hover:scale-[1.03] transition-transform duration-300"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#050811] via-[#050811]/25 to-transparent pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#050811]/75 via-transparent to-transparent pointer-events-none"
          />
          {topScorerRow.team.clubPhotoUrl && (
            <button
              type="button"
              onClick={() =>
                openZoom(topScorerRow.team.clubPhotoUrl, `${topScorerRow.team.clubName} Crest`)
              }
              className="absolute bottom-16 right-6 z-10 h-14 w-14 rounded-xl overflow-hidden border-2 border-[#F5B700] bg-[#050811]/90 shadow-xl cursor-pointer"
              title={`${topScorerRow.team.clubName} logo`}
            >
              <img
                src={topScorerRow.team.clubPhotoUrl}
                alt={`${topScorerRow.team.clubName} logo`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </button>
          )}
        </div>
      )}

      {/* Slide 5 Full-Bleed Right-Side Champion Portrait (Desktop) */}
      {activeIndex === 4 && champSlide?.champPlayerPhoto && (
        <div
          key="slide-4-backdrop-photo"
          className="ef-slide-in-ltr hidden lg:block absolute top-0 right-0 bottom-0 w-[44%] z-[5] overflow-hidden"
        >
          <SmartFaceImage
            src={champSlide.champPlayerPhoto}
            alt={`${champSlide.playerName} (${champSlide.clubName}) champion`}
            referrerPolicy="no-referrer"
            targetY={0.42}
            maxZoom={1.18}
            onClick={() =>
              openZoom(
                champSlide.champPlayerPhoto,
                `Champion · ${champSlide.playerName} (${champSlide.clubName})`,
              )
            }
            className="h-full w-full object-cover cursor-pointer hover:scale-[1.03] transition-transform duration-300"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#050811] via-[#050811]/25 to-transparent pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#050811]/75 via-transparent to-transparent pointer-events-none"
          />
          {champSlide.champClubPhoto && (
            <button
              type="button"
              onClick={() =>
                openZoom(champSlide.champClubPhoto, `${champSlide.clubName} Crest`)
              }
              className="absolute bottom-16 right-6 z-10 h-14 w-14 rounded-xl overflow-hidden border-2 border-[#F5B700] bg-[#050811]/90 shadow-xl cursor-pointer"
              title={`${champSlide.clubName} logo`}
            >
              <img
                src={champSlide.champClubPhoto}
                alt={`${champSlide.clubName} logo`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </button>
          )}
        </div>
      )}

      {/* Main Slide Viewport */}
      <div
        className={`relative z-10 min-h-[360px] sm:min-h-[390px] p-6 sm:p-10 lg:p-12 pb-16 sm:pb-16 flex flex-col justify-center ${
          (activeIndex === 4 && champSlide?.champPlayerPhoto) ||
          (activeIndex === 3 && topScorerRow && topScorerRow.gf > 0 && topScorerRow.team.playerPhotoUrl)
            ? 'lg:pointer-events-none'
            : ''
        }`}
      >
        {/* Slide 0: New Tournament Announcement */}
        {activeIndex === 0 && (
          <div
            key="slide-0"
            className="ef-slide-in-ltr grid grid-cols-1 lg:grid-cols-12 gap-8 items-end"
          >
            <div className="lg:col-span-8 space-y-5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[#00F0FF] tracking-wide">
                <span>{snapshot.settings.tournamentName || 'eFootball Hub'}</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="text-[#F5B700]">
                  {isLeagueOnly
                    ? 'League Mode'
                    : snapshot.settings.championMode === 'GROUP_KNOCKOUT'
                      ? 'World Cup Groups + Knockout'
                      : 'Double Round-Robin + Knockout'}
                </span>
              </div>

              <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-6xl leading-[1.03] tracking-tight text-white max-w-2xl">
                {snapshot.settings.seasonLabel}
              </h1>

              <p className="text-slate-300 text-sm sm:text-base max-w-xl leading-relaxed">
                {snapshot.settings.heroDescription?.trim() ||
                  (snapshot.settings.championMode === 'GROUP_KNOCKOUT'
                    ? 'Compete through the World Cup Group Stage and Knockout rounds with live standings and instant score updates.'
                    : 'Every club meets every opponent across Master League fixtures with live standings and instant score updates.')}
                {snapshot.settings.giftNote?.trim() && (
                  <span className="block mt-1.5 text-[#F5B700]/95 font-medium">
                    {snapshot.settings.giftNote}
                  </span>
                )}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {regStatus.isOpen && (
                  <button
                    onClick={() => onNavigate('register')}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#F5B700] px-5 py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#FFC933] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    Register Now
                  </button>
                )}
                <button
                  onClick={() => onNavigate('matches')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#00F0FF] px-5 py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View Fixtures
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  onClick={() => onNavigate('standings')}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-5 py-2.5 text-sm font-semibold text-slate-100 hover:border-[#00F0FF]/50 hover:text-[#00F0FF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isGroupMode ? 'Group Tables' : 'Points Table'}
                </button>
                <button
                  onClick={() => onNavigate('rules')}
                  className="px-3 py-2.5 text-sm font-medium text-slate-300 hover:text-white underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer font-bengali"
                >
                  নিয়মাবলী (Rules)
                </button>
              </div>
            </div>

            <div className="lg:col-span-4">
              <div className="glass-panel rounded-xl border border-[#F5B700]/30 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                  <span className="font-medium text-[#F5B700]">{regStatus.label}</span>
                  <span className="font-mono-tabular text-slate-400">Asia/Dhaka</span>
                </div>

                {countdown.active ? (
                  <div className="grid grid-cols-4 gap-2 text-center font-mono-tabular">
                    {[
                      ['Days', countdown.days],
                      ['Hrs', countdown.hours],
                      ['Min', countdown.minutes],
                      ['Sec', countdown.seconds],
                    ].map(([label, val]) => (
                      <div
                        key={String(label)}
                        className="rounded-lg bg-[#050811]/70 border border-white/[0.06] py-2.5"
                      >
                        <div className="text-xl font-bold text-[#00F0FF]">{pad(Number(val))}</div>
                        <div className="text-[11px] text-slate-400">{label}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-1">
                    <p className="font-display text-2xl font-bold text-white">
                      {regStatus.isOpen ? 'Portal Accepting Teams' : regStatus.seasonTitle}
                    </p>
                    <p className="text-xs text-slate-400 font-mono-tabular">
                      {regStatus.isOpen
                        ? 'Submit your club & UID now'
                        : regStatus.state === 'CLOSED'
                          ? 'Registration window has ended'
                          : snapshot.settings.tournamentStatus === 'COMPLETED'
                            ? 'Tournament completed'
                            : snapshot.settings.championMode === 'GROUP_KNOCKOUT'
                              ? 'World Cup stage in progress'
                              : 'League stage in progress'}
                    </p>
                  </div>
                )}

                {regStatus.isOpen && (
                  <button
                    onClick={() => onNavigate('register')}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#F5B700] py-2 text-xs font-semibold text-[#050811] hover:bg-[#FFC933] transition-colors cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Open Registration Form
                  </button>
                )}

                <div className="pt-3 border-t border-white/[0.08] flex items-start gap-2.5 text-xs text-slate-300">
                  <Gift className="h-4 w-4 text-[#F5B700] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Champion Gift from{' '}
                    <strong className="text-white">{snapshot.settings.adminName}</strong>
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Slide 1: Running Tournament History */}
        {activeIndex === 1 && (
          <div key="slide-1" className="ef-slide-in-ltr grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#00F0FF]">
                <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Running Tournament History</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="text-slate-300">{snapshot.settings.seasonLabel}</span>
              </div>

              <h2 className="font-display font-bold text-3xl sm:text-5xl leading-[1.05] text-white">
                {snapshot.kpis.matchesPlayed > 0
                  ? `${snapshot.kpis.matchesPlayed} Matches Played So Far`
                  : 'Season Fixtures Ready to Kick Off'}
              </h2>

              <div className="space-y-2 max-w-md">
                <div className="flex items-center justify-between text-xs font-mono-tabular">
                  <span className="text-slate-300">Season Progress</span>
                  <span className="text-[#00F0FF] font-semibold">
                    {progress.completed} / {progress.total} ({pctComplete}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#00F0FF] to-[#F5B700] transition-all duration-300"
                    style={{ width: `${pctComplete}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 max-w-md pt-1 font-mono-tabular">
                <div>
                  <p className="text-xs text-slate-400">Clubs</p>
                  <p className="text-2xl sm:text-3xl font-bold text-white">
                    {snapshot.kpis.totalTeams}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Total Goals</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#F5B700]">
                    {snapshot.kpis.totalGoals}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Live Now</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#00F0FF]">
                    {snapshot.kpis.liveCount}
                  </p>
                </div>
              </div>

              <div className="pt-1">
                <button
                  onClick={() => onNavigate('matches')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#00F0FF] px-5 py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] transition-colors cursor-pointer"
                >
                  Full Match History
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-3">
              <p className="text-xs font-medium text-slate-400">Recent Completed Results</p>
              {recentCompleted.length === 0 ? (
                <div className="glass-panel rounded-xl border border-white/[0.08] p-6 text-sm text-slate-300">
                  No completed results yet for {snapshot.settings.seasonLabel}. Results will appear
                  here automatically after Matchday 1 finishes.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {recentCompleted.map((m) => {
                    const home = teamsById.get(m.homeTeamId);
                    const away = teamsById.get(m.awayTeamId);
                    return (
                      <div
                        key={m.matchId}
                        className="glass-panel rounded-xl border border-white/[0.08] px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          {home && <ClubCrest team={home} size="sm" />}
                          <span className="text-sm font-semibold text-white truncate">
                            {home?.clubName ?? 'Home'}
                          </span>
                        </div>
                        <div className="font-mono-tabular text-sm font-bold text-[#00F0FF] px-2 shrink-0 whitespace-nowrap">
                          {m.homeScore} – {m.awayScore}
                        </div>
                        <div className="flex items-center justify-end gap-2 min-w-0 flex-1 text-right">
                          <span className="text-sm font-semibold text-white truncate">
                            {away?.clubName ?? 'Away'}
                          </span>
                          {away && <ClubCrest team={away} size="sm" />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Slide 2: Aggressive Knockout Round Showdown -> Group Leaders -> League Leader */}
        {activeIndex === 2 && (
          <div key="slide-2" className="ef-slide-in-ltr grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {knockoutSlideMode ? (
              <div className="lg:col-span-12 space-y-5">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular font-bold uppercase tracking-wider">
                      <Swords className="h-4 w-4 text-[#F5B700] shrink-0" aria-hidden="true" />
                      <span className="text-[#38BDF8]">Knockout Stage</span>
                      <span aria-hidden="true" className="text-slate-500">·</span>
                      <span
                        className={
                          knockoutSlideMode === 'SEMI_FINAL' || knockoutSlideMode === 'FINAL'
                            ? 'text-slate-200 normal-case italic font-medium'
                            : 'text-[#FB923C]'
                        }
                      >
                        {knockoutSlideMode === 'FINAL'
                          ? 'Legends are made under final lights.'
                          : knockoutSlideMode === 'SEMI_FINAL'
                            ? 'Ninety minutes to earn the right to dream.'
                            : '4 Matches · Win or Go Home'}
                      </span>
                    </div>
                    <h2 className="font-display italic font-black uppercase tracking-tight text-3xl sm:text-4xl lg:text-[42px] leading-none text-white [text-shadow:0_4px_18px_rgba(0,0,0,0.65)]">
                      {knockoutSlideMode === 'FINAL' ? (
                        <>
                          Grand <span className="text-[#F5B700]">Final</span> Showdown
                        </>
                      ) : knockoutSlideMode === 'SEMI_FINAL' ? (
                        <>
                          Semi-<span className="text-[#EF4444]">Final</span>{' '}
                          <span className="text-[#3B82F6]">Round</span>
                        </>
                      ) : (
                        <>
                          Quarter-<span className="text-[#38BDF8]">Final</span>{' '}
                          <span className="text-[#FB923C]">Round</span>
                        </>
                      )}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => (onOpenKnockout ? onOpenKnockout() : onNavigate('matches'))}
                    className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#0284C7] via-[#00F0FF] to-[#F5B700] px-5 py-2.5 text-sm font-black uppercase tracking-wide text-[#050811] hover:brightness-110 transition-all shadow-[0_0_24px_rgba(0,240,255,0.28)] cursor-pointer"
                  >
                    <Swords className="h-4 w-4" aria-hidden="true" />
                    View Knockout Bracket
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {knockoutSlideMode === 'FINAL' && koFinalMatches[0] && (
                  <KnockoutClashCard
                    label="Grand Final"
                    match={koFinalMatches[0]}
                    homeTeam={teamsById.get(koFinalMatches[0].homeTeamId)}
                    awayTeam={teamsById.get(koFinalMatches[0].awayTeamId)}
                    seasonLabel={snapshot.settings.seasonLabel}
                    variant="final"
                  />
                )}

                {knockoutSlideMode === 'SEMI_FINAL' && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {sfMatches.slice(0, 2).map((m, idx) => (
                      <KnockoutClashCard
                        key={m.matchId}
                        label={`Semi-Final ${idx + 1}`}
                        match={m}
                        homeTeam={teamsById.get(m.homeTeamId)}
                        awayTeam={teamsById.get(m.awayTeamId)}
                        variant="featured"
                      />
                    ))}
                  </div>
                )}

                {knockoutSlideMode === 'QUARTER_FINAL' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {qfMatches.length > 0
                      ? qfMatches.slice(0, 4).map((m, idx) => (
                          <KnockoutClashCard
                            key={m.matchId}
                            label={`Quarter-Final ${idx + 1}`}
                            match={m}
                            homeTeam={teamsById.get(m.homeTeamId)}
                            awayTeam={teamsById.get(m.awayTeamId)}
                            variant="compact"
                          />
                        ))
                      : autoQfPairings.map((pair) => (
                          <KnockoutClashCard
                            key={pair.label}
                            label={pair.label}
                            homeTeam={pair.homeTeam}
                            awayTeam={pair.awayTeam}
                            variant="compact"
                          />
                        ))}
                  </div>
                )}
              </div>
            ) : isGroupMode && groupTables.some((g) => g.standings.length > 0) ? (
              <div className="lg:col-span-12 space-y-5">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#00F0FF]">
                      <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>World Cup Group Stage Leaders</span>
                      <span aria-hidden="true" className="text-slate-500">·</span>
                      <span className="text-[#F5B700]">Top {advancePerGroup} Advance</span>
                    </div>
                    <h2 className="font-display font-bold text-3xl sm:text-4xl text-white">
                      {hasPlayedAny ? 'Current Group Standings Snapshot' : 'Group Stage Ready'}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="hidden sm:flex items-center gap-4 rounded-xl border border-white/10 bg-[#050811]/70 px-4 py-2 font-mono-tabular text-xs">
                      <div>
                        <span className="text-slate-400">Played </span>
                        <span className="font-bold text-white">
                          {groupStageStats.completedMatches}/{groupStageStats.totalMatches}
                        </span>
                      </div>
                      <span className="h-3 w-px bg-white/10" aria-hidden="true" />
                      <div>
                        <span className="text-slate-400">Goals </span>
                        <span className="font-bold text-[#F5B700]">
                          {groupStageStats.totalGoals}
                        </span>
                      </div>
                      <span className="h-3 w-px bg-white/10" aria-hidden="true" />
                      <div>
                        <span className="text-slate-400">Qualifying </span>
                        <span className="font-bold text-[#00F0FF]">
                          {groupTables.length * advancePerGroup}
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={() => onNavigate('standings')}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#00F0FF] px-5 py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] transition-colors cursor-pointer"
                    >
                      View Group Tables
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div
                  className={`grid grid-cols-1 sm:grid-cols-2 ${
                    groupTables.length >= 4 ? 'lg:grid-cols-4' : ''
                  } gap-3.5`}
                >
                  {groupTables.map((group) => {
                    const top = group.standings[0];
                    if (!top) return null;
                    const chasers = group.standings.slice(1, 3);
                    const groupGoals = group.standings.reduce((sum, r) => sum + r.gf, 0);
                    return (
                      <div
                        key={group.groupName}
                        className="glass-panel rounded-xl border border-[#00F0FF]/30 p-3.5 flex flex-col gap-3"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
                          <span className="font-semibold text-[#00F0FF] tracking-wide">
                            GROUP {group.groupName}
                          </span>
                          <span className="text-slate-400">
                            {group.matchesCompleted}/{group.matchesTotal} MP · {groupGoals} G
                          </span>
                        </div>

                        {/* #1 Group Leader Row */}
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative shrink-0">
                              {top.team.playerPhotoUrl ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openZoom(
                                      top.team.playerPhotoUrl,
                                      `Group ${group.groupName} Leader · ${top.team.playerName} (${top.team.clubName})`,
                                    )
                                  }
                                  className="block h-11 w-11 rounded-xl overflow-hidden border border-[#F5B700]/70 bg-[#050811] cursor-pointer"
                                  title={`View ${top.team.playerName}`}
                                >
                                  <SmartFaceImage
                                    src={top.team.playerPhotoUrl}
                                    alt={top.team.playerName}
                                    referrerPolicy="no-referrer"
                                    targetY={0.45}
                                    maxZoom={1}
                                    className="h-full w-full object-cover"
                                  />
                                </button>
                              ) : (
                                <ClubCrest team={top.team} size="sm" />
                              )}
                              {top.team.playerPhotoUrl && top.team.clubPhotoUrl && (
                                <img
                                  src={top.team.clubPhotoUrl}
                                  alt={`${top.team.clubName} logo`}
                                  referrerPolicy="no-referrer"
                                  className="absolute -bottom-1 -right-1 h-4 w-4 rounded object-cover border border-[#050811] bg-[#050811] pointer-events-none"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-white truncate">
                                {top.team.clubName}
                              </p>
                              <p className="text-[11px] text-slate-300 truncate">
                                {top.team.playerName}
                              </p>
                              <p className="text-[10px] font-mono-tabular text-slate-400">
                                {top.w}W-{top.d}D-{top.l}L · GF {top.gf}
                              </p>
                            </div>
                          </div>
                          <div className="text-right font-mono-tabular shrink-0">
                            <p className="text-lg font-bold text-[#F5B700] leading-tight">
                              {top.pts}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              PTS · {top.gd >= 0 ? `+${top.gd}` : top.gd}
                            </p>
                          </div>
                        </div>

                        {/* Qualification Chasers (#2 & #3) */}
                        {chasers.length > 0 && (
                          <div className="pt-2.5 border-t border-white/[0.08] space-y-1.5">
                            {chasers.map((row, cIdx) => {
                              const rank = cIdx + 2;
                              const isAdvancing = rank <= advancePerGroup;
                              return (
                                <div
                                  key={row.team.teamId}
                                  className="flex items-center justify-between gap-2 text-xs"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className={`w-4 text-[10px] font-mono-tabular font-bold shrink-0 ${
                                        isAdvancing ? 'text-[#00F0FF]' : 'text-slate-500'
                                      }`}
                                    >
                                      #{rank}
                                    </span>
                                    {row.team.playerPhotoUrl ? (
                                      <SmartFaceImage
                                        src={row.team.playerPhotoUrl}
                                        alt={row.team.playerName}
                                        referrerPolicy="no-referrer"
                                        targetY={0.45}
                                        maxZoom={1}
                                        className="h-5 w-5 rounded-md object-cover border border-white/15 shrink-0"
                                      />
                                    ) : (
                                      <div className="shrink-0 scale-75 -mx-1">
                                        <ClubCrest team={row.team} size="sm" />
                                      </div>
                                    )}
                                    <span className="text-slate-200 font-medium truncate">
                                      {row.team.clubName}
                                    </span>
                                  </div>
                                  <div className="font-mono-tabular text-[11px] shrink-0 flex items-center gap-1.5">
                                    <span className="text-slate-400">
                                      {row.gd >= 0 ? `+${row.gd}` : row.gd}
                                    </span>
                                    <span
                                      className={`font-bold ${
                                        isAdvancing ? 'text-[#00F0FF]' : 'text-slate-300'
                                      }`}
                                    >
                                      {row.pts}p
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Bottom Group Stage Progress & Live Match Strip */}
                <div className="glass-panel rounded-xl border border-white/[0.08] px-4 py-3 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                      <span className="text-slate-300">Group Stage Progress</span>
                      <span className="text-[#00F0FF] font-semibold">
                        {groupStageStats.completedMatches}/{groupStageStats.totalMatches} ({groupStageStats.pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#00F0FF] to-[#F5B700] transition-all duration-300"
                        style={{ width: `${groupStageStats.pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="md:col-span-7 flex flex-wrap items-center justify-between gap-3 text-xs">
                    {topScorerRow && topScorerRow.gf > 0 ? (
                      <div className="flex items-center gap-2 min-w-0">
                        <Flame className="h-3.5 w-3.5 text-[#F5B700] shrink-0" aria-hidden="true" />
                        <span className="text-slate-400">Best Attack:</span>
                        <span className="font-semibold text-white truncate">
                          {topScorerRow.team.clubName}
                        </span>
                        <span className="font-mono-tabular text-[#F5B700] font-bold shrink-0">
                          {topScorerRow.gf}G
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-slate-400">
                        <Trophy className="h-3.5 w-3.5 text-[#00F0FF] shrink-0" aria-hidden="true" />
                        <span>{groupTables.length} active groups · {snapshot.kpis.totalTeams} clubs</span>
                      </div>
                    )}

                    {groupStageStats.nextMatch && (
                      <div className="flex items-center gap-2 font-mono-tabular min-w-0">
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            groupStageStats.nextMatch.matchStatus === 'Live'
                              ? 'text-[#00F0FF]'
                              : 'text-slate-400'
                          }`}
                        >
                          {groupStageStats.nextMatch.matchStatus === 'Live' ? 'LIVE:' : 'Next:'}
                        </span>
                        <span className="text-white truncate">
                          {teamsById.get(groupStageStats.nextMatch.homeTeamId)?.clubName ?? 'TBD'} vs{' '}
                          {teamsById.get(groupStageStats.nextMatch.awayTeamId)?.clubName ?? 'TBD'}
                        </span>
                        {groupStageStats.nextMatch.groupName && (
                          <span className="text-slate-400 shrink-0">
                            (Grp {groupStageStats.nextMatch.groupName})
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : leader && hasPlayedAny ? (
              <>
                <div className="lg:col-span-7 space-y-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#00F0FF]">
                    <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Running Tournament Leader</span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="text-[#F5B700]">Rank #1</span>
                  </div>

                  <div>
                    <h2 className="font-display font-bold text-4xl sm:text-5xl text-white leading-tight">
                      {leader.team.clubName}
                    </h2>
                    <p className="text-base text-slate-300 mt-1">
                      Manager: <span className="text-white font-medium">{leader.team.playerName}</span>
                    </p>
                  </div>

                  <div className="grid grid-cols-4 gap-3 max-w-lg font-mono-tabular">
                    <div className="glass-panel rounded-xl border border-[#00F0FF]/30 p-3">
                      <p className="text-[11px] text-slate-400">PTS</p>
                      <p className="text-2xl font-bold text-[#00F0FF]">{leader.pts}</p>
                    </div>
                    <div className="glass-panel rounded-xl border border-white/[0.08] p-3">
                      <p className="text-[11px] text-slate-400">GD</p>
                      <p className="text-2xl font-bold text-white">
                        {leader.gd >= 0 ? `+${leader.gd}` : leader.gd}
                      </p>
                    </div>
                    <div className="glass-panel rounded-xl border border-white/[0.08] p-3">
                      <p className="text-[11px] text-slate-400">MP</p>
                      <p className="text-2xl font-bold text-white">{leader.mp}</p>
                    </div>
                    <div className="glass-panel rounded-xl border border-white/[0.08] p-3">
                      <p className="text-[11px] text-slate-400">W-D-L</p>
                      <p className="text-lg font-bold text-[#F5B700] leading-8">
                        {leader.w}-{leader.d}-{leader.l}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <button
                      onClick={() => onNavigate('standings')}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#00F0FF] px-5 py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] transition-colors cursor-pointer"
                    >
                      View Points Table
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    {leader.form.length > 0 && (
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-slate-400 mr-1">Form:</span>
                        {leader.form.slice(-5).map((r, i) => (
                          <span
                            key={i}
                            className={`h-6 w-6 rounded font-mono-tabular font-bold flex items-center justify-center text-[11px] ${
                              r === 'W'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : r === 'D'
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            }`}
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-5 flex items-center justify-start lg:justify-end">
                  <div className="relative">
                    {leader.team.playerPhotoUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          openZoom(
                            leader.team.playerPhotoUrl,
                            `League Leader · ${leader.team.playerName} (${leader.team.clubName})`,
                          )
                        }
                        className="block h-44 w-44 sm:h-52 sm:w-52 rounded-2xl overflow-hidden border-2 border-[#00F0FF]/60 bg-[#050811] shadow-[0_0_45px_-12px_rgba(0,240,255,0.45)] cursor-pointer"
                      >
                        <SmartFaceImage
                          src={leader.team.playerPhotoUrl}
                          alt={leader.team.playerName}
                          referrerPolicy="no-referrer"
                          targetY={0.45}
                          maxZoom={1.15}
                          className="h-full w-full object-cover hover:scale-105 transition-transform"
                        />
                      </button>
                    ) : (
                      <div className="h-44 w-44 sm:h-52 sm:w-52 rounded-2xl border-2 border-[#00F0FF]/45 bg-[#0B1120] flex flex-col items-center justify-center gap-3">
                        <ClubCrest team={leader.team} size="lg" />
                        <span className="text-xs text-slate-400">Rank #1 Club</span>
                      </div>
                    )}
                    {leader.team.clubPhotoUrl && leader.team.playerPhotoUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          openZoom(leader.team.clubPhotoUrl, `${leader.team.clubName} Crest`)
                        }
                        className="absolute -bottom-3 -left-3 h-14 w-14 rounded-xl overflow-hidden border-2 border-[#F5B700]/80 bg-[#050811] shadow-lg cursor-pointer"
                        title={`${leader.team.clubName} logo`}
                      >
                        <img
                          src={leader.team.clubPhotoUrl}
                          alt={`${leader.team.clubName} logo`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="lg:col-span-12 space-y-4 max-w-2xl">
                <div className="flex items-center gap-2 text-xs font-medium text-[#00F0FF]">
                  <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{isGroupMode ? 'World Cup Group Stage' : 'Running Tournament Leader'}</span>
                </div>
                <h2 className="font-display font-bold text-3xl sm:text-5xl text-white">
                  {isGroupMode ? 'Group Stage Ready for Kickoff' : 'Race for #1 Starts on Matchday 1'}
                </h2>
                <p className="text-slate-300 text-sm sm:text-base">
                  {isGroupMode
                    ? `${snapshot.kpis.totalTeams} clubs are competing across ${groupCount} groups for ${snapshot.settings.seasonLabel}. Group leaders will appear here once clubs are drawn into groups.`
                    : `${snapshot.kpis.totalTeams} clubs are registered for ${snapshot.settings.seasonLabel}. As soon as the first result is recorded, the #1 leader portrait and stats will be spotlighted right here.`}
                </p>
                <button
                  onClick={() => onNavigate('standings')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#00F0FF] px-5 py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] transition-colors cursor-pointer"
                >
                  {isGroupMode ? 'Open Group Tables' : 'Open Points Table'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Slide 3: Top Goal Scorer Team (styled like Tournament Champion Banner) */}
        {activeIndex === 3 && (
          <div key="slide-3" className="ef-slide-in-ltr grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {topScorerRow && topScorerRow.gf > 0 ? (
              <>
                <div className="lg:col-span-7 space-y-4 pointer-events-auto">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#F5B700]">
                    <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Top Goal Scorer Team</span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="text-slate-300">{snapshot.settings.seasonLabel}</span>
                    {isGroupMode && topScorerRow.team.groupName && (
                      <>
                        <span aria-hidden="true" className="text-slate-500">·</span>
                        <span className="text-[#00F0FF]">
                          Group {topScorerRow.team.groupName}
                        </span>
                      </>
                    )}
                  </div>

                  <div>
                    <h2 className="font-display font-bold text-4xl sm:text-5xl text-white leading-tight">
                      {topScorerRow.team.clubName}
                    </h2>
                    <p className="text-base text-slate-300 mt-1">
                      Manager:{' '}
                      <span className="text-white font-medium">{topScorerRow.team.playerName}</span>
                    </p>
                  </div>

                  <p className="font-mono-tabular text-base sm:text-lg font-bold text-[#00F0FF]">
                    {topScorerRow.gf} Goals Scored ·{' '}
                    {(topScorerRow.gf / Math.max(1, topScorerRow.mp)).toFixed(1)} / Match · GD{' '}
                    {topScorerRow.gd >= 0 ? `+${topScorerRow.gd}` : topScorerRow.gd}
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-w-lg font-mono-tabular">
                    <div className="glass-panel rounded-xl border border-[#F5B700]/40 p-3">
                      <p className="text-[11px] text-slate-400">Goals For</p>
                      <p className="text-2xl font-bold text-[#F5B700]">{topScorerRow.gf}</p>
                    </div>
                    <div className="glass-panel rounded-xl border border-white/[0.08] p-3">
                      <p className="text-[11px] text-slate-400">Per Match</p>
                      <p className="text-2xl font-bold text-[#00F0FF]">
                        {(topScorerRow.gf / Math.max(1, topScorerRow.mp)).toFixed(1)}
                      </p>
                    </div>
                    <div className="glass-panel rounded-xl border border-white/[0.08] p-3">
                      <p className="text-[11px] text-slate-400">Conceded</p>
                      <p className="text-2xl font-bold text-white">{topScorerRow.ga}</p>
                    </div>
                    <div className="glass-panel rounded-xl border border-white/[0.08] p-3">
                      <p className="text-[11px] text-slate-400">W-D-L ({topScorerRow.mp})</p>
                      <p className="text-lg font-bold text-white leading-8">
                        {topScorerRow.w}-{topScorerRow.d}-{topScorerRow.l}
                      </p>
                    </div>
                  </div>

                  {secondScorerRow && (
                    <p className="text-sm text-slate-300">
                      Chasing #2:{' '}
                      <span className="text-white font-semibold">
                        {secondScorerRow.team.clubName}
                      </span>{' '}
                      ({secondScorerRow.team.playerName}) ·{' '}
                      <span className="font-mono-tabular text-[#F5B700] font-semibold">
                        {secondScorerRow.gf} Goals
                      </span>
                    </p>
                  )}

                  <button
                    onClick={() => onNavigate('standings')}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#F5B700] px-5 py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#FFC933] transition-colors cursor-pointer"
                  >
                    Compare Attacking Stats
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Mobile Top Scorer Portrait (Desktop uses full-bleed right panel like Champion Banner) */}
                <div className="lg:col-span-5 lg:hidden">
                  <div className="relative h-64 sm:h-72 w-full rounded-2xl overflow-hidden border-2 border-[#F5B700]/75 bg-[#050811]">
                    {topScorerRow.team.playerPhotoUrl ? (
                      <SmartFaceImage
                        src={topScorerRow.team.playerPhotoUrl}
                        alt={topScorerRow.team.playerName}
                        referrerPolicy="no-referrer"
                        targetY={0.42}
                        maxZoom={1.18}
                        onClick={() =>
                          openZoom(
                            topScorerRow.team.playerPhotoUrl,
                            `Top Scorer Team · ${topScorerRow.team.playerName} (${topScorerRow.team.clubName} · ${topScorerRow.gf} Goals)`,
                          )
                        }
                        className="h-full w-full object-cover cursor-pointer"
                      />
                    ) : (
                      <div className="h-full w-full bg-[#0B1120] flex flex-col items-center justify-center gap-2">
                        <Flame className="h-12 w-12 text-[#F5B700]" aria-hidden="true" />
                        <span className="font-mono-tabular text-xs font-semibold text-white">
                          {topScorerRow.gf} Goals Scored
                        </span>
                      </div>
                    )}
                    {topScorerRow.team.clubPhotoUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          openZoom(
                            topScorerRow.team.clubPhotoUrl,
                            `${topScorerRow.team.clubName} Crest`,
                          )
                        }
                        className="absolute bottom-3 right-3 h-12 w-12 rounded-xl overflow-hidden border-2 border-[#F5B700] bg-[#050811] shadow-lg cursor-pointer"
                        title={`${topScorerRow.team.clubName} logo`}
                      >
                        <img
                          src={topScorerRow.team.clubPhotoUrl}
                          alt={`${topScorerRow.team.clubName} logo`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    )}
                  </div>
                </div>

                {/* Desktop fallback when no player photo uploaded */}
                {!topScorerRow.team.playerPhotoUrl && (
                  <div className="hidden lg:flex lg:col-span-5 items-center justify-end">
                    <div className="relative h-56 w-56 rounded-2xl border-2 border-[#F5B700]/60 bg-[#0B1120] flex flex-col items-center justify-center gap-2">
                      <ClubCrest team={topScorerRow.team} size="lg" />
                      <span className="font-mono-tabular text-xs font-semibold text-[#F5B700]">
                        {topScorerRow.gf} Goals Scored
                      </span>
                      {topScorerRow.team.clubPhotoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            openZoom(
                              topScorerRow.team.clubPhotoUrl,
                              `${topScorerRow.team.clubName} Crest`,
                            )
                          }
                          className="absolute -bottom-2.5 -right-2.5 h-12 w-12 rounded-xl overflow-hidden border-2 border-[#F5B700] bg-[#050811] shadow-lg cursor-pointer"
                          title={`${topScorerRow.team.clubName} logo`}
                        >
                          <img
                            src={topScorerRow.team.clubPhotoUrl}
                            alt={`${topScorerRow.team.clubName} logo`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="lg:col-span-12 space-y-4 max-w-2xl">
                <div className="flex items-center gap-2 text-xs font-medium text-[#F5B700]">
                  <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Top Goal Scorer Team</span>
                </div>
                <h2 className="font-display font-bold text-3xl sm:text-5xl text-white">
                  Golden Attack Leaderboard Ready
                </h2>
                <p className="text-slate-300 text-sm sm:text-base">
                  No goals scored yet this season. Once matches begin, the highest-scoring club and
                  its goals-per-match pace will take this spotlight.
                </p>
                <button
                  onClick={() => onNavigate('matches')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#F5B700] px-5 py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#FFC933] transition-colors cursor-pointer"
                >
                  View Upcoming Fixtures
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Slide 4: Current Champion (when crowned) or Previous Tournament Champion */}
        {activeIndex === 4 && (
          <div key="slide-4" className="ef-slide-in-ltr grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {champSlide ? (
              <>
                <div className="lg:col-span-7 space-y-4 pointer-events-auto">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#F5B700]">
                    <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{champSlide.badge}</span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="text-slate-300">{champSlide.seasonLabel}</span>
                  </div>

                  <div>
                    <h2 className="font-display font-bold text-4xl sm:text-5xl text-white leading-tight">
                      {champSlide.clubName}
                    </h2>
                    <p className="text-base text-slate-300 mt-1">
                      Manager:{' '}
                      <span className="text-white font-medium">{champSlide.playerName}</span>
                    </p>
                  </div>

                  <p className="font-mono-tabular text-base sm:text-lg font-bold text-[#00F0FF]">
                    {champSlide.scoreline}
                  </p>

                  {champSlide.runnerUpClub && (
                    <p className="text-sm text-slate-300">
                      Runner-Up:{' '}
                      <span className="text-white font-semibold">{champSlide.runnerUpClub}</span>
                      {champSlide.runnerUpPlayer ? ` (${champSlide.runnerUpPlayer})` : ''}
                    </p>
                  )}

                  {champSlide.notes && (
                    <p className="text-xs sm:text-sm text-slate-400 max-w-xl leading-relaxed">
                      {champSlide.notes}
                    </p>
                  )}

                  <button
                    onClick={() => onNavigate('champions')}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#F5B700] px-5 py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#FFC933] transition-colors cursor-pointer"
                  >
                    View Hall of Fame
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Mobile Champion Portrait (Desktop uses full-bleed right panel) */}
                <div className="lg:col-span-5 lg:hidden">
                  <div className="relative h-64 sm:h-72 w-full rounded-2xl overflow-hidden border-2 border-[#F5B700]/75 bg-[#050811]">
                    {champSlide.champPlayerPhoto ? (
                      <SmartFaceImage
                        src={champSlide.champPlayerPhoto}
                        alt={champSlide.playerName}
                        referrerPolicy="no-referrer"
                        targetY={0.42}
                        maxZoom={1.18}
                        onClick={() =>
                          openZoom(
                            champSlide.champPlayerPhoto,
                            `Champion · ${champSlide.playerName} (${champSlide.clubName})`,
                          )
                        }
                        className="h-full w-full object-cover cursor-pointer"
                      />
                    ) : (
                      <div className="h-full w-full bg-[#0B1120] flex flex-col items-center justify-center gap-2">
                        <Crown className="h-12 w-12 text-[#F5B700]" aria-hidden="true" />
                        <span className="text-xs font-semibold text-white">Champion</span>
                      </div>
                    )}
                    {champSlide.champClubPhoto && (
                      <button
                        type="button"
                        onClick={() =>
                          openZoom(champSlide.champClubPhoto, `${champSlide.clubName} Crest`)
                        }
                        className="absolute bottom-3 right-3 h-12 w-12 rounded-xl overflow-hidden border-2 border-[#F5B700] bg-[#050811] shadow-lg cursor-pointer"
                        title={`${champSlide.clubName} logo`}
                      >
                        <img
                          src={champSlide.champClubPhoto}
                          alt={`${champSlide.clubName} logo`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    )}
                  </div>
                </div>

                {/* Desktop fallback when no player photo uploaded */}
                {!champSlide.champPlayerPhoto && (
                  <div className="hidden lg:flex lg:col-span-5 items-center justify-end">
                    <div className="relative h-56 w-56 rounded-2xl border-2 border-[#F5B700]/60 bg-[#0B1120] flex flex-col items-center justify-center gap-2">
                      <Crown className="h-14 w-14 text-[#F5B700]" aria-hidden="true" />
                      <span className="text-sm font-semibold text-white">Champion</span>
                      {champSlide.champClubPhoto && (
                        <button
                          type="button"
                          onClick={() =>
                            openZoom(champSlide.champClubPhoto, `${champSlide.clubName} Crest`)
                          }
                          className="absolute -bottom-2.5 -right-2.5 h-12 w-12 rounded-xl overflow-hidden border-2 border-[#F5B700] bg-[#050811] shadow-lg cursor-pointer"
                          title={`${champSlide.clubName} logo`}
                        >
                          <img
                            src={champSlide.champClubPhoto}
                            alt={`${champSlide.clubName} logo`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="lg:col-span-12 space-y-4 max-w-2xl">
                <div className="flex items-center gap-2 text-xs font-medium text-[#F5B700]">
                  <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Previous Tournament Champion</span>
                </div>
                <h2 className="font-display font-bold text-3xl sm:text-5xl text-white">
                  Hall of Fame Awaits Its First Champion
                </h2>
                <button
                  onClick={() => onNavigate('champions')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#F5B700] px-5 py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#FFC933] transition-colors cursor-pointer"
                >
                  Open Hall of Fame
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Slide Navigation Bar */}
      <div className="relative z-20 px-4 sm:px-10 pb-4 flex items-center justify-between gap-4 border-t border-white/[0.06] pt-3 bg-[#050811]/55">
        <div
          role="tablist"
          aria-label="Select highlight slide"
          className="flex items-center gap-2 sm:gap-3 overflow-x-auto"
        >
          {slideLabels.map((label, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={label}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveIndex(idx)}
                className={`group flex flex-col items-start gap-1.5 py-1 px-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="text-[11px] sm:text-xs font-medium">
                  <span className="sm:hidden">{idx + 1}</span>
                  <span className="hidden sm:inline">{label}</span>
                </span>
                <span className="block h-[2px] w-8 sm:w-16 rounded-full bg-white/15 overflow-hidden">
                  {active && !paused ? (
                    <span
                      key={`${activeIndex}-${paused}`}
                      className="ef-slide-progress block h-full w-full bg-[#00F0FF]"
                    />
                  ) : (
                    <span
                      className={`block h-full w-full ${active ? 'bg-[#00F0FF]' : 'bg-transparent'}`}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous slide"
            className="h-9 w-9 rounded-lg border border-white/15 bg-white/[0.04] text-slate-200 hover:border-[#00F0FF]/50 hover:text-[#00F0FF] flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next slide"
            className="h-9 w-9 rounded-lg border border-white/15 bg-white/[0.04] text-slate-200 hover:border-[#00F0FF]/50 hover:text-[#00F0FF] flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
