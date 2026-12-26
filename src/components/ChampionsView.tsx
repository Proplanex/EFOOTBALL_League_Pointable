import { Gift, Trophy } from 'lucide-react';
import { ClubCrest } from './ClubCrest';
import type { Team, TournamentSnapshot } from '../types/tournament';

interface ChampionsViewProps {
  snapshot: TournamentSnapshot;
  teamsById: Map<string, Team>;
}

const HOF_IMAGE = '/src/assets/images/hall_of_fame_champion_1798265465306.jpg';

export function ChampionsView({ snapshot, teamsById }: ChampionsViewProps) {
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

      {/* Champion Spotlight Card */}
      <section className="relative overflow-hidden rounded-2xl border border-[#F5B700]/35 bg-[#0B1120] grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-full bg-[#050811]">
          <img
            src={HOF_IMAGE}
            alt="Championship trophy in stadium tunnel"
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
                <ClubCrest team={championTeam} size="lg" />
                <div>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
                    {championTeam.clubName}
                  </h2>
                  <p className="text-sm text-slate-300">{championTeam.playerName}</p>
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
              <div>
                <p className="text-xs text-slate-400">Runner-Up</p>
                <p className="mt-1 text-base font-semibold text-white">
                  {runnerUpTeam ? runnerUpTeam.clubName : 'TBD'}
                </p>
                <p className="text-xs text-slate-400">
                  {runnerUpTeam ? runnerUpTeam.playerName : ''}
                </p>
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {snapshot.hallOfFame.map((entry) => (
              <article
                key={entry.id}
                className="glass-panel rounded-xl border border-white/[0.08] overflow-hidden flex flex-col sm:flex-row"
              >
                {entry.photoUrl ? (
                  <img
                    src={entry.photoUrl}
                    alt={`${entry.seasonLabel} champion`}
                    referrerPolicy="no-referrer"
                    className="h-44 sm:h-auto sm:w-36 object-cover shrink-0 bg-[#050811]"
                  />
                ) : (
                  <div className="h-28 sm:h-auto sm:w-32 shrink-0 bg-gradient-to-br from-[#F5B700]/15 via-[#0B1120] to-[#00F0FF]/10 flex items-center justify-center">
                    <Trophy className="h-9 w-9 text-[#F5B700]/80" aria-hidden="true" />
                  </div>
                )}
                <div className="p-5 flex-1 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                    <span className="text-[#F5B700] font-semibold">{entry.seasonLabel}</span>
                    {entry.scoreline && (
                      <span className="font-mono-tabular text-[#00F0FF]">{entry.scoreline}</span>
                    )}
                  </div>
                  <h3 className="font-display text-xl font-bold text-white">{entry.clubName}</h3>
                  <p className="text-xs text-slate-300">Manager: {entry.playerName}</p>
                  {entry.runnerUpClub && (
                    <p className="text-xs text-slate-400">
                      Runner-Up: {entry.runnerUpClub} ({entry.runnerUpPlayer})
                    </p>
                  )}
                  {entry.notes && (
                    <p className="text-xs text-slate-400 leading-relaxed pt-1">{entry.notes}</p>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
