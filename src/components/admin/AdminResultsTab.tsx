import { useMemo, useState } from 'react';
import { CheckCircle2, Lock } from 'lucide-react';
import { apiTournamentRepository } from '../../services/repository';
import type { MatchRecord, MatchStatus, Team, TournamentSnapshot } from '../../types/tournament';

interface AdminResultsTabProps {
  snapshot: TournamentSnapshot;
  teamsById: Map<string, Team>;
  busy: boolean;
  runAction: (fn: () => Promise<string>) => Promise<void>;
}

interface RowDraft {
  homeScore: string;
  awayScore: string;
  matchStatus: MatchStatus;
  submittedBy: string;
}

export function AdminResultsTab({
  snapshot,
  teamsById,
  busy,
  runAction,
}: AdminResultsTabProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | MatchStatus>('ALL');
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});

  const filteredMatches = useMemo(() => {
    return snapshot.matches.filter(
      (m) => statusFilter === 'ALL' || m.matchStatus === statusFilter,
    );
  }, [snapshot.matches, statusFilter]);

  const getDraft = (m: MatchRecord): RowDraft =>
    drafts[m.matchId] ?? {
      homeScore: m.homeScore === null ? '' : String(m.homeScore),
      awayScore: m.awayScore === null ? '' : String(m.awayScore),
      matchStatus: m.matchStatus,
      submittedBy: m.submittedBy ?? '',
    };

  const patchDraft = (m: MatchRecord, patch: Partial<RowDraft>) => {
    const cur = getDraft(m);
    setDrafts((prev) => ({ ...prev, [m.matchId]: { ...cur, ...patch } }));
  };

  return (
    <section className="glass-panel rounded-2xl border border-white/10 overflow-hidden">
      <div className="p-5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white">
            Match Results &amp; Score Overrides
          </h2>
          <p className="text-xs text-slate-400">
            Inline Home/Away scorelines, status, and submitter audit — click Finalize to save.
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-[#050811] border border-white/10">
          {(['ALL', 'Live', 'Upcoming', 'Completed'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#00F0FF]/20 text-[#00F0FF]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {st === 'ALL' ? 'All' : st}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto max-h-[560px]">
        <table className="w-full min-w-[860px] text-left text-xs border-collapse">
          <thead className="sticky top-0 bg-[#050811] text-slate-400 border-b border-white/[0.08] z-10">
            <tr>
              <th className="py-3 px-4">Match</th>
              <th className="py-3 px-4">Fixture</th>
              <th className="py-3 px-2 text-center w-20">Home</th>
              <th className="py-3 px-2 text-center w-20">Away</th>
              <th className="py-3 px-3 w-36">Status</th>
              <th className="py-3 px-3 w-40">Submitted By</th>
              <th className="py-3 px-4 text-right w-28">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {filteredMatches.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-400">
                  No matches in this filter.
                </td>
              </tr>
            ) : (
              filteredMatches.map((m) => {
                const draft = getDraft(m);
                const home = teamsById.get(m.homeTeamId);
                const away = teamsById.get(m.awayTeamId);
                return (
                  <tr key={m.matchId} className="hover:bg-white/[0.03]">
                    <td className="py-2.5 px-4 font-mono-tabular">
                      <div className="text-white font-semibold flex items-center gap-1.5">
                        {m.matchId}
                        {m.isLocked && <Lock className="h-3 w-3 text-[#F5B700]" aria-hidden="true" />}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {m.matchDate} · {m.stage}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-200">
                      <span className="font-semibold text-white">{home?.clubName}</span>
                      <span className="text-slate-500 mx-1.5">vs</span>
                      <span className="font-semibold text-white">{away?.clubName}</span>
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        min={0}
                        max={99}
                        value={draft.homeScore}
                        onChange={(e) => patchDraft(m, { homeScore: e.target.value })}
                        placeholder="—"
                        aria-label={`${m.matchId} home score`}
                        className="w-16 rounded-md bg-[#050811] border border-white/15 px-2 py-1.5 text-center font-mono-tabular text-white"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        min={0}
                        max={99}
                        value={draft.awayScore}
                        onChange={(e) => patchDraft(m, { awayScore: e.target.value })}
                        placeholder="—"
                        aria-label={`${m.matchId} away score`}
                        className="w-16 rounded-md bg-[#050811] border border-white/15 px-2 py-1.5 text-center font-mono-tabular text-white"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        value={draft.matchStatus}
                        onChange={(e) =>
                          patchDraft(m, { matchStatus: e.target.value as MatchStatus })
                        }
                        aria-label={`${m.matchId} status`}
                        className="w-full rounded-md bg-[#050811] border border-white/15 px-2 py-1.5 text-white"
                      >
                        <option value="Upcoming">Upcoming</option>
                        <option value="Live">Live</option>
                        <option value="Completed">Completed</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="text"
                        value={draft.submittedBy}
                        onChange={(e) => patchDraft(m, { submittedBy: e.target.value })}
                        placeholder="admin / UID"
                        aria-label={`${m.matchId} submitted by`}
                        className="w-full rounded-md bg-[#050811] border border-white/15 px-2 py-1.5 font-mono-tabular text-slate-200 placeholder:text-slate-600"
                      />
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        disabled={busy}
                        onClick={() =>
                          void runAction(async () => {
                            const hs = draft.homeScore === '' ? null : Number(draft.homeScore);
                            const as = draft.awayScore === '' ? null : Number(draft.awayScore);
                            await apiTournamentRepository.saveMatch({
                              matchId: m.matchId,
                              stage: m.stage,
                              roundNumber: m.roundNumber,
                              matchDate: m.matchDate,
                              matchTime: m.matchTime,
                              homeTeamId: m.homeTeamId,
                              awayTeamId: m.awayTeamId,
                              homeScore: hs,
                              awayScore: as,
                              matchStatus: draft.matchStatus,
                              submittedBy: draft.submittedBy.trim() || null,
                              isLocked: draft.matchStatus === 'Completed',
                            });
                            return `Finalized ${m.matchId} (${draft.matchStatus}).`;
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md bg-[#F5B700] px-3 py-1.5 text-[11px] font-semibold text-[#050811] hover:bg-[#FFC933] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Finalize
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
