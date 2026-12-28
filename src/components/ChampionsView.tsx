import { Crown, Trophy } from 'lucide-react';
import { ClubCrest } from './ClubCrest';
import { SmartFaceImage } from './SmartFaceImage';
import { usePhotoZoom } from './PhotoZoom';
import { getTournamentModeLabel } from '../lib/tournamentMath';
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
  const isFinalDone = Boolean(
    (mode === 'KNOCKOUT' || mode === 'GROUP_KNOCKOUT') &&
      finalMatch &&
      finalMatch.matchStatus === 'Completed' &&
      finalMatch.homeScore !== null &&
      finalMatch.awayScore !== null &&
      finalMatch.homeScore !== finalMatch.awayScore,
  );

  const hasCurrentSeasonResults = snapshot.matches.some((m) => m.matchStatus === 'Completed');
  const isLeagueSeasonDone = Boolean(
    mode === 'LEAGUE_ONLY' &&
      snapshot.settings.tournamentStatus === 'COMPLETED' &&
      hasCurrentSeasonResults &&
      snapshot.standings[0],
  );
  const latestArchived = snapshot.hallOfFame[0] ?? null;

  // Decide Spotlight Banner content:
  // 1) If current season has a crowned champion (completed Final or completed League) -> show current Champion.
  // 2) Otherwise (before the next tournament starts or while TBD) -> show the Last Tournament Winner & Runner-Up as Champion!
  const showCurrentChampion = isFinalDone || isLeagueSeasonDone;

  let bannerBadge = 'Reigning Champion';
  let champClub = '';
  let champPlayer = '';
  let champPlayerPhoto = '';
  let champClubPhoto = '';
  let champFallbackTeam: Team | null = null;
  let runnerClub = '';
  let runnerPlayer = '';
  let runnerPlayerPhoto = '';
  let runnerClubPhoto = '';
  let runnerFallbackTeam: Team | null = null;
  let spotlightScore = '';
  let spotlightNotes = '';

  if (showCurrentChampion) {
    if (isFinalDone && finalMatch) {
      const homeWon = (finalMatch.homeScore ?? 0) > (finalMatch.awayScore ?? 0);
      const champTeam = teamsById.get(homeWon ? finalMatch.homeTeamId : finalMatch.awayTeamId) ?? null;
      const runnerTeam = teamsById.get(homeWon ? finalMatch.awayTeamId : finalMatch.homeTeamId) ?? null;
      bannerBadge = `${snapshot.settings.seasonLabel} Champion`;
      champClub = champTeam?.clubName ?? '';
      champPlayer = champTeam?.playerName ?? '';
      champPlayerPhoto = champTeam?.playerPhotoUrl ?? '';
      champClubPhoto = champTeam?.clubPhotoUrl ?? '';
      champFallbackTeam = champTeam;
      runnerClub = runnerTeam?.clubName ?? '';
      runnerPlayer = runnerTeam?.playerName ?? '';
      runnerPlayerPhoto = runnerTeam?.playerPhotoUrl ?? '';
      runnerClubPhoto = runnerTeam?.clubPhotoUrl ?? '';
      runnerFallbackTeam = runnerTeam;
      spotlightScore = `${champClub} ${homeWon ? finalMatch.homeScore : finalMatch.awayScore} – ${homeWon ? finalMatch.awayScore : finalMatch.homeScore} ${runnerClub}`;
    } else if (snapshot.standings[0]) {
      const s1 = snapshot.standings[0];
      const s2 = snapshot.standings[1] ?? null;
      bannerBadge = `${snapshot.settings.seasonLabel} Champion`;
      champClub = s1.team.clubName;
      champPlayer = s1.team.playerName;
      champPlayerPhoto = s1.team.playerPhotoUrl;
      champClubPhoto = s1.team.clubPhotoUrl;
      champFallbackTeam = s1.team;
      runnerClub = s2?.team.clubName ?? '';
      runnerPlayer = s2?.team.playerName ?? '';
      runnerPlayerPhoto = s2?.team.playerPhotoUrl ?? '';
      runnerClubPhoto = s2?.team.clubPhotoUrl ?? '';
      runnerFallbackTeam = s2?.team ?? null;
      spotlightScore = `${s1.pts} PTS · GD ${s1.gd >= 0 ? '+' : ''}${s1.gd}`;
    }
  } else if (latestArchived) {
    const matchedChamp = findMatchingTeam(
      snapshot.teams,
      latestArchived.clubName,
      latestArchived.playerName,
    );
    const matchedRunner = findMatchingTeam(
      snapshot.teams,
      latestArchived.runnerUpClub,
      latestArchived.runnerUpPlayer,
    );
    bannerBadge = `Champion · ${latestArchived.seasonLabel}`;
    champClub = latestArchived.clubName;
    champPlayer = latestArchived.playerName;
    champPlayerPhoto = latestArchived.photoUrl || matchedChamp?.playerPhotoUrl || '';
    champClubPhoto = latestArchived.clubPhotoUrl || matchedChamp?.clubPhotoUrl || '';
    champFallbackTeam = matchedChamp ?? null;
    runnerClub = latestArchived.runnerUpClub;
    runnerPlayer = latestArchived.runnerUpPlayer;
    runnerPlayerPhoto = latestArchived.runnerUpPhotoUrl || matchedRunner?.playerPhotoUrl || '';
    runnerClubPhoto = latestArchived.runnerUpClubPhotoUrl || matchedRunner?.clubPhotoUrl || '';
    runnerFallbackTeam = matchedRunner ?? null;
    spotlightScore = latestArchived.scoreline;
    spotlightNotes = latestArchived.notes;
  }

  const showHeroBanner = Boolean(champClub);

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Champions &amp; Hall of Fame
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Mode: {getTournamentModeLabel(mode)} · Permanent Archive
          </p>
        </div>
      </header>

      {/* Champion & Runner-Up Banner (shows Last Tournament Winner until the next tournament crowns a new Champion) */}
      {showHeroBanner && (
        <section className="relative overflow-hidden rounded-2xl border border-[#F5B700]/45 bg-gradient-to-br from-[#1C1402] via-[#0B1120] to-[#081224] grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-[0_0_40px_-16px_rgba(245,183,0,0.4)]">
          {/* Left Hero Portrait */}
          <div className="lg:col-span-5 relative h-[340px] sm:h-[380px] lg:h-auto lg:min-h-[420px] bg-[#050811] overflow-hidden">
            {champPlayerPhoto ? (
              <SmartFaceImage
                src={champPlayerPhoto}
                alt={`${champClub} champion`}
                referrerPolicy="no-referrer"
                targetY={0.42}
                maxZoom={1.18}
                onClick={() =>
                  openZoom(champPlayerPhoto, `Champion · ${champPlayer} (${champClub})`)
                }
                className="absolute inset-0 h-full w-full object-cover cursor-pointer hover:scale-[1.02] transition-transform duration-300"
              />
            ) : (
              <img
                src={HOF_IMAGE}
                alt={`${champClub} champion`}
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover opacity-80"
              />
            )}
            <div
              className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-[#0B1120]/70 via-transparent to-transparent pointer-events-none"
              aria-hidden="true"
            />
            {champClubPhoto && (
              <button
                type="button"
                onClick={() => openZoom(champClubPhoto, `${champClub} Crest`)}
                className="absolute bottom-4 left-4 z-10 h-16 w-16 rounded-xl overflow-hidden border-2 border-[#F5B700]/80 bg-[#050811]/90 shadow-lg cursor-pointer"
                title={`${champClub} logo`}
              >
                <img
                  src={champClubPhoto}
                  alt={`${champClub} logo`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </button>
            )}
          </div>

          {/* Right Champion + Runner-Up Details */}
          <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F5B700]">
                <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{bannerBadge}</span>
              </div>

              <div className="flex items-center gap-4">
                {champClubPhoto ? (
                  <button
                    type="button"
                    onClick={() => openZoom(champClubPhoto, `${champClub} Crest`)}
                    className="h-14 w-14 rounded-xl overflow-hidden border border-[#F5B700]/60 bg-[#050811] shrink-0 cursor-pointer"
                  >
                    <img
                      src={champClubPhoto}
                      alt={`${champClub} crest`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ) : champFallbackTeam ? (
                  <ClubCrest team={champFallbackTeam} size="lg" />
                ) : (
                  <div className="h-14 w-14 rounded-xl bg-[#F5B700]/15 border border-[#F5B700]/40 flex items-center justify-center shrink-0">
                    <Trophy className="h-7 w-7 text-[#F5B700]" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="font-display text-3xl sm:text-4xl font-bold text-white truncate">
                    {champClub}
                  </h2>
                  <p className="text-sm text-slate-300 truncate">Manager: {champPlayer}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-white/[0.08] items-center">
                {spotlightScore && (
                  <div>
                    <p className="text-xs text-slate-400">Result</p>
                    <p className="mt-1 font-mono-tabular text-lg font-bold text-[#00F0FF]">
                      {spotlightScore}
                    </p>
                  </div>
                )}

                {runnerClub && (
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      {runnerPlayerPhoto ? (
                        <button
                          type="button"
                          onClick={() =>
                            openZoom(
                              runnerPlayerPhoto,
                              `Runner-Up · ${runnerPlayer} (${runnerClub})`,
                            )
                          }
                          className="block h-12 w-12 rounded-xl overflow-hidden border border-[#00F0FF]/50 bg-[#050811] cursor-pointer"
                        >
                          <SmartFaceImage
                            src={runnerPlayerPhoto}
                            alt={runnerPlayer}
                            referrerPolicy="no-referrer"
                            targetY={0.45}
                            maxZoom={1}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ) : runnerFallbackTeam ? (
                        <ClubCrest team={runnerFallbackTeam} size="sm" />
                      ) : (
                        <div className="h-12 w-12 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center text-xs font-display font-bold text-slate-400">
                          2nd
                        </div>
                      )}
                      {runnerClubPhoto && (
                        <button
                          type="button"
                          onClick={() => openZoom(runnerClubPhoto, `${runnerClub} Crest`)}
                          className="absolute -bottom-1.5 -right-1.5 h-6 w-6 rounded-md overflow-hidden border border-[#00F0FF]/70 bg-[#050811] cursor-pointer"
                          title={`${runnerClub} logo`}
                        >
                          <img
                            src={runnerClubPhoto}
                            alt={`${runnerClub} logo`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-slate-400">Runner-Up</p>
                      <p className="text-base font-semibold text-white truncate">{runnerClub}</p>
                      {runnerPlayer && (
                        <p className="text-xs text-slate-400 truncate">{runnerPlayer}</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {spotlightNotes && (
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed pt-3 border-t border-white/[0.06]">
                {spotlightNotes}
              </p>
            )}
          </div>
        </section>
      )}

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
              const champMatch = findMatchingTeam(snapshot.teams, entry.clubName, entry.playerName);
              const runnerMatch = findMatchingTeam(
                snapshot.teams,
                entry.runnerUpClub,
                entry.runnerUpPlayer,
              );

              const champPhoto = entry.photoUrl || champMatch?.playerPhotoUrl || '';
              const champLogo = entry.clubPhotoUrl || champMatch?.clubPhotoUrl || '';
              const runnerPhoto = entry.runnerUpPhotoUrl || runnerMatch?.playerPhotoUrl || '';
              const runnerLogo = entry.runnerUpClubPhotoUrl || runnerMatch?.clubPhotoUrl || '';

              return (
                <article
                  key={entry.id}
                  className="glass-panel rounded-2xl border border-white/[0.08] hover:border-[#F5B700]/30 transition-colors p-5 sm:p-6 space-y-5"
                >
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
                      {champPhoto ? (
                        <button
                          type="button"
                          onClick={() =>
                            openZoom(champPhoto, `Champion · ${entry.playerName} (${entry.clubName})`)
                          }
                          className="block h-20 w-20 rounded-xl overflow-hidden border-2 border-[#F5B700]/70 bg-[#050811] cursor-pointer"
                        >
                          <SmartFaceImage
                            src={champPhoto}
                            alt={`${entry.playerName} champion`}
                            referrerPolicy="no-referrer"
                            targetY={0.45}
                            maxZoom={1}
                            className="h-full w-full object-cover hover:scale-105 transition-transform"
                          />
                        </button>
                      ) : (
                        <div className="h-20 w-20 rounded-xl bg-gradient-to-br from-[#F5B700]/20 via-[#0B1120] to-[#00F0FF]/10 border border-[#F5B700]/30 flex items-center justify-center">
                          <Trophy className="h-8 w-8 text-[#F5B700]/85" aria-hidden="true" />
                        </div>
                      )}
                      {champLogo && (
                        <button
                          type="button"
                          onClick={() => openZoom(champLogo, `${entry.clubName} Crest`)}
                          className="absolute -bottom-2 -right-2 h-8 w-8 rounded-lg overflow-hidden border border-[#F5B700]/80 bg-[#050811] shadow-md cursor-pointer"
                          title={`${entry.clubName} logo`}
                        >
                          <img
                            src={champLogo}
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
                          {runnerPhoto ? (
                            <button
                              type="button"
                              onClick={() =>
                                openZoom(
                                  runnerPhoto,
                                  `Runner-Up · ${entry.runnerUpPlayer} (${entry.runnerUpClub})`,
                                )
                              }
                              className="block h-12 w-12 rounded-xl overflow-hidden border border-[#00F0FF]/45 bg-[#050811] cursor-pointer"
                            >
                              <SmartFaceImage
                                src={runnerPhoto}
                                alt={`${entry.runnerUpPlayer} runner-up`}
                                referrerPolicy="no-referrer"
                                targetY={0.45}
                                maxZoom={1}
                                className="h-full w-full object-cover hover:scale-105 transition-transform"
                              />
                            </button>
                          ) : (
                            <div className="h-12 w-12 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-xs font-display font-bold text-slate-400">
                              2nd
                            </div>
                          )}
                          {runnerLogo && (
                            <button
                              type="button"
                              onClick={() => openZoom(runnerLogo, `${entry.runnerUpClub} Crest`)}
                              className="absolute -bottom-1.5 -right-1.5 h-6 w-6 rounded-md overflow-hidden border border-[#00F0FF]/60 bg-[#050811] shadow cursor-pointer"
                              title={`${entry.runnerUpClub} logo`}
                            >
                              <img
                                src={runnerLogo}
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
