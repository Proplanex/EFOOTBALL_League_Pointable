import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Crown,
  Flame,
  Gift,
  History,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { ClubCrest } from './ClubCrest';
import { usePhotoZoom } from './PhotoZoom';
import { getLeagueProgress, getRegistrationStatus } from '../lib/registration';
import type { Team, TournamentSnapshot } from '../types/tournament';

interface HeroSlideshowProps {
  snapshot: TournamentSnapshot;
  teamsById: Map<string, Team>;
  onNavigate: (tab: 'standings' | 'matches' | 'rules' | 'champions' | 'my-team' | 'register') => void;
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

const SLIDE_LABELS = [
  'Announcement',
  'Season History',
  'League Leader',
  'Top Scorer Team',
  'Previous Champion',
] as const;

export function HeroSlideshow({ snapshot, teamsById, onNavigate }: HeroSlideshowProps) {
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
  const pad = (n: number) => String(n).padStart(2, '0');

  const leader = snapshot.standings[0] ?? null;
  const hasPlayedAny = snapshot.standings.some((s) => s.mp > 0);

  const topScorerRow = useMemo(() => {
    if (snapshot.standings.length === 0) return null;
    return [...snapshot.standings].sort((a, b) => {
      if (b.gf !== a.gf) return b.gf - a.gf;
      if (b.gd !== a.gd) return b.gd - a.gd;
      return a.mp - b.mp;
    })[0];
  }, [snapshot.standings]);

  const recentCompleted = useMemo(() => {
    return snapshot.matches
      .filter((m) => m.matchStatus === 'Completed' && m.homeScore !== null && m.awayScore !== null)
      .sort((a, b) => b.matchDate.localeCompare(a.matchDate) || b.matchTime.localeCompare(a.matchTime))
      .slice(0, 3);
  }, [snapshot.matches]);

  const prevChampion = snapshot.hallOfFame[0] ?? null;
  const prevChampTeam = prevChampion
    ? findMatchingTeam(snapshot.teams, prevChampion.clubName, prevChampion.playerName)
    : undefined;
  const prevRunnerTeam = prevChampion
    ? findMatchingTeam(snapshot.teams, prevChampion.runnerUpClub, prevChampion.runnerUpPlayer)
    : undefined;

  const champPlayerPhoto = prevChampion?.photoUrl || prevChampTeam?.playerPhotoUrl || '';
  const champClubPhoto = prevChampion?.clubPhotoUrl || prevChampTeam?.clubPhotoUrl || '';
  const runnerPlayerPhoto = prevChampion?.runnerUpPhotoUrl || prevRunnerTeam?.playerPhotoUrl || '';
  const runnerClubPhoto = prevChampion?.runnerUpClubPhotoUrl || prevRunnerTeam?.clubPhotoUrl || '';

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

      {/* Main Slide Viewport */}
      <div className="relative z-10 min-h-[360px] sm:min-h-[390px] p-6 sm:p-10 lg:p-12 pb-16 sm:pb-16 flex flex-col justify-center">
        {/* Slide 0: New Tournament Announcement */}
        {activeIndex === 0 && (
          <div
            key="slide-0"
            className="ef-slide-in-ltr grid grid-cols-1 lg:grid-cols-12 gap-8 items-end"
          >
            <div className="lg:col-span-8 space-y-5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[#00F0FF] tracking-wide">
                <span>E-Football National League</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="text-slate-300">{snapshot.settings.seasonLabel}</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="text-[#F5B700]">
                  {isLeagueOnly ? 'League Mode' : 'Double Round-Robin + Knockout'}
                </span>
              </div>

              <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-6xl leading-[1.03] tracking-tight text-white max-w-2xl">
                {snapshot.settings.tournamentName}
              </h1>

              <p className="text-slate-300 text-sm sm:text-base max-w-xl leading-relaxed">
                Every club meets every opponent across Master League fixtures with live standings
                and instant score updates.
                <span className="block mt-1.5 text-[#F5B700]/95 font-medium">
                  {snapshot.settings.giftNote}
                </span>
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
                  Points Table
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

        {/* Slide 2: Running Tournament Leader Photo & Details */}
        {activeIndex === 2 && (
          <div key="slide-2" className="ef-slide-in-ltr grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {leader && hasPlayedAny ? (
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
                        <img
                          src={leader.team.playerPhotoUrl}
                          alt={leader.team.playerName}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-top hover:scale-105 transition-transform"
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
                  <span>Running Tournament Leader</span>
                </div>
                <h2 className="font-display font-bold text-3xl sm:text-5xl text-white">
                  Race for #1 Starts on Matchday 1
                </h2>
                <p className="text-slate-300 text-sm sm:text-base">
                  {snapshot.kpis.totalTeams} clubs are registered for {snapshot.settings.seasonLabel}.
                  As soon as the first result is recorded, the #1 leader portrait and stats will be
                  spotlighted right here.
                </p>
                <button
                  onClick={() => onNavigate('standings')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#00F0FF] px-5 py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] transition-colors cursor-pointer"
                >
                  Open Points Table
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Slide 3: Top Goal Scorer Team */}
        {activeIndex === 3 && (
          <div key="slide-3" className="ef-slide-in-ltr grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {topScorerRow && topScorerRow.gf > 0 ? (
              <>
                <div className="lg:col-span-7 space-y-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#F5B700]">
                    <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Top Goal Scorer Team</span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="text-slate-300">{snapshot.settings.seasonLabel}</span>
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

                  <div className="grid grid-cols-3 gap-3 max-w-md font-mono-tabular">
                    <div className="glass-panel rounded-xl border border-[#F5B700]/40 p-3.5">
                      <p className="text-[11px] text-slate-400">Goals For</p>
                      <p className="text-3xl font-bold text-[#F5B700]">{topScorerRow.gf}</p>
                    </div>
                    <div className="glass-panel rounded-xl border border-white/[0.08] p-3.5">
                      <p className="text-[11px] text-slate-400">Per Match</p>
                      <p className="text-3xl font-bold text-[#00F0FF]">
                        {(topScorerRow.gf / Math.max(1, topScorerRow.mp)).toFixed(1)}
                      </p>
                    </div>
                    <div className="glass-panel rounded-xl border border-white/[0.08] p-3.5">
                      <p className="text-[11px] text-slate-400">Conceded</p>
                      <p className="text-3xl font-bold text-white">{topScorerRow.ga}</p>
                    </div>
                  </div>

                  <button
                    onClick={() => onNavigate('standings')}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#F5B700] px-5 py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#FFC933] transition-colors cursor-pointer"
                  >
                    Compare Attacking Stats
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="lg:col-span-5 flex items-center justify-start lg:justify-end">
                  <div className="relative">
                    {topScorerRow.team.playerPhotoUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          openZoom(
                            topScorerRow.team.playerPhotoUrl,
                            `Top Scorer Team · ${topScorerRow.team.clubName} (${topScorerRow.gf} Goals)`,
                          )
                        }
                        className="block h-44 w-44 sm:h-52 sm:w-52 rounded-2xl overflow-hidden border-2 border-[#F5B700]/70 bg-[#050811] shadow-[0_0_45px_-12px_rgba(245,183,0,0.45)] cursor-pointer"
                      >
                        <img
                          src={topScorerRow.team.playerPhotoUrl}
                          alt={topScorerRow.team.playerName}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-top hover:scale-105 transition-transform"
                        />
                      </button>
                    ) : (
                      <div className="h-44 w-44 sm:h-52 sm:w-52 rounded-2xl border-2 border-[#F5B700]/50 bg-[#0B1120] flex flex-col items-center justify-center gap-3">
                        <ClubCrest team={topScorerRow.team} size="lg" />
                        <span className="font-mono-tabular text-xs text-[#F5B700]">
                          {topScorerRow.gf} Goals Scored
                        </span>
                      </div>
                    )}
                    {topScorerRow.team.clubPhotoUrl && topScorerRow.team.playerPhotoUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          openZoom(
                            topScorerRow.team.clubPhotoUrl,
                            `${topScorerRow.team.clubName} Crest`,
                          )
                        }
                        className="absolute -bottom-3 -left-3 h-14 w-14 rounded-xl overflow-hidden border-2 border-[#00F0FF]/80 bg-[#050811] shadow-lg cursor-pointer"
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

        {/* Slide 4: Previous Tournament Champion Details */}
        {activeIndex === 4 && (
          <div key="slide-4" className="ef-slide-in-ltr grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {prevChampion ? (
              <>
                <div className="lg:col-span-7 space-y-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#F5B700]">
                    <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Previous Tournament Champion</span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="text-slate-300">{prevChampion.seasonLabel}</span>
                  </div>

                  <div>
                    <h2 className="font-display font-bold text-4xl sm:text-5xl text-white leading-tight">
                      {prevChampion.clubName}
                    </h2>
                    <p className="text-base text-slate-300 mt-1">
                      Manager:{' '}
                      <span className="text-white font-medium">{prevChampion.playerName}</span>
                    </p>
                  </div>

                  <p className="font-mono-tabular text-base sm:text-lg font-bold text-[#00F0FF]">
                    {prevChampion.scoreline || 'Official Champion'}
                  </p>

                  {prevChampion.runnerUpClub && (
                    <p className="text-sm text-slate-300">
                      Runner-Up:{' '}
                      <span className="text-white font-semibold">{prevChampion.runnerUpClub}</span>
                      {prevChampion.runnerUpPlayer ? ` (${prevChampion.runnerUpPlayer})` : ''}
                    </p>
                  )}

                  {prevChampion.notes && (
                    <p className="text-xs sm:text-sm text-slate-400 max-w-xl leading-relaxed">
                      {prevChampion.notes}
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

                <div className="lg:col-span-5 flex flex-wrap items-center gap-5 lg:justify-end">
                  {/* Champion Portrait + Crest */}
                  <div className="relative text-center">
                    {champPlayerPhoto ? (
                      <button
                        type="button"
                        onClick={() =>
                          openZoom(
                            champPlayerPhoto,
                            `Champion · ${prevChampion.playerName} (${prevChampion.clubName})`,
                          )
                        }
                        className="block h-36 w-36 sm:h-44 sm:w-44 rounded-2xl overflow-hidden border-2 border-[#F5B700]/80 bg-[#050811] shadow-[0_0_40px_-12px_rgba(245,183,0,0.45)] cursor-pointer"
                      >
                        <img
                          src={champPlayerPhoto}
                          alt={prevChampion.playerName}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-top hover:scale-105 transition-transform"
                        />
                      </button>
                    ) : (
                      <div className="h-36 w-36 sm:h-44 sm:w-44 rounded-2xl border-2 border-[#F5B700]/60 bg-[#0B1120] flex flex-col items-center justify-center gap-2">
                        <Crown className="h-10 w-10 text-[#F5B700]" aria-hidden="true" />
                        <span className="text-xs font-semibold text-white">Champion</span>
                      </div>
                    )}
                    {champClubPhoto && (
                      <button
                        type="button"
                        onClick={() =>
                          openZoom(champClubPhoto, `${prevChampion.clubName} Crest`)
                        }
                        className="absolute -bottom-2 -right-2 h-11 w-11 rounded-lg overflow-hidden border-2 border-[#F5B700] bg-[#050811] shadow cursor-pointer"
                        title={`${prevChampion.clubName} logo`}
                      >
                        <img
                          src={champClubPhoto}
                          alt={`${prevChampion.clubName} logo`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    )}
                  </div>

                  {/* Runner-Up Portrait + Crest */}
                  {prevChampion.runnerUpClub && (
                    <div className="relative text-center">
                      {runnerPlayerPhoto ? (
                        <button
                          type="button"
                          onClick={() =>
                            openZoom(
                              runnerPlayerPhoto,
                              `Runner-Up · ${prevChampion.runnerUpPlayer} (${prevChampion.runnerUpClub})`,
                            )
                          }
                          className="block h-24 w-24 sm:h-28 sm:w-28 rounded-xl overflow-hidden border border-[#00F0FF]/55 bg-[#050811] cursor-pointer"
                        >
                          <img
                            src={runnerPlayerPhoto}
                            alt={prevChampion.runnerUpPlayer || prevChampion.runnerUpClub}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover object-top hover:scale-105 transition-transform"
                          />
                        </button>
                      ) : (
                        <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-xl border border-white/15 bg-[#0B1120] flex flex-col items-center justify-center gap-1">
                          <span className="font-display text-xl font-bold text-slate-300">2nd</span>
                          <span className="text-[11px] text-slate-400">Runner-Up</span>
                        </div>
                      )}
                      {runnerClubPhoto && (
                        <button
                          type="button"
                          onClick={() =>
                            openZoom(runnerClubPhoto, `${prevChampion.runnerUpClub} Crest`)
                          }
                          className="absolute -bottom-2 -right-2 h-8 w-8 rounded-md overflow-hidden border border-[#00F0FF]/80 bg-[#050811] shadow cursor-pointer"
                          title={`${prevChampion.runnerUpClub} logo`}
                        >
                          <img
                            src={runnerClubPhoto}
                            alt={`${prevChampion.runnerUpClub} logo`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      )}
                    </div>
                  )}
                </div>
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
          {SLIDE_LABELS.map((label, idx) => {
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
