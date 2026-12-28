import { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Lock, Plus, Shuffle, Trash2, Trophy, Users } from 'lucide-react';
import { apiTournamentRepository } from '../../services/repository';
import { getLeagueProgress } from '../../lib/registration';
import {
  buildGroupStageFixtures,
  buildRandomGroupDraw,
  getGroupLetters,
  getMatchStageLabel,
} from '../../lib/tournamentMath';
import type {
  MatchRecord,
  MatchStage,
  MatchStatus,
  PairingFormat,
  Team,
  TournamentSnapshot,
} from '../../types/tournament';

interface AdminFixturesTabProps {
  snapshot: TournamentSnapshot;
  teamsById: Map<string, Team>;
  busy: boolean;
  runAction: (fn: () => Promise<string>) => Promise<void>;
}

export function AdminFixturesTab({
  snapshot,
  teamsById,
  busy,
  runAction,
}: AdminFixturesTabProps) {
  const progress = getLeagueProgress(snapshot);
  const isGroupMode = snapshot.settings.championMode === 'GROUP_KNOCKOUT';
  const groupCount = snapshot.settings.groupCount ?? 2;
  const advancePerGroup = snapshot.settings.advancePerGroup ?? 2;
  const groupLetters = getGroupLetters(groupCount);
  const qualifiers = groupCount * advancePerGroup;

  // Draft group assignments for World Cup mode
  const [groupDraft, setGroupDraft] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const t of snapshot.teams) {
      map[t.teamId] = (t.groupName ?? '').toUpperCase();
    }
    return map;
  });

  useEffect(() => {
    setGroupDraft((prev) => {
      const next: Record<string, string> = {};
      for (const t of snapshot.teams) {
        next[t.teamId] = prev[t.teamId] !== undefined ? prev[t.teamId] : (t.groupName ?? '').toUpperCase();
      }
      return next;
    });
  }, [snapshot.teams]);

  const draftDirty = snapshot.teams.some(
    (t) => (groupDraft[t.teamId] ?? '') !== (t.groupName ?? '').toUpperCase(),
  );

  const handleAutoDraw = () => {
    const draw = buildRandomGroupDraw(snapshot.teams, groupCount);
    setGroupDraft((prev) => {
      const next = { ...prev };
      for (const item of draw) next[item.teamId] = item.groupName;
      return next;
    });
  };

  // Fixture generator (Round-robin or Group Stage)
  const [legs, setLegs] = useState(isGroupMode ? 1 : 2);
  const [startDate, setStartDate] = useState(snapshot.dhakaToday);
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 20);
    return d.toISOString().slice(0, 10);
  });
  const [matchesPerDay, setMatchesPerDay] = useState(4);
  const [replaceLeague, setReplaceLeague] = useState(false);

  const safeMatchesPerDay =
    Number.isFinite(matchesPerDay) && matchesPerDay >= 1
      ? Math.floor(matchesPerDay)
      : 1;
  const activeTeamsCount = snapshot.teams.filter((t) => t.status === 'ACTIVE').length;
  const previewFixtureCount = useMemo(() => {
    if (isGroupMode) {
      return buildGroupStageFixtures(
        snapshot.teams,
        groupCount,
        legs,
        startDate,
        safeMatchesPerDay,
      ).length;
    }
    if (activeTeamsCount < 2) return 0;
    return ((activeTeamsCount * (activeTeamsCount - 1)) / 2) * legs;
  }, [isGroupMode, snapshot.teams, groupCount, activeTeamsCount, legs, startDate, safeMatchesPerDay]);

  // Gated knockout generator
  const [knockoutDate, setKnockoutDate] = useState(snapshot.dhakaTomorrow);
  const [pairingFormat, setPairingFormat] = useState<PairingFormat>('1v4_2v3');

  // Create / Inline Edit single match
  const [editId, setEditId] = useState('');
  const [stage, setStage] = useState<MatchStage>(isGroupMode ? 'GROUP' : 'LEAGUE');
  const [matchGroup, setMatchGroup] = useState('A');
  const [roundNumber, setRoundNumber] = useState(1);
  const [matchDate, setMatchDate] = useState(snapshot.dhakaToday);
  const [matchTime, setMatchTime] = useState('21:00');
  const [homeTeamId, setHomeTeamId] = useState(snapshot.teams[0]?.teamId ?? '');
  const [awayTeamId, setAwayTeamId] = useState(snapshot.teams[1]?.teamId ?? '');
  const [matchStatus, setMatchStatus] = useState<MatchStatus>('Upcoming');
  const [homeScore, setHomeScore] = useState('');
  const [awayScore, setAwayScore] = useState('');

  const loadForEdit = (m: MatchRecord) => {
    setEditId(m.matchId);
    setStage(m.stage);
    setMatchGroup(m.groupName || 'A');
    setRoundNumber(m.roundNumber);
    setMatchDate(m.matchDate);
    setMatchTime(m.matchTime);
    setHomeTeamId(m.homeTeamId);
    setAwayTeamId(m.awayTeamId);
    setMatchStatus(m.matchStatus);
    setHomeScore(m.homeScore === null ? '' : String(m.homeScore));
    setAwayScore(m.awayScore === null ? '' : String(m.awayScore));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => {
    setEditId('');
    setStage(isGroupMode ? 'GROUP' : 'LEAGUE');
    setMatchGroup('A');
    setRoundNumber(1);
    setMatchDate(snapshot.dhakaToday);
    setMatchTime('21:00');
    setHomeScore('');
    setAwayScore('');
    setMatchStatus('Upcoming');
  };

  const groupedPreview = useMemo(() => {
    const map = new Map<string, Team[]>();
    for (const g of groupLetters) map.set(g, []);
    const unassigned: Team[] = [];
    for (const t of snapshot.teams) {
      if (t.status !== 'ACTIVE') continue;
      const g = (groupDraft[t.teamId] ?? '').toUpperCase();
      if (g && map.has(g)) {
        map.get(g)!.push(t);
      } else {
        unassigned.push(t);
      }
    }
    return { map, unassigned };
  }, [snapshot.teams, groupDraft, groupLetters]);

  const canGenerateR16 = isGroupMode && qualifiers === 16 && progress.allCompleted;
  const canGenerateQF =
    isGroupMode &&
    ((qualifiers === 16 && progress.r16Done) || (qualifiers === 8 && progress.allCompleted));
  const canGenerateSF = isGroupMode
    ? (qualifiers >= 8 && progress.qfDone) || (qualifiers === 4 && progress.allCompleted)
    : progress.allCompleted;
  const canGenerateFinal =
    isGroupMode && qualifiers === 2 ? progress.allCompleted : progress.sfBothCompleted;

  return (
    <div className="space-y-6">
      {/* World Cup Group Draw & Assignment Panel */}
      {isGroupMode && (
        <section className="glass-panel rounded-2xl border border-[#00F0FF]/30 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                <Users className="h-5 w-5 text-[#00F0FF]" aria-hidden="true" />
                World Cup Group Draw ({groupCount} Groups · Top {advancePerGroup} Advance)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Auto-draw teams randomly or manually assign clubs to Groups {groupLetters[0]}–
                {groupLetters[groupLetters.length - 1]}, then click Save Group Assignments.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={busy || activeTeamsCount === 0}
                onClick={handleAutoDraw}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5B700]/40 bg-[#F5B700]/10 px-3.5 py-2 text-xs font-semibold text-[#F5B700] hover:bg-[#F5B700]/20 disabled:opacity-50 cursor-pointer"
              >
                <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                Auto-Draw Groups
              </button>
              <button
                type="button"
                disabled={busy || !draftDirty}
                onClick={() =>
                  void runAction(async () => {
                    const assignments = snapshot.teams.map((t) => ({
                      teamId: t.teamId,
                      groupName: groupDraft[t.teamId] ?? '',
                    }));
                    const res = await apiTournamentRepository.setTeamGroups(assignments);
                    return `Saved World Cup groups for ${res.updatedCount} teams.`;
                  })
                }
                className="rounded-lg bg-[#00F0FF] px-4 py-2 text-xs font-semibold text-[#050811] hover:bg-[#4DF5FF] disabled:opacity-45 cursor-pointer"
              >
                Save Group Assignments
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {groupLetters.map((g) => {
              const list = groupedPreview.map.get(g) ?? [];
              return (
                <div
                  key={g}
                  className="rounded-xl bg-[#050811]/75 border border-white/10 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-[#00F0FF]">Group {g}</span>
                    <span className="font-mono-tabular text-slate-400">{list.length} clubs</span>
                  </div>
                  {list.length === 0 ? (
                    <p className="text-[11px] text-slate-500">No teams assigned yet.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {list.map((t) => (
                        <li
                          key={t.teamId}
                          className="flex items-center justify-between gap-2 text-xs bg-white/[0.03] rounded-lg px-2.5 py-1.5"
                        >
                          <span className="text-slate-100 truncate">{t.clubName}</span>
                          <select
                            aria-label={`Group for ${t.clubName}`}
                            value={groupDraft[t.teamId] ?? ''}
                            onChange={(e) =>
                              setGroupDraft((prev) => ({ ...prev, [t.teamId]: e.target.value }))
                            }
                            className="rounded bg-[#0B1120] border border-white/15 px-1.5 py-0.5 text-[11px] text-[#00F0FF]"
                          >
                            <option value="">None</option>
                            {groupLetters.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>

          {groupedPreview.unassigned.length > 0 && (
            <div className="rounded-xl border border-[#F5B700]/25 bg-[#F5B700]/[0.05] p-3.5 space-y-2">
              <p className="text-xs font-semibold text-[#F5B700]">
                Unassigned Active Clubs ({groupedPreview.unassigned.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {groupedPreview.unassigned.map((t) => (
                  <div
                    key={t.teamId}
                    className="flex items-center gap-2 rounded-lg bg-[#050811] border border-white/10 px-2.5 py-1.5 text-xs"
                  >
                    <span className="text-white">{t.clubName}</span>
                    <select
                      aria-label={`Assign group for ${t.clubName}`}
                      value={groupDraft[t.teamId] ?? ''}
                      onChange={(e) =>
                        setGroupDraft((prev) => ({ ...prev, [t.teamId]: e.target.value }))
                      }
                      className="rounded bg-[#0B1120] border border-white/15 px-1.5 py-0.5 text-[11px] text-[#F5B700]"
                    >
                      <option value="">Pick</option>
                      {groupLetters.map((opt) => (
                        <option key={opt} value={opt}>
                          Group {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Auto Fixture Generator (Group Stage or League Round-Robin) */}
        <section className="glass-panel rounded-2xl border border-white/10 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <CalendarPlus className="h-5 w-5 text-[#00F0FF]" aria-hidden="true" />
              {isGroupMode ? 'Group Stage Fixture Generator' : 'Auto Round-Robin Generator'}
            </h2>
            <span className="font-mono-tabular text-xs text-[#00F0FF]">
              Preview: {previewFixtureCount} matches
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400">Meetings / Opponent</span>
              <select
                value={legs}
                onChange={(e) => setLegs(Number(e.target.value))}
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100"
              >
                <option value={1}>1x Single Round-Robin (World Cup)</option>
                <option value={2}>2x Double Round-Robin (Home &amp; Away)</option>
                <option value={3}>3x Triple Round-Robin</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Matches / Day</span>
              <input
                type="number"
                min={1}
                max={8}
                value={matchesPerDay}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  setMatchesPerDay(
                    Number.isFinite(parsed) && parsed >= 1
                      ? Math.min(8, Math.floor(parsed))
                      : 1,
                  );
                }}
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100 font-mono-tabular"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Start Date</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100 font-mono-tabular"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">End Date</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100 font-mono-tabular"
              />
            </label>
          </div>

          <p className="text-xs text-slate-400 font-mono-tabular">
            {isGroupMode
              ? `${groupCount} groups · interleaved matchdays · ${previewFixtureCount} fixtures (~${Math.max(1, Math.ceil(previewFixtureCount / safeMatchesPerDay))} days)`
              : `${activeTeamsCount} active teams × ${legs}x = ${previewFixtureCount} fixtures (~${Math.max(1, Math.ceil(previewFixtureCount / safeMatchesPerDay))} days)`}
          </p>

          {isGroupMode && draftDirty && (
            <p className="text-xs text-[#F5B700]">
              Save your group assignments above before generating group fixtures.
            </p>
          )}

          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={replaceLeague}
              onChange={(e) => setReplaceLeague(e.target.checked)}
              className="accent-[#00F0FF]"
            />
            {isGroupMode ? 'Replace existing group stage fixtures' : 'Replace existing league fixtures'}
          </label>
          <button
            disabled={busy || previewFixtureCount === 0 || (isGroupMode && draftDirty)}
            onClick={() =>
              void runAction(async () => {
                const res = await apiTournamentRepository.generateFixtures({
                  legs,
                  startDate,
                  endDate,
                  matchesPerDay,
                  replaceLeague,
                  mode: isGroupMode ? 'GROUP' : 'LEAGUE',
                  groupCount: isGroupMode ? groupCount : undefined,
                });
                return isGroupMode
                  ? `Generated ${res.createdCount} World Cup group stage fixtures.`
                  : `Generated ${res.createdCount} league fixtures.`;
              })
            }
            className="w-full rounded-lg border border-[#00F0FF]/40 bg-[#00F0FF]/10 py-2.5 text-sm font-semibold text-[#00F0FF] hover:bg-[#00F0FF]/20 disabled:opacity-50 cursor-pointer"
          >
            Generate {previewFixtureCount} {isGroupMode ? 'Group Fixtures' : 'Fixtures'}
          </button>
        </section>

        {/* Gated Knockout Generator */}
        <section className="glass-panel rounded-2xl border border-[#F5B700]/30 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-[#F5B700] flex items-center gap-2">
              <Trophy className="h-5 w-5" aria-hidden="true" />
              {isGroupMode ? 'World Cup Knockout Generator' : 'Gated Knockout Generator'}
            </h2>
            <span className="text-xs font-mono-tabular text-slate-300 flex items-center gap-1">
              {!progress.allCompleted && <Lock className="h-3.5 w-3.5 text-[#F5B700]" aria-hidden="true" />}
              {progress.completed}/{progress.total} done
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400">Knockout Match Date</span>
              <input
                type="date"
                value={knockoutDate}
                onChange={(e) => setKnockoutDate(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100 font-mono-tabular"
              />
            </label>
            {!isGroupMode ? (
              <label className="space-y-1">
                <span className="text-slate-400">Semi-Final Pairing Format</span>
                <select
                  value={pairingFormat}
                  onChange={(e) => setPairingFormat(e.target.value as PairingFormat)}
                  className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100"
                >
                  <option value="1v4_2v3">1st vs 4th &amp; 2nd vs 3rd</option>
                  <option value="1v3_2v4">1st vs 3rd &amp; 2nd vs 4th</option>
                </select>
              </label>
            ) : (
              <div className="rounded-lg bg-[#050811] border border-white/10 px-3 py-2 flex flex-col justify-center">
                <span className="text-[11px] text-slate-400">Auto Crossover Seeding</span>
                <span className="text-xs font-semibold text-[#00F0FF]">
                  {qualifiers === 16
                    ? 'A1vB2 .. H1vG2 (R16 → QF → SF → F)'
                    : qualifiers === 8
                      ? groupCount === 4
                        ? 'A1vB2, C1vD2, B1vA2, D1vC2'
                        : 'A1vB1, C1vD1, E1vF1, G1vH1'
                      : qualifiers === 4
                        ? groupCount === 2
                          ? 'A1 vs B2 & B1 vs A2'
                          : 'A1 vs B1 & C1 vs D1'
                        : 'A1 vs B1 (Direct Final)'}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {isGroupMode && qualifiers === 16 && (
              <button
                disabled={busy || !canGenerateR16}
                onClick={() =>
                  void runAction(async () => {
                    await apiTournamentRepository.generateRoundOf16(knockoutDate);
                    return 'Generated Round of 16 bracket (8 matches).';
                  })
                }
                className="rounded-lg bg-[#00F0FF]/15 border border-[#00F0FF]/40 py-2.5 text-xs font-semibold text-[#00F0FF] hover:bg-[#00F0FF]/25 disabled:opacity-45 cursor-pointer"
              >
                Generate Round of 16
              </button>
            )}
            {isGroupMode && qualifiers >= 8 && (
              <button
                disabled={busy || !canGenerateQF}
                onClick={() =>
                  void runAction(async () => {
                    await apiTournamentRepository.generateQuarterFinals(knockoutDate);
                    return 'Generated Quarter-Final bracket (4 matches).';
                  })
                }
                className="rounded-lg bg-[#00F0FF]/15 border border-[#00F0FF]/40 py-2.5 text-xs font-semibold text-[#00F0FF] hover:bg-[#00F0FF]/25 disabled:opacity-45 cursor-pointer"
              >
                Generate Quarter-Finals
              </button>
            )}
            {(!isGroupMode || qualifiers >= 4) && (
              <button
                disabled={busy || !canGenerateSF}
                onClick={() =>
                  void runAction(async () => {
                    await apiTournamentRepository.generateSemiFinals(knockoutDate, pairingFormat);
                    return isGroupMode
                      ? 'Generated World Cup Semi-Finals (SF-1 & SF-2).'
                      : pairingFormat === '1v3_2v4'
                        ? 'Generated SF-1 (1st vs 3rd) and SF-2 (2nd vs 4th).'
                        : 'Generated SF-1 (1st vs 4th) and SF-2 (2nd vs 3rd).';
                  })
                }
                className="rounded-lg bg-[#F5B700]/15 border border-[#F5B700]/40 py-2.5 text-xs font-semibold text-[#F5B700] hover:bg-[#F5B700]/25 disabled:opacity-45 cursor-pointer"
              >
                Generate Semi-Finals
              </button>
            )}
            <button
              disabled={busy || !canGenerateFinal}
              onClick={() =>
                void runAction(async () => {
                  await apiTournamentRepository.generateGrandFinal(knockoutDate);
                  return isGroupMode && qualifiers === 2
                    ? 'Grand Final created from Group A & Group B winners.'
                    : 'Grand Final created from Semi-Final winners.';
                })
              }
              className="rounded-lg bg-[#F5B700] py-2.5 text-xs font-semibold text-[#050811] hover:bg-[#FFC933] disabled:opacity-45 cursor-pointer"
            >
              Generate Grand Final
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            {isGroupMode
              ? 'Each knockout round unlocks once all matches of the previous round are Completed with non-tied scores.'
              : 'Semi-Finals unlock when all league matches are Completed. Grand Final unlocks when both SF-1 and SF-2 have non-tied Completed results.'}
          </p>
        </section>
      </div>

      {/* Create / Edit Single Match */}
      <section className="glass-panel rounded-2xl border border-white/10 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-white">
            {editId ? `Edit Match ${editId}` : 'Create Single Match'}
          </h2>
          {editId && (
            <button onClick={resetForm} className="text-xs text-slate-400 hover:text-white cursor-pointer">
              Cancel edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-400">Stage</span>
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as MatchStage)}
              className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100"
            >
              <option value="LEAGUE">League</option>
              <option value="GROUP">Group Stage</option>
              <option value="ROUND_OF_16">Round of 16</option>
              <option value="QUARTER_FINAL">Quarter-Final</option>
              <option value="SEMI_FINAL">Semi-Final</option>
              <option value="FINAL">Grand Final</option>
            </select>
          </label>
          {stage === 'GROUP' ? (
            <label className="space-y-1">
              <span className="text-slate-400">Group</span>
              <select
                value={matchGroup}
                onChange={(e) => setMatchGroup(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-[#00F0FF]/40 px-3 py-2 text-slate-100"
              >
                {groupLetters.map((g) => (
                  <option key={g} value={g}>
                    Group {g}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="space-y-1">
              <span className="text-slate-400">Round</span>
              <input
                type="number"
                min={1}
                value={roundNumber}
                onChange={(e) => setRoundNumber(Number(e.target.value))}
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100 font-mono-tabular"
              />
            </label>
          )}
          <label className="space-y-1">
            <span className="text-slate-400">Date</span>
            <input
              type="date"
              value={matchDate}
              onChange={(e) => setMatchDate(e.target.value)}
              className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100 font-mono-tabular"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Time (BST)</span>
            <input
              type="time"
              value={matchTime}
              onChange={(e) => setMatchTime(e.target.value)}
              className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100 font-mono-tabular"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Home Team</span>
            <select
              value={homeTeamId}
              onChange={(e) => setHomeTeamId(e.target.value)}
              className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100"
            >
              {snapshot.teams.map((t) => (
                <option key={t.teamId} value={t.teamId}>
                  {t.clubName}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Away Team</span>
            <select
              value={awayTeamId}
              onChange={(e) => setAwayTeamId(e.target.value)}
              className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100"
            >
              {snapshot.teams.map((t) => (
                <option key={t.teamId} value={t.teamId}>
                  {t.clubName}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Status</span>
            <select
              value={matchStatus}
              onChange={(e) => setMatchStatus(e.target.value as MatchStatus)}
              className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100"
            >
              <option value="Upcoming">Upcoming</option>
              <option value="Live">Live</option>
              <option value="Completed">Completed</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-slate-400">Home</span>
              <input
                type="number"
                min={0}
                max={99}
                value={homeScore}
                onChange={(e) => setHomeScore(e.target.value)}
                placeholder="—"
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-2 py-2 text-slate-100 font-mono-tabular"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Away</span>
              <input
                type="number"
                min={0}
                max={99}
                value={awayScore}
                onChange={(e) => setAwayScore(e.target.value)}
                placeholder="—"
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-2 py-2 text-slate-100 font-mono-tabular"
              />
            </label>
          </div>
        </div>

        <button
          disabled={busy}
          onClick={() =>
            void runAction(async () => {
              await apiTournamentRepository.saveMatch({
                matchId: editId || undefined,
                stage,
                groupName: stage === 'GROUP' ? matchGroup : '',
                roundNumber,
                matchDate,
                matchTime,
                homeTeamId,
                awayTeamId,
                homeScore: homeScore === '' ? null : Number(homeScore),
                awayScore: awayScore === '' ? null : Number(awayScore),
                matchStatus,
                isLocked: matchStatus === 'Completed',
              });
              const label = editId || 'New fixture';
              resetForm();
              return `${label} saved.`;
            })
          }
          className="inline-flex items-center gap-2 rounded-lg bg-[#00F0FF] px-5 py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {editId ? 'Update Match' : 'Create Match'}
        </button>
      </section>

      {/* All Fixtures Table */}
      <section className="glass-panel rounded-2xl border border-white/10 overflow-hidden">
        <div className="p-5 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="font-display text-xl font-bold text-white">All Fixtures</h3>
          <span className="text-xs font-mono-tabular text-slate-400">
            {snapshot.matches.length} total
          </span>
        </div>
        <div className="overflow-x-auto max-h-[460px]">
          <table className="w-full min-w-[700px] text-left text-xs border-collapse">
            <thead className="sticky top-0 bg-[#050811] text-slate-400 border-b border-white/[0.08]">
              <tr>
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Stage</th>
                <th className="py-3 px-4">Date &amp; Time</th>
                <th className="py-3 px-4">Matchup</th>
                <th className="py-3 px-4">Score</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {snapshot.matches.map((m) => (
                <tr key={m.matchId} className="hover:bg-white/[0.03]">
                  <td className="py-2.5 px-4 font-mono-tabular text-slate-300">{m.matchId}</td>
                  <td className="py-2.5 px-4 text-slate-400">
                    {getMatchStageLabel(m.stage, m.groupName, m.roundNumber)}
                  </td>
                  <td className="py-2.5 px-4 font-mono-tabular text-slate-300">
                    {m.matchDate} {m.matchTime}
                  </td>
                  <td className="py-2.5 px-4 text-white">
                    {teamsById.get(m.homeTeamId)?.clubName} vs{' '}
                    {teamsById.get(m.awayTeamId)?.clubName}
                  </td>
                  <td className="py-2.5 px-4 font-mono-tabular text-slate-200">
                    {m.homeScore === null ? '—' : `${m.homeScore}–${m.awayScore}`}
                  </td>
                  <td className="py-2.5 px-4">
                    <span
                      className={
                        m.matchStatus === 'Live'
                          ? 'text-[#00F0FF] font-semibold'
                          : m.matchStatus === 'Completed'
                            ? 'text-emerald-400'
                            : 'text-slate-400'
                      }
                    >
                      {m.matchStatus}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right space-x-3 whitespace-nowrap">
                    <button
                      onClick={() => loadForEdit(m)}
                      className="text-[#00F0FF] hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      disabled={busy}
                      onClick={() =>
                        void runAction(async () => {
                          await apiTournamentRepository.deleteMatch(m.matchId);
                          return `Deleted ${m.matchId}.`;
                        })
                      }
                      aria-label={`Delete ${m.matchId}`}
                      className="text-rose-400 hover:text-rose-300 cursor-pointer align-middle"
                    >
                      <Trash2 className="h-3.5 w-3.5 inline" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
