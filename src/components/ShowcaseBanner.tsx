import { useState } from 'react';
import { Crown, Flame, Swords, Trophy, X } from 'lucide-react';
import { ClubCrest } from './ClubCrest';
import { SmartFaceImage } from './SmartFaceImage';
import { usePhotoZoom } from './PhotoZoom';
import { computeGroupStandings } from '../lib/tournamentMath';
import type { MatchRecord, Team, TournamentSnapshot } from '../types/tournament';

interface ShowcaseBannerProps {
  snapshot: TournamentSnapshot;
  teamsById: Map<string, Team>;
}

function isMatchDone(m: MatchRecord | undefined): boolean {
  return Boolean(
    m &&
      m.matchStatus === 'Completed' &&
      m.homeScore !== null &&
      m.awayScore !== null,
  );
}

function getWinnerTeam(
  m: MatchRecord,
  teamsById: Map<string, Team>,
): Team | null {
  if (!isMatchDone(m)) return null;
  const h = m.homeScore ?? 0;
  const a = m.awayScore ?? 0;
  return teamsById.get(h >= a ? m.homeTeamId : m.awayTeamId) ?? null;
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

export function ShowcaseBanner({ snapshot, teamsById }: ShowcaseBannerProps) {
  const { openZoom } = usePhotoZoom();
  const [dismissedPopup, setDismissedPopup] = useState(false);

  const isLeagueOnly = snapshot.settings.championMode === 'LEAGUE_ONLY';
  const isGroupMode = snapshot.settings.championMode === 'GROUP_KNOCKOUT';
  const groupCount = snapshot.settings.groupCount ?? 2;
  const advancePerGroup = snapshot.settings.advancePerGroup ?? 2;
  const r16Matches = !isLeagueOnly
    ? snapshot.matches.filter((m) => m.stage === 'ROUND_OF_16')
    : [];
  const qfMatches = !isLeagueOnly
    ? snapshot.matches.filter((m) => m.stage === 'QUARTER_FINAL')
    : [];
  const sf1 = !isLeagueOnly ? snapshot.matches.find((m) => m.matchId === 'SF-1' || m.stage === 'SEMI_FINAL') : undefined;
  const sf2 = !isLeagueOnly
    ? snapshot.matches.find((m) => m.matchId === 'SF-2' || (m.stage === 'SEMI_FINAL' && m.matchId !== sf1?.matchId))
    : undefined;
  const finalMatch = !isLeagueOnly
    ? snapshot.matches.find((m) => m.stage === 'FINAL' || m.matchId === snapshot.settings.finalMatchId)
    : undefined;
  const leader = snapshot.standings[0] ?? null;
  const latestArchived = snapshot.hallOfFame[0] ?? null;
  const groupTables = isGroupMode
    ? computeGroupStandings(snapshot.teams, snapshot.matches, groupCount)
    : [];

  const finalDone = isMatchDone(finalMatch);
  const semisDone = isMatchDone(sf1) && isMatchDone(sf2);
  const leagueChampion =
    isLeagueOnly && snapshot.settings.tournamentStatus === 'COMPLETED' && leader && leader.mp > 0
      ? leader
      : null;

  const hasCurrentSeasonProgress =
    snapshot.matches.some((m) => m.matchStatus === 'Completed' || m.matchStatus === 'Live') ||
    Boolean(
      sf1 ||
        sf2 ||
        finalMatch ||
        snapshot.matches.some((m) => m.stage === 'ROUND_OF_16' || m.stage === 'QUARTER_FINAL'),
    );

  // STAGE 4: Crowned Champion (or Last Tournament Winner & Runner-Up before the next tournament starts)
  if (finalDone || leagueChampion || (!hasCurrentSeasonProgress && latestArchived)) {
    const isArchivedFallback = !finalDone && !leagueChampion && Boolean(latestArchived);
    const champTeam = finalDone && finalMatch
      ? getWinnerTeam(finalMatch, teamsById)
      : leagueChampion
        ? leagueChampion.team
        : latestArchived
          ? (findMatchingTeam(snapshot.teams, latestArchived.clubName, latestArchived.playerName) ?? null)
          : null;

    const runnerTeam = finalDone && finalMatch
      ? teamsById.get((finalMatch.homeScore ?? 0) >= (finalMatch.awayScore ?? 0) ? finalMatch.awayTeamId : finalMatch.homeTeamId) ?? null
      : leagueChampion
        ? (snapshot.standings[1]?.team ?? null)
        : latestArchived
          ? (findMatchingTeam(snapshot.teams, latestArchived.runnerUpClub, latestArchived.runnerUpPlayer) ?? null)
          : null;

    const champClub = isArchivedFallback
      ? (latestArchived?.clubName ?? 'Champion')
      : (champTeam?.clubName ?? latestArchived?.clubName ?? 'Champion');
    const champPlayer = isArchivedFallback
      ? (latestArchived?.playerName ?? '')
      : (champTeam?.playerName ?? latestArchived?.playerName ?? '');
    const champPlayerPhoto = isArchivedFallback
      ? (latestArchived?.photoUrl || champTeam?.playerPhotoUrl || '')
      : (champTeam?.playerPhotoUrl || latestArchived?.photoUrl || '');
    const champClubPhoto = isArchivedFallback
      ? (latestArchived?.clubPhotoUrl || champTeam?.clubPhotoUrl || '')
      : (champTeam?.clubPhotoUrl || latestArchived?.clubPhotoUrl || '');

    const runnerClub = isArchivedFallback
      ? (latestArchived?.runnerUpClub ?? '')
      : (runnerTeam?.clubName ?? '');
    const runnerPlayer = isArchivedFallback
      ? (latestArchived?.runnerUpPlayer ?? '')
      : (runnerTeam?.playerName ?? '');
    const runnerPlayerPhoto = isArchivedFallback
      ? (latestArchived?.runnerUpPhotoUrl || runnerTeam?.playerPhotoUrl || '')
      : (runnerTeam?.playerPhotoUrl || '');
    const runnerClubPhoto = isArchivedFallback
      ? (latestArchived?.runnerUpClubPhotoUrl || runnerTeam?.clubPhotoUrl || '')
      : (runnerTeam?.clubPhotoUrl || '');

    const scoreText =
      finalDone && finalMatch
        ? `${teamsById.get(finalMatch.homeTeamId)?.clubName ?? ''} ${finalMatch.homeScore} – ${finalMatch.awayScore} ${teamsById.get(finalMatch.awayTeamId)?.clubName ?? ''}`
        : leagueChampion
          ? `${leagueChampion.pts} PTS · GD ${leagueChampion.gd >= 0 ? '+' : ''}${leagueChampion.gd}`
          : latestArchived?.scoreline || 'Reigning Champion';

    const bannerLabel = isArchivedFallback
      ? `Reigning Champion · ${latestArchived?.seasonLabel ?? 'Last Season'}`
      : 'Tournament Champion';

    return (
      <>
        <section className="relative overflow-hidden rounded-2xl border border-[#F5B700]/60 bg-gradient-to-r from-[#261B02] via-[#13131A] to-[#0B1120] p-6 sm:p-7 shadow-[0_0_40px_-14px_rgba(245,183,0,0.45)] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-center gap-4 min-w-0">
              <div className="relative shrink-0">
                {champPlayerPhoto ? (
                  <button
                    type="button"
                    onClick={() => openZoom(champPlayerPhoto, `Champion · ${champPlayer} (${champClub})`)}
                    className="block h-16 w-16 sm:h-20 sm:w-20 rounded-xl overflow-hidden border-2 border-[#F5B700]/75 bg-[#050811] cursor-pointer"
                  >
                    <SmartFaceImage
                      src={champPlayerPhoto}
                      alt={champPlayer}
                      referrerPolicy="no-referrer"
                      targetY={0.45}
                      maxZoom={1}
                      className="h-full w-full object-cover hover:scale-105 transition-transform"
                    />
                  </button>
                ) : champTeam ? (
                  <button
                    type="button"
                    onClick={() => champClubPhoto && openZoom(champClubPhoto, `${champClub} Crest`)}
                    className={champClubPhoto ? 'cursor-pointer block' : 'block'}
                  >
                    <ClubCrest team={champTeam} size="lg" />
                  </button>
                ) : (
                  <div className="h-16 w-16 rounded-xl bg-[#F5B700]/15 border border-[#F5B700]/40 flex items-center justify-center">
                    <Crown className="h-8 w-8 text-[#F5B700]" aria-hidden="true" />
                  </div>
                )}
                {champClubPhoto && champPlayerPhoto && (
                  <button
                    type="button"
                    onClick={() => openZoom(champClubPhoto, `${champClub} Crest`)}
                    className="absolute -bottom-1.5 -right-1.5 h-7 w-7 rounded-md overflow-hidden border border-[#F5B700]/80 bg-[#050811] shadow cursor-pointer"
                    title={`${champClub} logo`}
                  >
                    <img src={champClubPhoto} alt={`${champClub} logo`} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                  </button>
                )}
              </div>

              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F5B700] flex items-center gap-1.5">
                  <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {bannerLabel}
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-bold text-white truncate">
                  {champClub}
                </h2>
                <p className="text-sm text-slate-300 truncate">Manager: {champPlayer}</p>
              </div>
            </div>

            <div className="flex flex-col sm:items-end gap-1 shrink-0">
              <p className="text-xs text-slate-400">Championship Result</p>
              <p className="font-mono-tabular text-base sm:text-lg font-bold text-[#F5B700] whitespace-nowrap">
                {scoreText}
              </p>
            </div>
          </div>

          {runnerClub && (
            <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative shrink-0">
                  {runnerPlayerPhoto ? (
                    <button
                      type="button"
                      onClick={() => openZoom(runnerPlayerPhoto, `Runner-Up · ${runnerPlayer} (${runnerClub})`)}
                      className="block h-11 w-11 rounded-lg overflow-hidden border border-[#00F0FF]/50 bg-[#050811] cursor-pointer"
                    >
                      <SmartFaceImage src={runnerPlayerPhoto} alt={runnerPlayer} referrerPolicy="no-referrer" targetY={0.45} maxZoom={1} className="h-full w-full object-cover" />
                    </button>
                  ) : (
                    <div className="h-11 w-11 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center text-[11px] font-display font-bold text-slate-400">
                      2nd
                    </div>
                  )}
                  {runnerClubPhoto && (
                    <button
                      type="button"
                      onClick={() => openZoom(runnerClubPhoto, `${runnerClub} Crest`)}
                      className="absolute -bottom-1 -right-1 h-5 w-5 rounded overflow-hidden border border-[#00F0FF]/70 bg-[#050811] cursor-pointer"
                      title={`${runnerClub} logo`}
                    >
                      <img src={runnerClubPhoto} alt={`${runnerClub} logo`} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                    </button>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400">Runner-Up</p>
                  <p className="text-sm font-semibold text-white truncate">
                    {runnerClub}
                    {runnerPlayer ? <span className="font-normal text-slate-300"> · {runnerPlayer}</span> : null}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Celebration Popup (only when current season final just finished) */}
        {!dismissedPopup && finalDone && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            onClick={() => setDismissedPopup(true)}
          >
            <div
              className="relative w-full max-w-sm rounded-2xl border-2 border-[#F5B700] bg-gradient-to-b from-[#1E1705] to-[#0B1120] p-7 text-center space-y-4 shadow-[0_0_50px_rgba(245,183,0,0.35)]"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => setDismissedPopup(true)}
                aria-label="Close champion popup"
                className="absolute top-3 right-3 h-8 w-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
              <p className="text-xs font-semibold tracking-wider text-[#F5B700]">
                Official Tournament Champion
              </p>
              <div className="flex justify-center">
                <div className="relative inline-block">
                  {champPlayerPhoto ? (
                    <button
                      type="button"
                      onClick={() => openZoom(champPlayerPhoto, `Champion · ${champPlayer} (${champClub})`)}
                      className="block h-28 w-28 sm:h-32 sm:w-32 rounded-2xl overflow-hidden border-2 border-[#F5B700] bg-[#050811] shadow-[0_0_28px_-6px_rgba(245,183,0,0.5)] cursor-pointer"
                    >
                      <SmartFaceImage
                        src={champPlayerPhoto}
                        alt={champPlayer || `${champClub} champion`}
                        referrerPolicy="no-referrer"
                        targetY={0.45}
                        maxZoom={1.15}
                        className="h-full w-full object-cover hover:scale-105 transition-transform"
                      />
                    </button>
                  ) : champTeam ? (
                    <ClubCrest team={champTeam} size="lg" />
                  ) : (
                    <Crown className="h-12 w-12 text-[#F5B700]" aria-hidden="true" />
                  )}
                  {champPlayerPhoto && (champClubPhoto || champTeam) && (
                    <div className="absolute -bottom-2 -right-2 h-10 w-10 rounded-lg overflow-hidden border-2 border-[#F5B700] bg-[#050811] shadow-lg flex items-center justify-center">
                      {champClubPhoto ? (
                        <img
                          src={champClubPhoto}
                          alt={`${champClub} logo`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : champTeam ? (
                        <ClubCrest team={champTeam} size="sm" />
                      ) : null}
                    </div>
                  )}
                </div>
              </div>
              <div>
                <h3 className="font-display text-3xl font-bold text-[#F5B700]">{champClub}</h3>
                <p className="text-sm text-slate-200 mt-0.5">{champPlayer}</p>
              </div>
              <div className="rounded-lg bg-[#050811]/70 border border-[#00F0FF]/30 px-4 py-2 font-mono-tabular text-sm text-[#00F0FF]">
                {scoreText}
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // STAGE 3: Grand Final Showdown Duel
  if (finalMatch || semisDone) {
    const home = finalMatch
      ? teamsById.get(finalMatch.homeTeamId)
      : sf1
        ? getWinnerTeam(sf1, teamsById)
        : null;
    const away = finalMatch
      ? teamsById.get(finalMatch.awayTeamId)
      : sf2
        ? getWinnerTeam(sf2, teamsById)
        : null;

    if (home && away) {
      return (
        <section className="glass-panel rounded-2xl border border-[#F5B700]/45 p-5 sm:p-7 space-y-5 shadow-[0_0_32px_-12px_rgba(245,183,0,0.3)]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#F5B700] flex items-center gap-1.5">
              <Flame className="h-4 w-4" aria-hidden="true" />
              Grand Final Showdown
            </span>
            <span className="font-mono-tabular text-slate-300">
              {finalMatch?.matchDate ?? 'Date TBD'} · {finalMatch?.matchStatus ?? 'Upcoming'}
            </span>
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <ClubCrest team={home} size="lg" />
              <div className="min-w-0">
                <p className="font-display text-xl sm:text-2xl font-bold text-white truncate">
                  {home.clubName}
                </p>
                <p className="text-xs text-slate-300 truncate">{home.playerName}</p>
              </div>
            </div>

            <div className="text-center px-2">
              <Trophy className="h-5 w-5 text-[#F5B700] mx-auto mb-1" aria-hidden="true" />
              <p className="font-display text-xl font-bold text-[#F5B700]">VS</p>
            </div>

            <div className="flex items-center justify-end gap-3 min-w-0 text-right">
              <div className="min-w-0">
                <p className="font-display text-xl sm:text-2xl font-bold text-white truncate">
                  {away.clubName}
                </p>
                <p className="text-xs text-slate-300 truncate">{away.playerName}</p>
              </div>
              <ClubCrest team={away} size="lg" />
            </div>
          </div>
        </section>
      );
    }
  }

  // STAGE 2: Semi-Final Schedule Card
  if (sf1 || sf2) {
    const renderSf = (label: string, m: MatchRecord | undefined) => {
      if (!m) return null;
      const home = teamsById.get(m.homeTeamId);
      const away = teamsById.get(m.awayTeamId);
      if (!home || !away) return null;
      const done = isMatchDone(m);

      return (
        <div className="rounded-xl bg-[#050811]/70 border border-[#00F0FF]/25 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-mono-tabular">
            <span className="text-[#00F0FF] font-semibold">{label}</span>
            <span className="text-slate-400">
              {m.matchDate} · {m.matchStatus}
            </span>
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <ClubCrest team={home} size="sm" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">{home.clubName}</p>
                <p className="text-[11px] text-slate-400 truncate">{home.playerName}</p>
              </div>
            </div>
            <div className="font-mono-tabular text-xs font-bold text-[#F5B700] px-2">
              {done ? `${m.homeScore}–${m.awayScore}` : m.matchStatus === 'Live' ? 'LIVE' : 'VS'}
            </div>
            <div className="flex items-center justify-end gap-2 min-w-0 text-right">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">{away.clubName}</p>
                <p className="text-[11px] text-slate-400 truncate">{away.playerName}</p>
              </div>
              <ClubCrest team={away} size="sm" />
            </div>
          </div>
        </div>
      );
    };

    return (
      <section className="glass-panel rounded-2xl border border-[#00F0FF]/35 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#00F0FF] flex items-center gap-1.5">
            <Swords className="h-4 w-4" aria-hidden="true" />
            Knockout Stage · Semi-Finals
          </span>
          <span className="text-slate-400">Top 4 Qualified</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {renderSf('Semi-Final 1', sf1)}
          {renderSf('Semi-Final 2', sf2)}
        </div>
      </section>
    );
  }

  // STAGE 2B: World Cup Quarter-Finals or Round of 16 Card
  if (isGroupMode && (qfMatches.length > 0 || r16Matches.length > 0)) {
    const activeRoundLabel = qfMatches.length > 0 ? 'Quarter-Finals' : 'Round of 16';
    const roundMatches = (qfMatches.length > 0 ? qfMatches : r16Matches).slice(0, 4);
    return (
      <section className="glass-panel rounded-2xl border border-[#00F0FF]/35 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#00F0FF] flex items-center gap-1.5">
            <Swords className="h-4 w-4" aria-hidden="true" />
            World Cup Knockout · {activeRoundLabel}
          </span>
          <span className="text-slate-400 font-mono-tabular">
            {roundMatches.filter((m) => m.matchStatus === 'Completed').length}/{roundMatches.length} played
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {roundMatches.map((m) => {
            const home = teamsById.get(m.homeTeamId);
            const away = teamsById.get(m.awayTeamId);
            if (!home || !away) return null;
            const done = isMatchDone(m);
            return (
              <div
                key={m.matchId}
                className="rounded-xl bg-[#050811]/70 border border-[#00F0FF]/25 p-3.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {home.playerPhotoUrl ? (
                    <button
                      type="button"
                      onClick={() => openZoom(home.playerPhotoUrl, `${home.playerName} (${home.clubName})`)}
                      className="h-9 w-9 rounded-lg overflow-hidden border border-[#00F0FF]/45 bg-[#050811] shrink-0 cursor-pointer"
                    >
                      <SmartFaceImage
                        src={home.playerPhotoUrl}
                        alt={home.playerName}
                        referrerPolicy="no-referrer"
                        targetY={0.45}
                        maxZoom={1}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ) : (
                    <ClubCrest team={home} size="sm" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-white truncate">{home.clubName}</p>
                    <p className="text-[11px] text-slate-400 truncate">{home.playerName}</p>
                  </div>
                </div>
                <span className="font-mono-tabular text-xs font-bold text-[#F5B700] px-2 shrink-0">
                  {done ? `${m.homeScore}–${m.awayScore}` : m.matchStatus === 'Live' ? 'LIVE' : 'VS'}
                </span>
                <div className="flex items-center justify-end gap-2 min-w-0 flex-1 text-right">
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-white truncate">{away.clubName}</p>
                    <p className="text-[11px] text-slate-400 truncate">{away.playerName}</p>
                  </div>
                  {away.playerPhotoUrl ? (
                    <button
                      type="button"
                      onClick={() => openZoom(away.playerPhotoUrl, `${away.playerName} (${away.clubName})`)}
                      className="h-9 w-9 rounded-lg overflow-hidden border border-[#00F0FF]/45 bg-[#050811] shrink-0 cursor-pointer"
                    >
                      <SmartFaceImage
                        src={away.playerPhotoUrl}
                        alt={away.playerName}
                        referrerPolicy="no-referrer"
                        targetY={0.45}
                        maxZoom={1}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ) : (
                    <ClubCrest team={away} size="sm" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  // STAGE 1: Current Group Stage Leaders (World Cup) or League Leader Banner
  if (!hasCurrentSeasonProgress) return null;

  if (isGroupMode && groupTables.some((g) => g.standings.length > 0)) {
    return (
      <section className="glass-panel rounded-2xl border border-[#00F0FF]/35 p-5 sm:p-6 space-y-4 shadow-[0_0_28px_-14px_rgba(0,240,255,0.35)]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#00F0FF] flex items-center gap-1.5">
            <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
            World Cup Group Stage Leaders
          </span>
          <span className="font-mono-tabular text-slate-400">
            Top {advancePerGroup} per group advance
          </span>
        </div>

        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            groupTables.length >= 4 ? 'xl:grid-cols-4' : ''
          } gap-3`}
        >
          {groupTables.map((group) => {
            const top = group.standings[0];
            if (!top) return null;
            return (
              <div
                key={group.groupName}
                className="rounded-xl bg-[#050811]/75 border border-white/10 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative shrink-0">
                    {top.team.playerPhotoUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          openZoom(
                            top.team.playerPhotoUrl,
                            `Group ${group.groupName} #1 · ${top.team.playerName} (${top.team.clubName})`,
                          )
                        }
                        className="block h-11 w-11 rounded-xl overflow-hidden border border-[#00F0FF]/55 bg-[#050811] cursor-pointer"
                        title={`View ${top.team.playerName}`}
                      >
                        <SmartFaceImage
                          src={top.team.playerPhotoUrl}
                          alt={top.team.playerName}
                          referrerPolicy="no-referrer"
                          targetY={0.45}
                          maxZoom={1}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ) : (
                      <ClubCrest team={top.team} size="sm" />
                    )}
                    {top.team.playerPhotoUrl && top.team.clubPhotoUrl && (
                      <img
                        src={top.team.clubPhotoUrl}
                        alt={`${top.team.clubName} logo`}
                        referrerPolicy="no-referrer"
                        className="absolute -bottom-1 -right-1 h-4 w-4 rounded object-cover border border-[#050811] bg-[#050811] pointer-events-none"
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono-tabular text-[#00F0FF]">
                      Group {group.groupName} #1
                    </p>
                    <p className="text-sm font-bold text-white truncate">{top.team.clubName}</p>
                    <p className="text-[11px] text-slate-300 truncate">{top.team.playerName}</p>
                  </div>
                </div>
                <div className="text-right font-mono-tabular shrink-0">
                  <p className="text-base font-bold text-[#F5B700]">{top.pts} PTS</p>
                  <p className="text-[10px] text-slate-400">
                    GD {top.gd >= 0 ? `+${top.gd}` : top.gd}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  if (!leader) return null;

  return (
    <section className="glass-panel rounded-2xl border border-[#00F0FF]/35 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-5 shadow-[0_0_28px_-14px_rgba(0,240,255,0.35)]">
      <div className="flex items-center gap-4 min-w-0">
        <ClubCrest team={leader.team} size="lg" />
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#00F0FF]">
            Current League Leader · Position #1
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white truncate">
            {leader.team.clubName}
          </h2>
          <p className="text-sm text-slate-300 truncate">Manager: {leader.team.playerName}</p>
        </div>
      </div>

      <div className="flex items-center gap-5 shrink-0">
        <div className="text-right font-mono-tabular">
          <p className="text-xs text-slate-400">League Points</p>
          <p className="text-2xl sm:text-3xl font-bold text-[#00F0FF]">{leader.pts} PTS</p>
          <p className="text-xs text-slate-400">
            GD {leader.gd >= 0 ? `+${leader.gd}` : leader.gd} · MP {leader.mp}
          </p>
        </div>
        {leader.team.playerPhotoUrl && (
          <button
            onClick={() =>
              openZoom(leader.team.playerPhotoUrl, `${leader.team.playerName} (${leader.team.clubName})`)
            }
            className="cursor-pointer shrink-0"
          >
            <SmartFaceImage
              src={leader.team.playerPhotoUrl}
              alt={leader.team.playerName}
              referrerPolicy="no-referrer"
              targetY={0.45}
              maxZoom={1}
              className="h-16 w-16 rounded-xl object-cover border border-[#00F0FF]/50 bg-[#050811]"
            />
          </button>
        )}
      </div>
    </section>
  );
}
