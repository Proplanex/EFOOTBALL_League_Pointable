import { useState } from 'react';
import { Crown, Flame, Swords, Trophy, X } from 'lucide-react';
import { ClubCrest } from './ClubCrest';
import { usePhotoZoom } from './PhotoZoom';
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

export function ShowcaseBanner({ snapshot, teamsById }: ShowcaseBannerProps) {
  const { openZoom } = usePhotoZoom();
  const [dismissedPopup, setDismissedPopup] = useState(false);

  const isLeagueOnly = snapshot.settings.championMode === 'LEAGUE_ONLY';
  const sf1 = !isLeagueOnly ? snapshot.matches.find((m) => m.matchId === 'SF-1') : undefined;
  const sf2 = !isLeagueOnly ? snapshot.matches.find((m) => m.matchId === 'SF-2') : undefined;
  const finalMatch = !isLeagueOnly
    ? snapshot.matches.find((m) => m.stage === 'FINAL' || m.matchId === snapshot.settings.finalMatchId)
    : undefined;
  const leader = snapshot.standings[0] ?? null;
  const latestArchived = snapshot.hallOfFame[0] ?? null;

  const finalDone = isMatchDone(finalMatch);
  const semisDone = isMatchDone(sf1) && isMatchDone(sf2);
  const leagueChampion =
    isLeagueOnly && snapshot.settings.tournamentStatus === 'COMPLETED' ? leader : null;

  // STAGE 4: Crowned Champion (Knockout Final, League-Only Completed, or archived HoF between seasons)
  if (finalDone || leagueChampion || (!leader && !sf1 && !sf2 && !finalMatch && latestArchived)) {
    const champTeam = finalDone && finalMatch
      ? getWinnerTeam(finalMatch, teamsById)
      : leagueChampion
        ? leagueChampion.team
        : null;
    const champClub = champTeam?.clubName ?? latestArchived?.clubName ?? 'Champion';
    const champPlayer = champTeam?.playerName ?? latestArchived?.playerName ?? '';
    const champPhoto = champTeam?.playerPhotoUrl || latestArchived?.photoUrl || '';
    const scoreText =
      finalDone && finalMatch
        ? `${teamsById.get(finalMatch.homeTeamId)?.clubName ?? ''} ${finalMatch.homeScore} – ${finalMatch.awayScore} ${teamsById.get(finalMatch.awayTeamId)?.clubName ?? ''}`
        : leagueChampion
          ? `${leagueChampion.pts} PTS · GD ${leagueChampion.gd >= 0 ? '+' : ''}${leagueChampion.gd}`
          : latestArchived?.scoreline || 'Reigning Champion';

    return (
      <>
        <section className="relative overflow-hidden rounded-2xl border border-[#F5B700]/60 bg-gradient-to-r from-[#261B02] via-[#13131A] to-[#0B1120] p-6 sm:p-7 shadow-[0_0_40px_-14px_rgba(245,183,0,0.45)]">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-center gap-4 min-w-0">
              {champTeam ? (
                <button
                  onClick={() =>
                    champTeam.clubPhotoUrl && openZoom(champTeam.clubPhotoUrl, `${champClub} Crest`)
                  }
                  className="cursor-pointer shrink-0"
                >
                  <ClubCrest team={champTeam} size="lg" />
                </button>
              ) : (
                <div className="h-14 w-14 rounded-xl bg-[#F5B700]/15 border border-[#F5B700]/40 flex items-center justify-center shrink-0">
                  <Crown className="h-7 w-7 text-[#F5B700]" aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F5B700] flex items-center gap-1.5">
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  Tournament Champion
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-bold text-white truncate">
                  {champClub}
                </h2>
                <p className="text-sm text-slate-300 truncate">Manager: {champPlayer}</p>
              </div>
            </div>

            <div className="flex items-center gap-5 shrink-0">
              <div className="text-right">
                <p className="text-xs text-slate-400">Championship Result</p>
                <p className="font-mono-tabular text-base sm:text-lg font-bold text-[#F5B700]">
                  {scoreText}
                </p>
              </div>
              {champPhoto && (
                <button
                  onClick={() => openZoom(champPhoto, `${champPlayer} (${champClub})`)}
                  className="cursor-pointer shrink-0"
                >
                  <img
                    src={champPhoto}
                    alt={champPlayer}
                    referrerPolicy="no-referrer"
                    className="h-20 w-16 rounded-xl object-cover border-2 border-[#F5B700]/70 bg-[#050811]"
                  />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Celebration Popup (only when finalMatch completed recently and user hasn't dismissed) */}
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
                {champTeam ? (
                  <ClubCrest team={champTeam} size="lg" />
                ) : (
                  <Crown className="h-12 w-12 text-[#F5B700]" aria-hidden="true" />
                )}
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

  // STAGE 1: Default Current League Leader Banner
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
            <img
              src={leader.team.playerPhotoUrl}
              alt={leader.team.playerName}
              referrerPolicy="no-referrer"
              className="h-16 w-16 rounded-xl object-cover border border-[#00F0FF]/50 bg-[#050811]"
            />
          </button>
        )}
      </div>
    </section>
  );
}
