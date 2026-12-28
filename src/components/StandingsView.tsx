import { useMemo, useState } from 'react';
import { ClubCrest } from './ClubCrest';
import { SmartFaceImage } from './SmartFaceImage';
import { usePhotoZoom } from './PhotoZoom';
import { computeGroupStandings } from '../lib/tournamentMath';
import type { StandingRow, TournamentSnapshot } from '../types/tournament';

interface StandingsViewProps {
  snapshot: TournamentSnapshot;
}

export function StandingsView({ snapshot }: StandingsViewProps) {
  const { openZoom } = usePhotoZoom();
  const mode = snapshot.settings.championMode;
  const isKnockout = mode === 'KNOCKOUT';
  const isGroupMode = mode === 'GROUP_KNOCKOUT';
  const groupCount = snapshot.settings.groupCount ?? 2;
  const advancePerGroup = snapshot.settings.advancePerGroup ?? 2;

  const [tab, setTab] = useState<'groups' | 'overall'>('groups');

  const groupTables = useMemo(() => {
    if (!isGroupMode) return [];
    return computeGroupStandings(snapshot.teams, snapshot.matches, groupCount);
  }, [isGroupMode, snapshot.teams, snapshot.matches, groupCount]);

  const unassignedTeams = useMemo(() => {
    if (!isGroupMode) return [];
    return snapshot.teams.filter((t) => !(t.groupName ?? '').trim());
  }, [isGroupMode, snapshot.teams]);

  const renderTable = (rows: StandingRow[], qualifiersCount: number, compact = false) => (
    <div className="overflow-x-auto">
      <table className={`w-full ${compact ? 'min-w-[540px]' : 'min-w-[740px]'} text-left border-collapse`}>
        <thead>
          <tr className="border-b border-white/[0.08] text-xs font-medium text-slate-400 bg-[#050811]/55">
            <th className="py-3 px-3 w-12 text-center">Pos</th>
            <th className="py-3 px-3">Club &amp; Player</th>
            <th className="py-3 px-2.5 text-right">MP</th>
            <th className="py-3 px-2.5 text-right">W</th>
            <th className="py-3 px-2.5 text-right">D</th>
            <th className="py-3 px-2.5 text-right">L</th>
            {!compact && <th className="py-3 px-2.5 text-right">GF</th>}
            {!compact && <th className="py-3 px-2.5 text-right">GA</th>}
            <th className="py-3 px-2.5 text-right">GD</th>
            <th className="py-3 px-3 text-right text-slate-200">PTS</th>
            <th className="py-3 px-3 text-right">Form</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06] text-sm">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={compact ? 9 : 11} className="py-8 text-center text-slate-400 text-xs">
                No clubs assigned yet.
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const isFirst = row.position === 1;
              const isQualifying = qualifiersCount > 0 && row.position <= qualifiersCount;
              return (
                <tr
                  key={row.team.teamId}
                  className={`transition-colors hover:bg-white/[0.03] ${
                    isFirst
                      ? 'bg-[#F5B700]/[0.05]'
                      : isQualifying
                        ? 'bg-[#00F0FF]/[0.03]'
                        : ''
                  }`}
                >
                  <td className="py-3 px-3 text-center font-mono-tabular font-semibold">
                    <span
                      className={
                        isFirst
                          ? 'text-[#F5B700]'
                          : isQualifying
                            ? 'text-[#00F0FF]'
                            : 'text-slate-400'
                      }
                    >
                      {row.position}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          row.team.clubPhotoUrl &&
                          openZoom(row.team.clubPhotoUrl, `${row.team.clubName} Crest`)
                        }
                        className={`shrink-0 ${row.team.clubPhotoUrl ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        <ClubCrest team={row.team} size="sm" />
                      </button>
                      {row.team.playerPhotoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            openZoom(
                              row.team.playerPhotoUrl,
                              `${row.team.playerName} (${row.team.clubName})`,
                            )
                          }
                          className="shrink-0 cursor-pointer"
                        >
                          <SmartFaceImage
                            src={row.team.playerPhotoUrl}
                            alt={row.team.playerName}
                            referrerPolicy="no-referrer"
                            targetY={0.45}
                            maxZoom={1}
                            className="h-7 w-7 rounded-full object-cover border border-[#00F0FF]/40 bg-[#050811]"
                          />
                        </button>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate flex items-center gap-1.5">
                          <span className="truncate">{row.team.clubName}</span>
                          {isFirst && (
                            <span className="text-[11px] font-medium text-[#F5B700] shrink-0">
                              · {isGroupMode ? '1st' : isKnockout ? '1st' : 'Champion'}
                            </span>
                          )}
                          {!isFirst && isQualifying && isGroupMode && (
                            <span className="text-[10px] font-medium text-[#00F0FF] shrink-0">
                              · Q
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-400 truncate">
                          {row.team.playerName}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono-tabular text-slate-300">
                    {row.mp}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono-tabular text-slate-300">
                    {row.w}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono-tabular text-slate-300">
                    {row.d}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono-tabular text-slate-300">
                    {row.l}
                  </td>
                  {!compact && (
                    <td className="py-3 px-2.5 text-right font-mono-tabular text-slate-300">
                      {row.gf}
                    </td>
                  )}
                  {!compact && (
                    <td className="py-3 px-2.5 text-right font-mono-tabular text-slate-400">
                      {row.ga}
                    </td>
                  )}
                  <td
                    className={`py-3 px-2.5 text-right font-mono-tabular font-medium ${
                      row.gd > 0
                        ? 'text-emerald-400'
                        : row.gd < 0
                          ? 'text-rose-400'
                          : 'text-slate-400'
                    }`}
                  >
                    {row.gd > 0 ? `+${row.gd}` : row.gd}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-tabular font-bold text-base text-white">
                    {row.pts}
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center justify-end gap-1 font-mono-tabular text-[11px] font-semibold">
                      {row.form.length === 0 ? (
                        <span className="text-slate-500">—</span>
                      ) : (
                        row.form.map((res, i) => (
                          <span
                            key={`${row.team.teamId}-f-${i}`}
                            className={`h-5 w-5 rounded flex items-center justify-center ${
                              res === 'W'
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : res === 'L'
                                  ? 'bg-rose-500/15 text-rose-400'
                                  : 'bg-slate-500/20 text-slate-300'
                            }`}
                          >
                            {res}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
            {isGroupMode ? 'Group Standings' : 'Points Table'}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {isGroupMode
              ? `${groupCount} Groups · Top ${advancePerGroup} from each group advance to Knockout · Win 3 · Draw 1 · Loss 0`
              : 'Sorted by PTS → GD → GF → Club Name · Win 3 · Draw 1 · Loss 0'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {isGroupMode && (
            <div className="inline-flex items-center p-1 rounded-lg bg-[#0B1120] border border-white/10">
              <button
                onClick={() => setTab('groups')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'groups' ? 'bg-[#00F0FF] text-[#050811]' : 'text-slate-300 hover:text-white'
                }`}
              >
                Group Tables
              </button>
              <button
                onClick={() => setTab('overall')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'overall' ? 'bg-[#F5B700] text-[#050811]' : 'text-slate-300 hover:text-white'
                }`}
              >
                Overall Table
              </button>
            </div>
          )}

          <div className="flex items-center gap-4 text-xs text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#F5B700]" aria-hidden="true" />
              {isGroupMode ? 'Group Winner' : isKnockout ? 'League Leader' : 'Champion Zone'}
            </span>
            {(isKnockout || (isGroupMode && advancePerGroup >= 2)) && (
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#00F0FF]" aria-hidden="true" />
                {isGroupMode ? `Top ${advancePerGroup} Qualify` : 'Top-4 Knockout'}
              </span>
            )}
          </div>
        </div>
      </header>

      {isGroupMode && tab === 'groups' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {groupTables.map((group) => (
              <section
                key={group.groupName}
                className="glass-panel rounded-2xl border border-white/[0.08] overflow-hidden"
              >
                <div className="px-4 py-3.5 border-b border-white/[0.08] bg-[#0B1120]/80 flex items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-bold text-[#00F0FF]">
                    Group {group.groupName}
                  </h2>
                  <span className="font-mono-tabular text-xs text-slate-400">
                    {group.matchesCompleted}/{group.matchesTotal} played
                  </span>
                </div>
                {renderTable(group.standings, advancePerGroup, true)}
              </section>
            ))}
          </div>

          {unassignedTeams.length > 0 && (
            <div className="glass-panel rounded-xl border border-[#F5B700]/25 p-4 text-xs text-slate-300">
              <span className="font-semibold text-[#F5B700]">Unassigned clubs:</span>{' '}
              {unassignedTeams.map((t) => t.clubName).join(', ')}. Assign them in{' '}
              <strong className="text-white">Admin → Fixtures</strong> to include them in a group table.
            </div>
          )}
        </div>
      ) : (
        <div className="glass-panel rounded-2xl border border-white/[0.08] overflow-hidden">
          {renderTable(snapshot.standings, isKnockout ? 4 : 0, false)}
        </div>
      )}
    </div>
  );
}
