import { useEffect, useMemo, useState } from 'react';
import { Lock, Search, Trophy } from 'lucide-react';
import { MatchCard } from './MatchCard';
import { formatDhakaDateLabel } from '../lib/dhakaTime';
import { getLeagueProgress } from '../lib/registration';
import { getGroupLetters } from '../lib/tournamentMath';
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
  const mode = snapshot.settings.championMode;
  const isLeagueOnly = mode === 'LEAGUE_ONLY';
  const isGroupMode = mode === 'GROUP_KNOCKOUT';
  const groupLetters = getGroupLetters(snapshot.settings.groupCount ?? 2);

  const [viewMode, setViewMode] = useState<'schedule' | 'knockout'>(
    isLeagueOnly ? 'schedule' : initialMode,
  );
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MatchStatus>('ALL');
  const [teamFilter, setTeamFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('ALL');
  const [groupFilter, setGroupFilter] = useState<string>('ALL');

  useEffect(() => {
    if (isLeagueOnly) {
      setViewMode('schedule');
    } else if (initialMode) {
      setViewMode(initialMode);
    }
  }, [initialMode, isLeagueOnly]);

  const progress = getLeagueProgress(snapshot);
  const scheduleStage = isGroupMode ? 'GROUP' : 'LEAGUE';

  const uniqueDates = useMemo(() => {
    const set = new Set<string>();
    for (const m of snapshot.matches) {
      if (m.stage === scheduleStage) set.add(m.matchDate);
    }
    return Array.from(set).sort();
  }, [snapshot.matches, scheduleStage]);

  const r16Matches = snapshot.matches.filter((m) => m.stage === 'ROUND_OF_16');
  const qfMatches = snapshot.matches.filter((m) => m.stage === 'QUARTER_FINAL');
  const sfMatches = snapshot.matches.filter((m) => m.stage === 'SEMI_FINAL');
  const finalMatch = snapshot.matches.find((m) => m.stage === 'FINAL');

  const filteredMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.matches.filter((m) => {
      if (m.stage !== scheduleStage) return false;
      if (isGroupMode && groupFilter !== 'ALL' && (m.groupName ?? '').toUpperCase() !== groupFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && m.matchStatus !== statusFilter) return false;
      if (teamFilter !== 'ALL' && m.homeTeamId !== teamFilter && m.awayTeamId !== teamFilter) {
        return false;
      }
      if (dateFilter !== 'ALL' && m.matchDate !== dateFilter) return false;
      if (q) {
        const home = teamsById.get(m.homeTeamId);
        const away = teamsById.get(m.awayTeamId);
        const hay = `${m.matchId} ${m.groupName ?? ''} ${m.matchDate} ${home?.clubName ?? ''} ${home?.playerName ?? ''} ${away?.clubName ?? ''} ${away?.playerName ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [snapshot.matches, scheduleStage, isGroupMode, groupFilter, statusFilter, teamFilter, dateFilter, search, teamsById]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, typeof filteredMatches>();
    for (const m of filteredMatches) {
      const list = map.get(m.matchDate) ?? [];
      list.push(m);
      map.set(m.matchDate, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredMatches]);

  const hasR16Stage = isGroupMode && (progress.qualifierCount === 16 || r16Matches.length > 0);
  const hasQfStage = isGroupMode && (progress.qualifierCount >= 8 || qfMatches.length > 0);
  const hasSfStage = !isGroupMode || progress.qualifierCount >= 4 || sfMatches.length > 0;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
            {viewMode === 'knockout'
              ? isGroupMode
                ? 'World Cup Knockout Bracket'
                : 'Knockout Stage'
              : isGroupMode
                ? 'Group Stage Fixtures'
                : 'Matches & Fixtures'}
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
              {isGroupMode ? 'Group Schedule' : 'League Schedule'}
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
                · {progress.completed} / {progress.total}{' '}
                {isGroupMode ? 'Group Matches Completed' : 'League Matches Completed'}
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

          {hasR16Stage && (
            <div className="space-y-3">
              <h2 className="font-display text-xl font-bold text-[#00F0FF]">
                Round of 16 (Top 2 from Groups A–H)
              </h2>
              {r16Matches.length === 0 ? (
                <div className="glass-panel rounded-xl border border-white/[0.08] p-6 text-center text-sm text-slate-400">
                  Round of 16 unlocks once all Group Stage matches are Completed.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {r16Matches.map((m) => (
                    <MatchCard key={m.matchId} match={m} teamsById={teamsById} compact />
                  ))}
                </div>
              )}
            </div>
          )}

          {hasQfStage && (
            <div className="space-y-3">
              <h2 className="font-display text-xl font-bold text-[#00F0FF]">
                Quarter-Finals (8 Clubs)
              </h2>
              {qfMatches.length === 0 ? (
                <div className="glass-panel rounded-xl border border-white/[0.08] p-6 text-center text-sm text-slate-400">
                  {hasR16Stage
                    ? 'Quarter-Finals unlock once all Round of 16 matches finish with non-tied scores.'
                    : 'Quarter-Finals unlock once all Group Stage matches are Completed.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {qfMatches.map((m) => (
                    <MatchCard key={m.matchId} match={m} teamsById={teamsById} compact />
                  ))}
                </div>
              )}
            </div>
          )}

          <div className={`grid grid-cols-1 ${hasSfStage ? 'lg:grid-cols-2' : ''} gap-6 items-start`}>
            {hasSfStage && (
              <div className="space-y-4">
                <h2 className="font-display text-xl font-bold text-[#00F0FF]">
                  {isGroupMode ? 'Semi-Finals (Final 4)' : 'Semi-Finals (Top 4 Seeded)'}
                </h2>
                {sfMatches.length === 0 ? (
                  <div className="glass-panel rounded-xl border border-white/[0.08] p-8 text-center text-sm text-slate-400">
                    {hasQfStage
                      ? 'Semi-Finals unlock once all Quarter-Final matches finish with non-tied scores.'
                      : 'Semi-Finals (SF-1 & SF-2) are locked until the previous stage completes and the Tournament Admin generates the bracket.'}
                  </div>
                ) : (
                  sfMatches.map((m) => <MatchCard key={m.matchId} match={m} teamsById={teamsById} />)
                )}
              </div>
            )}

            <div className="space-y-4">
              <h2 className="font-display text-xl font-bold text-[#F5B700] flex items-center gap-2">
                <Trophy className="h-5 w-5" aria-hidden="true" />
                Grand Final
              </h2>
              {finalMatch ? (
                <MatchCard match={finalMatch} teamsById={teamsById} />
              ) : (
                <div className="glass-panel rounded-xl border border-[#F5B700]/25 p-8 text-center text-sm text-slate-400">
                  {hasSfStage
                    ? 'The Grand Final unlocks automatically once both SF-1 and SF-2 have completed non-tied scores.'
                    : 'The Grand Final unlocks once all Group A & Group B matches are Completed.'}
                </div>
              )}
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* Filters */}
          <div className="glass-panel rounded-xl border border-white/[0.08] p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className={`${isGroupMode ? 'md:col-span-3' : 'md:col-span-4'} relative`}>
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

            {isGroupMode && (
              <div className="md:col-span-2">
                <select
                  value={groupFilter}
                  onChange={(e) => setGroupFilter(e.target.value)}
                  aria-label="Filter by group"
                  className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-[#00F0FF]/60"
                >
                  <option value="ALL">All Groups</option>
                  {groupLetters.map((g) => (
                    <option key={g} value={g}>
                      Group {g}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={isGroupMode ? 'md:col-span-2' : 'md:col-span-3'}>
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
              <p className="text-slate-300 font-medium">
                {statusFilter === 'Live'
                  ? 'No Live matches right now in this schedule.'
                  : 'No fixtures match your current filters.'}
              </p>
              {statusFilter === 'Live' && (
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  {snapshot.kpis.liveCount > 0 && !isLeagueOnly
                    ? 'There are Live matches in the Knockout Bracket tab.'
                    : `Matches scheduled for today (${snapshot.dhakaToday}, Asia/Dhaka) switch to Live automatically. Future matches stay Upcoming until their date arrives or the Admin sets them to Live.`}
                </p>
              )}
              <button
                onClick={() => {
                  setSearch('');
                  setStatusFilter('ALL');
                  setTeamFilter('ALL');
                  setDateFilter('ALL');
                  setGroupFilter('ALL');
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
