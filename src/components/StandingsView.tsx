import { ClubCrest } from './ClubCrest';
import { usePhotoZoom } from './PhotoZoom';
import type { TournamentSnapshot } from '../types/tournament';

interface StandingsViewProps {
  snapshot: TournamentSnapshot;
}

export function StandingsView({ snapshot }: StandingsViewProps) {
  const { openZoom } = usePhotoZoom();
  const isKnockout = snapshot.settings.championMode === 'KNOCKOUT';

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Points Table
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Sorted by PTS → GD → GF → Club Name · Win 3 · Draw 1 · Loss 0
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-300">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#F5B700]" aria-hidden="true" />
            {isKnockout ? 'League Leader' : 'Champion Zone'}
          </span>
          {isKnockout && (
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#00F0FF]" aria-hidden="true" />
              Top-4 Knockout
            </span>
          )}
        </div>
      </header>

      <div className="glass-panel rounded-2xl border border-white/[0.08] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs font-medium text-slate-400 bg-[#050811]/55">
                <th className="py-3.5 px-4 w-14 text-center">Pos</th>
                <th className="py-3.5 px-4">Club &amp; Player</th>
                <th className="py-3.5 px-3 text-right">MP</th>
                <th className="py-3.5 px-3 text-right">W</th>
                <th className="py-3.5 px-3 text-right">D</th>
                <th className="py-3.5 px-3 text-right">L</th>
                <th className="py-3.5 px-3 text-right">GF</th>
                <th className="py-3.5 px-3 text-right">GA</th>
                <th className="py-3.5 px-3 text-right">GD</th>
                <th className="py-3.5 px-4 text-right text-slate-200">PTS</th>
                <th className="py-3.5 px-4 text-right">Form</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-sm">
              {snapshot.standings.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    No clubs registered yet.
                  </td>
                </tr>
              ) : (
                snapshot.standings.map((row) => {
                  const isFirst = row.position === 1;
                  const isTopFour = isKnockout && row.position <= 4;
                  return (
                    <tr
                      key={row.team.teamId}
                      className={`transition-colors hover:bg-white/[0.03] ${
                        isFirst
                          ? 'bg-[#F5B700]/[0.05]'
                          : isTopFour
                            ? 'bg-[#00F0FF]/[0.025]'
                            : ''
                      }`}
                    >
                      <td className="py-3.5 px-4 text-center font-mono-tabular font-semibold">
                        <span
                          className={
                            isFirst
                              ? 'text-[#F5B700]'
                              : isTopFour
                                ? 'text-[#00F0FF]'
                                : 'text-slate-400'
                          }
                        >
                          {row.position}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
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
                              <img
                                src={row.team.playerPhotoUrl}
                                alt={row.team.playerName}
                                referrerPolicy="no-referrer"
                                className="h-7 w-7 rounded-full object-cover object-top border border-[#00F0FF]/40 bg-[#050811]"
                              />
                            </button>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate flex items-center gap-2">
                              {row.team.clubName}
                              {isFirst && (
                                <span className="text-[11px] font-medium text-[#F5B700]">
                                  · {isKnockout ? '1st' : 'Champion'}
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-slate-400 truncate">
                              {row.team.playerName}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-tabular text-slate-300">
                        {row.mp}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-tabular text-slate-300">
                        {row.w}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-tabular text-slate-300">
                        {row.d}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-tabular text-slate-300">
                        {row.l}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-tabular text-slate-300">
                        {row.gf}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-tabular text-slate-400">
                        {row.ga}
                      </td>
                      <td
                        className={`py-3.5 px-3 text-right font-mono-tabular font-medium ${
                          row.gd > 0
                            ? 'text-emerald-400'
                            : row.gd < 0
                              ? 'text-rose-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {row.gd > 0 ? `+${row.gd}` : row.gd}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular font-bold text-base text-white">
                        {row.pts}
                      </td>
                      <td className="py-3.5 px-4">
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
      </div>
    </div>
  );
}
