import { useEffect, useMemo, useState } from 'react';
import { Lock, Search, Trophy } from 'lucide-react';
import { MatchCard } from './MatchCard';
import { formatDhakaDateLabel } from '../lib/dhakaTime';
import { getLeagueProgress } from '../lib/registration';
import type { MatchStatus, Team, TournamentSnapshot } from '../types/tournament';

interface MatchesViewProps {
  snapshot: TournamentSnapshot;
  teamsById: Map<string, Team>;
  initialMode?: 'schedule' | 'knockout';
}

export function MatchesView({
  snapshot,
  teamsById,
  initialMode = 'schedule',
}: MatchesViewProps) {
  const isLeagueOnly = snapshot.settings.championMode === 'LEAGUE_ONLY';
  const [viewMode, setViewMode] = useState<'schedule' | 'knockout'>(
    isLeagueOnly ? 'schedule' : initialMode,
  );
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MatchStatus>('ALL');
  const [teamFilter, setTeamFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('ALL');

  useEffect(() => {
    if (isLeagueOnly) {
      setViewMode('schedule');
    } else if (initialMode) {
      setViewMode(initialMode);
    }
  }, [initialMode, isLeagueOnly]);

  const progress = getLeagueProgress(snapshot);

  const uniqueDates = useMemo(() => {
    const set = new Set<string>();
    for (const m of snapshot.matches) {
      if (m.stage === 'LEAGUE') set.add(m.matchDate);
    }
    return Array.from(set).sort();
  }, [snapshot.matches]);

  const sfMatches = snapshot.matches.filter((m) => m.stage === 'SEMI_FINAL');
  const finalMatch = snapshot.matches.find((m) => m.stage === 'FINAL');

  const filteredMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.matches.filter((m) => {
      if (m.stage !== 'LEAGUE') return false;
      if (statusFilter !== 'ALL' && m.matchStatus !== statusFilter) return false;
      if (teamFilter !== 'ALL' && m.homeTeamId !== teamFilter && m.awayTeamId !== teamFilter) {
        return false;
      }
      if (dateFilter !== 'ALL' && m.matchDate !== dateFilter) return false;
      if (q) {
        const home = teamsById.get(m.homeTeamId);
        const away = teamsById.get(m.awayTeamId);
        const hay = `${m.matchId} ${m.matchDate} ${home?.clubName ?? ''} ${home?.playerName ?? ''} ${away?.clubName ?? ''} ${away?.playerName ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [snapshot.matches, statusFilter, teamFilter, dateFilter, search, teamsById]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, typeof filteredMatches>();
    for (const m of filteredMatches) {
      const list = map.get(m.matchDate) ?? [];
      list.push(m);
      map.set(m.matchDate, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredMatches]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
            {viewMode === 'knockout' ? 'Knockout Stage' : 'Matches & Fixtures'}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Normalized Asia/Dhaka schedule (YYYY-MM-DD) · {snapshot.matches.length} total fixtures
          </p>
        </div>

        {!isLeagueOnly && (
          <div className="inline-flex items-center p-1 rounded-lg bg-[#0B1120] border border-white/10">
            <button
              onClick={() => setViewMode('schedule')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'schedule'
                  ? 'bg-[#00F0FF] text-[#050811]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              League Schedule
            </button>
            <button
              onClick={() => setViewMode('knockout')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'knockout'
                  ? 'bg-[#F5B700] text-[#050811]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Knockout Bracket
            </button>
          </div>
        )}
      </header>

      {viewMode === 'knockout' && !isLeagueOnly ? (
        <section className="space-y-6">
          <div className="glass-panel rounded-xl border border-white/[0.08] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 font-mono-tabular">
              {!progress.allCompleted && (
                <Lock className="h-4 w-4 text-[#F5B700]" aria-hidden="true" />
              )}
              <span className={progress.allCompleted ? 'text-emerald-400 font-semibold' : 'text-[#F5B700] font-semibold'}>
                {progress.allCompleted ? 'UNLOCKED' : 'LOCKED'}
              </span>
              <span className="text-slate-400">
                · {progress.completed} / {progress.total} League Matches Completed
              </span>
            </div>
            <div className="w-full sm:w-48 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className={`h-full rounded-full ${progress.allCompleted ? 'bg-[#F5B700]' : 'bg-[#00F0FF]'}`}
                style={{
                  width: `${progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0}%`,
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
            <div className="space-y-4">
              <h2 className="font-display text-xl font-bold text-[#00F0FF]">
                Semi-Finals (Top 4 Seeded)
              </h2>
              {sfMatches.length === 0 ? (
                <div className="glass-panel rounded-xl border border-white/[0.08] p-8 text-center text-sm text-slate-400">
                  Semi-Finals (SF-1 &amp; SF-2) are locked until all league matches finish and the
                  Tournament Admin generates the bracket.
                </div>
              ) : (
                sfMatches.map((m) => <MatchCard key={m.matchId} match={m} teamsById={teamsById} />)
              )}
            </div>

            <div className="space-y-4">
              <h2 className="font-display text-xl font-bold text-[#F5B700] flex items-center gap-2">
                <Trophy className="h-5 w-5" aria-hidden="true" />
                Grand Final
              </h2>
              {finalMatch ? (
                <MatchCard match={finalMatch} teamsById={teamsById} />
              ) : (
                <div className="glass-panel rounded-xl border border-[#F5B700]/25 p-8 text-center text-sm text-slate-400">
                  The Grand Final unlocks automatically once both SF-1 and SF-2 have completed
                  non-tied scores.
                </div>
              )}
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* Filters */}
          <div className="glass-panel rounded-xl border border-white/[0.08] p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-4 relative">
              <Search
                className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search club, player, or match ID..."
                aria-label="Search matches"
                className="w-full rounded-lg bg-[#050811] border border-white/10 pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]/60"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                aria-label="Filter by club"
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-[#00F0FF]/60"
              >
                <option value="ALL">All Clubs</option>
                {snapshot.teams.map((t) => (
                  <option key={t.teamId} value={t.teamId}>
                    {t.clubName}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filter by date"
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-sm text-slate-100 font-mono-tabular focus:outline-none focus:border-[#00F0FF]/60"
              >
                <option value="ALL">All Dates</option>
                {uniqueDates.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3 flex items-center gap-1 p-1 rounded-lg bg-[#050811] border border-white/10 overflow-x-auto">
              {(['ALL', 'Live', 'Upcoming', 'Completed'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`flex-1 px-2 py-1.5 text-[11px] font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === st
                      ? 'bg-[#00F0FF]/20 text-[#00F0FF]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {st === 'ALL' ? 'All' : st}
                </button>
              ))}
            </div>
          </div>

          {/* Fixture Matrix grouped by Date */}
          {groupedByDate.length === 0 ? (
            <div className="glass-panel rounded-xl border border-white/[0.08] p-12 text-center space-y-3">
              <p className="text-slate-300 font-medium">No fixtures match your current filters.</p>
              <button
                onClick={() => {
                  setSearch('');
                  setStatusFilter('ALL');
                  setTeamFilter('ALL');
                  setDateFilter('ALL');
                }}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-white/10 text-white hover:bg-white/15 cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="space-y-8">
              {groupedByDate.map(([ymd, items]) => {
                const isToday = ymd === snapshot.dhakaToday;
                return (
                  <section key={ymd} className="space-y-3">
                    <div className="flex items-center gap-2.5 border-b border-white/[0.07] pb-2">
                      <h2 className="font-mono-tabular text-sm font-semibold text-white">{ymd}</h2>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="text-xs text-slate-400">{formatDhakaDateLabel(ymd)}</span>
                      {isToday && (
                        <>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="text-xs font-semibold text-[#00F0FF]">Today</span>
                        </>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {items.map((match) => (
                        <MatchCard key={match.matchId} match={match} teamsById={teamsById} />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
