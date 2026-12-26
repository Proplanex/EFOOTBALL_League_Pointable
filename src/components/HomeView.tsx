import { useEffect, useState } from 'react';
import { ArrowRight, Gift, Trophy } from 'lucide-react';
import { MatchCard } from './MatchCard';
import { ClubCrest } from './ClubCrest';
import { formatDhakaDateLabel } from '../lib/dhakaTime';
import type { Team, TournamentSnapshot } from '../types/tournament';

interface HomeViewProps {
  snapshot: TournamentSnapshot;
  teamsById: Map<string, Team>;
  onNavigate: (tab: 'standings' | 'matches' | 'rules' | 'champions' | 'my-team') => void;
}

const HERO_STADIUM_IMG = '/src/assets/images/hero_cyber_stadium_1798265463364.jpg';

function useCountdown(targetIso: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const targetMs = new Date(targetIso).getTime();
  const diff = targetMs - now;
  if (Number.isNaN(targetMs) || diff <= 0) {
    return { opened: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSec = Math.floor(diff / 1000);
  return {
    opened: false,
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
  };
}

export function HomeView({ snapshot, teamsById, onNavigate }: HomeViewProps) {
  const countdown = useCountdown(snapshot.settings.registrationOpensAt);

  const todayMatches = snapshot.matches.filter((m) => m.matchDate === snapshot.dhakaToday);
  const liveMatches = snapshot.matches.filter((m) => m.matchStatus === 'Live');
  const promotedToday = [
    ...liveMatches,
    ...todayMatches.filter((m) => m.matchStatus !== 'Live'),
  ];
  const tomorrowMatches = snapshot.matches.filter((m) => m.matchDate === snapshot.dhakaTomorrow);
  const yesterdayResults = snapshot.matches.filter(
    (m) => m.matchDate === snapshot.dhakaYesterday && m.matchStatus === 'Completed',
  );

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div className="space-y-10">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0B1120]">
        <img
          src={HERO_STADIUM_IMG}
          alt="Efootball Super League cyber stadium arena"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-45"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#050811] via-[#050811]/88 to-[#050811]/45"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#050811] via-transparent to-transparent"
          aria-hidden="true"
        />

        <div className="relative z-10 p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
          <div className="lg:col-span-8 space-y-5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[#00F0FF] tracking-wide">
              <span>E-Football National League</span>
              <span aria-hidden="true" className="text-slate-500">
                ·
              </span>
              <span className="text-slate-300">No Entry Fee</span>
              <span aria-hidden="true" className="text-slate-500">
                ·
              </span>
              <span className="text-[#F5B700]">Double Round-Robin Format</span>
            </div>

            <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-6xl leading-[1.03] tracking-tight text-white max-w-2xl">
              {snapshot.settings.tournamentName}
            </h1>

            <p className="text-slate-300 text-sm sm:text-base max-w-xl leading-relaxed">
              Every club meets every opponent twice across home and away Master League fixtures.
              <span className="block mt-1.5 text-[#F5B700]/95 font-medium">
                {snapshot.settings.giftNote}
              </span>
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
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

          {/* Right Countdown / Champion Gift Block */}
          <div className="lg:col-span-4">
            <div className="glass-panel rounded-xl border border-[#F5B700]/30 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                <span className="font-medium text-[#F5B700]">
                  {countdown.opened ? 'Season 2 Live Window' : 'Registration Countdown'}
                </span>
                <span className="font-mono-tabular text-slate-400">Asia/Dhaka</span>
              </div>

              {countdown.opened ? (
                <div className="space-y-1">
                  <p className="font-display text-2xl font-bold text-white">
                    League Stage Active
                  </p>
                  <p className="text-xs text-slate-400 font-mono-tabular">
                    Opened 2026-12-07 07:00:00 BST
                  </p>
                </div>
              ) : (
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
              )}

              <div className="pt-3 border-t border-white/[0.08] flex items-start gap-2.5 text-xs text-slate-300">
                <Gift className="h-4 w-4 text-[#F5B700] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Champion Gift from <strong className="text-white">{snapshot.settings.adminName}</strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width KPI Strip */}
      <section aria-label="Tournament key metrics" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="glass-panel rounded-xl border border-white/[0.08] p-4">
          <p className="text-xs text-slate-400">Teams</p>
          <p className="mt-1.5 font-mono-tabular text-2xl sm:text-3xl font-bold text-white">
            {snapshot.kpis.totalTeams}
          </p>
        </div>
        <div className="glass-panel rounded-xl border border-white/[0.08] p-4">
          <p className="text-xs text-slate-400">Total Matches</p>
          <p className="mt-1.5 font-mono-tabular text-2xl sm:text-3xl font-bold text-white">
            {snapshot.kpis.totalMatches}
          </p>
        </div>
        <div className="glass-panel rounded-xl border border-white/[0.08] p-4">
          <p className="text-xs text-slate-400">Matches Played</p>
          <p className="mt-1.5 font-mono-tabular text-2xl sm:text-3xl font-bold text-[#00F0FF]">
            {snapshot.kpis.matchesPlayed}
          </p>
        </div>
        <div className="glass-panel rounded-xl border border-white/[0.08] p-4">
          <p className="text-xs text-slate-400">Total Goals</p>
          <p className="mt-1.5 font-mono-tabular text-2xl sm:text-3xl font-bold text-white">
            {snapshot.kpis.totalGoals}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 glass-panel rounded-xl border border-[#F5B700]/30 p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-[#F5B700] flex items-center gap-1">
              <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Current Leader
            </p>
            <p className="mt-1 font-semibold text-sm text-white truncate">
              {snapshot.kpis.leader?.team.clubName ?? 'TBD'}
            </p>
            <p className="text-xs text-slate-400 font-mono-tabular">
              {snapshot.kpis.leader ? `${snapshot.kpis.leader.pts} PTS · GD ${snapshot.kpis.leader.gd >= 0 ? '+' : ''}${snapshot.kpis.leader.gd}` : 'No matches yet'}
            </p>
          </div>
          {snapshot.kpis.leader && (
            <ClubCrest team={snapshot.kpis.leader.team} size="sm" />
          )}
        </div>
      </section>

      {/* Live & Today's Matches */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Live &amp; Today&apos;s Matches
            </h2>
            <p className="text-xs text-slate-400 font-mono-tabular mt-0.5">
              {formatDhakaDateLabel(snapshot.dhakaToday)} · {snapshot.kpis.liveCount} live now
            </p>
          </div>
          <button
            onClick={() => onNavigate('matches')}
            className="text-xs font-medium text-[#00F0FF] hover:underline whitespace-nowrap cursor-pointer"
          >
            All fixtures →
          </button>
        </div>

        {promotedToday.length === 0 ? (
          <div className="glass-panel rounded-xl border border-white/[0.08] p-8 text-center text-sm text-slate-400">
            No matches scheduled for today ({snapshot.dhakaToday}). Check Tomorrow&apos;s Fixtures below.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {promotedToday.map((match) => (
              <MatchCard key={match.matchId} match={match} teamsById={teamsById} />
            ))}
          </div>
        )}
      </section>

      {/* Tomorrow & Yesterday 2-Column Rhythm */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Tomorrow&apos;s Fixtures</h2>
            <p className="text-xs text-slate-400 font-mono-tabular mt-0.5">
              {formatDhakaDateLabel(snapshot.dhakaTomorrow)}
            </p>
          </div>
          {tomorrowMatches.length === 0 ? (
            <div className="glass-panel rounded-xl border border-white/[0.08] p-6 text-sm text-slate-400">
              No fixtures scheduled for tomorrow ({snapshot.dhakaTomorrow}).
            </div>
          ) : (
            <div className="space-y-3">
              {tomorrowMatches.map((match) => (
                <MatchCard key={match.matchId} match={match} teamsById={teamsById} compact />
              ))}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Yesterday&apos;s Results</h2>
            <p className="text-xs text-slate-400 font-mono-tabular mt-0.5">
              {formatDhakaDateLabel(snapshot.dhakaYesterday)}
            </p>
          </div>
          {yesterdayResults.length === 0 ? (
            <div className="glass-panel rounded-xl border border-white/[0.08] p-6 text-sm text-slate-400">
              No completed results recorded for yesterday ({snapshot.dhakaYesterday}).
            </div>
          ) : (
            <div className="space-y-3">
              {yesterdayResults.map((match) => (
                <MatchCard key={match.matchId} match={match} teamsById={teamsById} compact />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
