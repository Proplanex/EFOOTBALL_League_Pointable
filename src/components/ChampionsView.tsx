import { Crown, Gift, Trophy } from 'lucide-react';
import { ClubCrest } from './ClubCrest';
import { usePhotoZoom } from './PhotoZoom';
import type { Team, TournamentSnapshot } from '../types/tournament';

interface ChampionsViewProps {
  snapshot: TournamentSnapshot;
  teamsById: Map<string, Team>;
}

const HOF_IMAGE = '/src/assets/images/hall_of_fame_champion_1798265465306.jpg';

function findMatchingTeam(teams: Team[], clubName: string, playerName: string): Team | undefined {
  const club = clubName.trim().toLowerCase();
  const player = playerName.trim().toLowerCase();
  if (!club && !player) return undefined;
  return (
    teams.find((t) => club && t.clubName.trim().toLowerCase() === club) ??
    teams.find((t) => player && t.playerName.trim().toLowerCase() === player)
  );
}

export function ChampionsView({ snapshot, teamsById }: ChampionsViewProps) {
  const { openZoom } = usePhotoZoom();
  const mode = snapshot.settings.championMode;
  const finalMatch = snapshot.matches.find((m) => m.stage === 'FINAL');
  const isFinalDone =
    finalMatch &&
    finalMatch.matchStatus === 'Completed' &&
    finalMatch.homeScore !== null &&
    finalMatch.awayScore !== null &&
    finalMatch.homeScore !== finalMatch.awayScore;

  // Determine active champion spotlight based on mode
  let championTeam: Team | null = null;
  let runnerUpTeam: Team | null = null;
  let spotlightScore = '';
  let spotlightStatus = '';

  if (mode === 'KNOCKOUT') {
    if (isFinalDone && finalMatch) {
      const homeWon = (finalMatch.homeScore ?? 0) > (finalMatch.awayScore ?? 0);
      championTeam = teamsById.get(homeWon ? finalMatch.homeTeamId : finalMatch.awayTeamId) ?? null;
      runnerUpTeam = teamsById.get(homeWon ? finalMatch.awayTeamId : finalMatch.homeTeamId) ?? null;
      spotlightScore = `${finalMatch.homeScore} – ${finalMatch.awayScore}`;
      spotlightStatus = 'Season 2 Knockout Champion';
    } else {
      championTeam = snapshot.standings[0]?.team ?? null;
      runnerUpTeam = snapshot.standings[1]?.team ?? null;
      spotlightScore = snapshot.standings[0] ? `${snapshot.standings[0].pts} PTS` : 'TBD';
      spotlightStatus = 'Current League Leader · Knockout Final Pending';
    }
  } else {
    championTeam = snapshot.standings[0]?.team ?? null;
    runnerUpTeam = snapshot.standings[1]?.team ?? null;
    spotlightScore = snapshot.standings[0]
      ? `${snapshot.standings[0].pts} PTS · GD ${snapshot.standings[0].gd >= 0 ? '+' : ''}${snapshot.standings[0].gd}`
      : 'TBD';
    spotlightStatus =
      snapshot.settings.tournamentStatus === 'COMPLETED'
        ? 'Season 2 League Champion'
        : 'Current Season 2 Leader (League Mode)';
  }

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Champions &amp; Hall of Fame
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Mode: {mode === 'KNOCKOUT' ? 'Top-4 Knockout Final' : 'League Only'} · Permanent Archive
          </p>
        </div>
      </header>

      {/* Champion Spotlight Card (auto-pulls Champion & Runner-Up player + club photos) */}
      <section className="relative overflow-hidden rounded-2xl border border-[#F5B700]/35 bg-[#0B1120] grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-full bg-[#050811]">
          <img
            src={championTeam?.playerPhotoUrl || HOF_IMAGE}
            alt="Championship spotlight"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-85"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-[#0B1120] via-transparent to-transparent"
            aria-hidden="true"
          />
        </div>

        <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F5B700]">
              <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{spotlightStatus}</span>
            </div>

            {championTeam ? (
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() =>
                    championTeam?.clubPhotoUrl &&
                    openZoom(championTeam.clubPhotoUrl, `${championTeam.clubName} Crest`)
                  }
                  className={championTeam.clubPhotoUrl ? 'cursor-pointer shrink-0' : 'shrink-0'}
                >
                  <ClubCrest team={championTeam} size="lg" />
                </button>
                <div className="min-w-0">
                  <h2 className="font-display text-3xl sm:text-4xl font-bold text-white truncate">
                    {championTeam.clubName}
                  </h2>
                  <p className="text-sm text-slate-300 truncate">{championTeam.playerName}</p>
                </div>
              </div>
            ) : (
              <p className="text-slate-400">Champion will be crowned once matches conclude.</p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-white/[0.08]">
              <div>
                <p className="text-xs text-slate-400">Scoreline / Standing</p>
                <p className="mt-1 font-mono-tabular text-xl font-bold text-[#00F0FF]">
                  {spotlightScore}
                </p>
              </div>
              <div className="flex items-center gap-3 min-w-0">
                {runnerUpTeam?.playerPhotoUrl ? (
                  <button
                    type="button"
                    onClick={() =>
                      runnerUpTeam?.playerPhotoUrl &&
                      openZoom(
                        runnerUpTeam.playerPhotoUrl,
                        `Runner-Up · ${runnerUpTeam.playerName} (${runnerUpTeam.clubName})`,
                      )
                    }
                    className="shrink-0 cursor-pointer"
                  >
                    <img
                      src={runnerUpTeam.playerPhotoUrl}
                      alt={runnerUpTeam.playerName}
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 rounded-full object-cover border border-[#00F0FF]/40 bg-[#050811]"
                    />
                  </button>
                ) : runnerUpTeam ? (
                  <ClubCrest team={runnerUpTeam} size="sm" />
                ) : null}
                <div className="min-w-0">
                  <p className="text-xs text-slate-400">Runner-Up</p>
                  <p className="mt-0.5 text-base font-semibold text-white truncate">
                    {runnerUpTeam ? runnerUpTeam.clubName : 'TBD'}
                  </p>
                  {runnerUpTeam && (
                    <p className="text-xs text-slate-400 truncate">{runnerUpTeam.playerName}</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#F5B700]/[0.07] border border-[#F5B700]/25 p-4 flex items-start gap-3">
            <Gift className="h-5 w-5 text-[#F5B700] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              <strong className="text-[#F5B700]">Season 2 Champion Gift:</strong>{' '}
              {snapshot.settings.giftNote}
            </div>
          </div>
        </div>
      </section>

      {/* Permanent Hall of Fame Archive */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-white">Permanent Hall of Fame</h2>
        {snapshot.hallOfFame.length === 0 ? (
          <div className="glass-panel rounded-xl border border-white/[0.08] p-8 text-center text-sm text-slate-400">
            No archived seasons yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {snapshot.hallOfFame.map((entry) => {
              // Automatic fallback to live team photos if a Hall of Fame entry lacks stored photos
              const champMatch = findMatchingTeam(snapshot.teams, entry.clubName, entry.playerName);
              const runnerMatch = findMatchingTeam(
                snapshot.teams,
                entry.runnerUpClub,
                entry.runnerUpPlayer,
              );

              const champPlayerPhoto = entry.photoUrl || champMatch?.playerPhotoUrl || '';
              const champClubPhoto = entry.clubPhotoUrl || champMatch?.clubPhotoUrl || '';
              const runnerPlayerPhoto =
                entry.runnerUpPhotoUrl || runnerMatch?.playerPhotoUrl || '';
              const runnerClubPhoto =
                entry.runnerUpClubPhotoUrl || runnerMatch?.clubPhotoUrl || '';

              return (
                <article
                  key={entry.id}
                  className="glass-panel rounded-2xl border border-white/[0.08] hover:border-[#F5B700]/30 transition-colors p-5 sm:p-6 space-y-5"
                >
                  {/* Header row: Season + Scoreline */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.07]">
                    <span className="text-xs font-semibold text-[#F5B700] flex items-center gap-1.5">
                      <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {entry.seasonLabel}
                    </span>
                    {entry.scoreline && (
                      <span className="font-mono-tabular text-xs font-semibold text-[#00F0FF] whitespace-nowrap">
                        {entry.scoreline}
                      </span>
                    )}
                  </div>

                  {/* Champion Block */}
                  <div className="flex items-center gap-4">
                    <div className="relative shrink-0">
                      {champPlayerPhoto ? (
                        <button
                          type="button"
                          onClick={() =>
                            openZoom(
                              champPlayerPhoto,
                              `Champion · ${entry.playerName} (${entry.clubName})`,
                            )
                          }
                          className="block h-20 w-20 rounded-xl overflow-hidden border-2 border-[#F5B700]/70 bg-[#050811] cursor-pointer"
                        >
                          <img
                            src={champPlayerPhoto}
                            alt={`${entry.playerName} champion`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover hover:scale-105 transition-transform"
                          />
                        </button>
                      ) : (
                        <div className="h-20 w-20 rounded-xl bg-gradient-to-br from-[#F5B700]/20 via-[#0B1120] to-[#00F0FF]/10 border border-[#F5B700]/30 flex items-center justify-center">
                          <Trophy className="h-8 w-8 text-[#F5B700]/85" aria-hidden="true" />
                        </div>
                      )}
                      {champClubPhoto && (
                        <button
                          type="button"
                          onClick={() =>
                            openZoom(champClubPhoto, `${entry.clubName} Crest`)
                          }
                          className="absolute -bottom-2 -right-2 h-8 w-8 rounded-lg overflow-hidden border border-[#F5B700]/80 bg-[#050811] shadow-md cursor-pointer"
                          title={`${entry.clubName} logo`}
                        >
                          <img
                            src={champClubPhoto}
                            alt={`${entry.clubName} logo`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-[11px] font-medium text-[#F5B700]">Champion</p>
                      <h3 className="font-display text-2xl font-bold text-white truncate">
                        {entry.clubName}
                      </h3>
                      <p className="text-xs text-slate-300 truncate">
                        Manager: {entry.playerName}
                      </p>
                    </div>
                  </div>

                  {/* Runner-Up Block */}
                  {entry.runnerUpClub && (
                    <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          {runnerPlayerPhoto ? (
                            <button
                              type="button"
                              onClick={() =>
                                openZoom(
                                  runnerPlayerPhoto,
                                  `Runner-Up · ${entry.runnerUpPlayer} (${entry.runnerUpClub})`,
                                )
                              }
                              className="block h-12 w-12 rounded-xl overflow-hidden border border-[#00F0FF]/45 bg-[#050811] cursor-pointer"
                            >
                              <img
                                src={runnerPlayerPhoto}
                                alt={`${entry.runnerUpPlayer} runner-up`}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover hover:scale-105 transition-transform"
                              />
                            </button>
                          ) : (
                            <div className="h-12 w-12 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-xs font-display font-bold text-slate-400">
                              2nd
                            </div>
                          )}
                          {runnerClubPhoto && (
                            <button
                              type="button"
                              onClick={() =>
                                openZoom(runnerClubPhoto, `${entry.runnerUpClub} Crest`)
                              }
                              className="absolute -bottom-1.5 -right-1.5 h-6 w-6 rounded-md overflow-hidden border border-[#00F0FF]/60 bg-[#050811] shadow cursor-pointer"
                              title={`${entry.runnerUpClub} logo`}
                            >
                              <img
                                src={runnerClubPhoto}
                                alt={`${entry.runnerUpClub} logo`}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            </button>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-slate-400">Runner-Up</p>
                          <p className="text-sm font-semibold text-slate-100 truncate">
                            {entry.runnerUpClub}
                          </p>
                          {entry.runnerUpPlayer && (
                            <p className="text-xs text-slate-400 truncate">
                              {entry.runnerUpPlayer}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {entry.notes && (
                    <p className="text-xs text-slate-400 leading-relaxed pt-1 border-t border-white/[0.05]">
                      {entry.notes}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
