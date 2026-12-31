import { Lock, Swords, Trophy, Users } from 'lucide-react';
import { MatchCard } from './MatchCard';
import { ClubCrest } from './ClubCrest';
import { HeroSlideshow } from './HeroSlideshow';
import { ShowcaseBanner } from './ShowcaseBanner';
import { SmartFaceImage } from './SmartFaceImage';
import { usePhotoZoom } from './PhotoZoom';
import { formatDhakaDateLabel } from '../lib/dhakaTime';
import { getLeagueProgress } from '../lib/registration';
import { computeGroupStandings } from '../lib/tournamentMath';
import type { Team, TournamentSnapshot } from '../types/tournament';

interface HomeViewProps {
  snapshot: TournamentSnapshot;
  teamsById: Map<string, Team>;
  onNavigate: (tab: 'standings' | 'matches' | 'rules' | 'champions' | 'my-team' | 'register') => void;
  onOpenKnockout?: () => void;
}

export function HomeView({ snapshot, teamsById, onNavigate, onOpenKnockout }: HomeViewProps) {
  const { openZoom } = usePhotoZoom();
  const progress = getLeagueProgress(snapshot);
  const isLeagueOnly = snapshot.settings.championMode === 'LEAGUE_ONLY';
  const isGroupMode = snapshot.settings.championMode === 'GROUP_KNOCKOUT';
  const groupCount = snapshot.settings.groupCount ?? 2;
  const advancePerGroup = snapshot.settings.advancePerGroup ?? 2;
  const groupTables = isGroupMode
    ? computeGroupStandings(snapshot.teams, snapshot.matches, groupCount)
    : [];
  const hasAssignedGroups = groupTables.some((g) => g.standings.length > 0);
  const qualifierCount = groupCount * advancePerGroup;

  const todayMatches = snapshot.matches.filter((m) => m.matchDate === snapshot.dhakaToday);
  const liveMatches = snapshot.matches.filter((m) => m.matchStatus === 'Live');
  const promotedToday = [
    ...liveMatches,
    ...todayMatches.filter((m) => m.matchStatus !== 'Live'),
  ];
  const tomorrowMatches = snapshot.matches.filter((m) => m.matchDate === snapshot.dhakaTomorrow);
  const yesterdayResults = snapshot.matches.filter(
    (m) => m.matchDate === snapshot.dhakaYesterday && m.matchStatus === 'Completed',
  );

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Interactive Hero Slideshow */}
      <HeroSlideshow
        snapshot={snapshot}
        teamsById={teamsById}
        onNavigate={onNavigate}
        onOpenKnockout={onOpenKnockout}
      />

      {/* Dynamic 4-Stage Showcase Banner (Leader -> Semi-Finals -> Grand Final -> Crowned Champion) */}
      <ShowcaseBanner snapshot={snapshot} teamsById={teamsById} />

      {/* Full-Width KPI Strip */}
      <section
        aria-label="Tournament key metrics"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4"
      >
        <div className="glass-panel rounded-xl border border-white/[0.08] p-4">
          <p className="text-xs text-slate-400">Teams</p>
          <p className="mt-1.5 font-mono-tabular text-2xl sm:text-3xl font-bold text-white">
            {snapshot.kpis.totalTeams}
          </p>
        </div>
        <div className="glass-panel rounded-xl border border-white/[0.08] p-4">
          <p className="text-xs text-slate-400">Total Matches</p>
          <p className="mt-1.5 font-mono-tabular text-2xl sm:text-3xl font-bold text-white">
            {snapshot.kpis.totalMatches}
          </p>
        </div>
        <div className="glass-panel rounded-xl border border-white/[0.08] p-4">
          <p className="text-xs text-slate-400">Matches Played</p>
          <p className="mt-1.5 font-mono-tabular text-2xl sm:text-3xl font-bold text-[#00F0FF]">
            {snapshot.kpis.matchesPlayed}
          </p>
        </div>
        <div className="glass-panel rounded-xl border border-white/[0.08] p-4">
          <p className="text-xs text-slate-400">Total Goals</p>
          <p className="mt-1.5 font-mono-tabular text-2xl sm:text-3xl font-bold text-white">
            {snapshot.kpis.totalGoals}
          </p>
        </div>
        {isGroupMode ? (
          <button
            type="button"
            onClick={() => onNavigate('standings')}
            className="col-span-2 sm:col-span-1 glass-panel rounded-xl border border-[#F5B700]/30 p-4 flex items-center justify-between gap-3 text-left hover:border-[#F5B700]/60 transition-colors cursor-pointer"
          >
            <div className="min-w-0">
              <p className="text-xs text-[#F5B700] flex items-center gap-1">
                <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                World Cup Format
              </p>
              <p className="mt-1 font-semibold text-sm text-white truncate">
                {groupCount} Groups · Top {advancePerGroup}
              </p>
              <p className="text-xs text-slate-400 font-mono-tabular">
                {qualifierCount} advance to KO →
              </p>
            </div>
          </button>
        ) : (
          <div className="col-span-2 sm:col-span-1 glass-panel rounded-xl border border-[#F5B700]/30 p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-[#F5B700] flex items-center gap-1">
                <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Current Leader
              </p>
              <p className="mt-1 font-semibold text-sm text-white truncate">
                {snapshot.kpis.leader?.team.clubName ?? 'TBD'}
              </p>
              {snapshot.kpis.leader && (
                <p className="text-[11px] text-slate-300 truncate">
                  {snapshot.kpis.leader.team.playerName}
                </p>
              )}
              <p className="text-xs text-slate-400 font-mono-tabular">
                {snapshot.kpis.leader
                  ? `${snapshot.kpis.leader.pts} PTS · GD ${snapshot.kpis.leader.gd >= 0 ? '+' : ''}${snapshot.kpis.leader.gd}`
                  : 'No matches yet'}
              </p>
            </div>
            {snapshot.kpis.leader && (
              <button
                type="button"
                onClick={() => {
                  const leaderTeam = snapshot.kpis.leader?.team;
                  if (!leaderTeam) return;
                  if (leaderTeam.playerPhotoUrl) {
                    openZoom(
                      leaderTeam.playerPhotoUrl,
                      `${leaderTeam.playerName} (${leaderTeam.clubName})`,
                    );
                  } else if (leaderTeam.clubPhotoUrl) {
                    openZoom(leaderTeam.clubPhotoUrl, `${leaderTeam.clubName} Crest`);
                  }
                }}
                className="relative shrink-0 cursor-pointer"
              >
                {snapshot.kpis.leader.team.playerPhotoUrl ? (
                  <SmartFaceImage
                    src={snapshot.kpis.leader.team.playerPhotoUrl}
                    alt={snapshot.kpis.leader.team.playerName}
                    referrerPolicy="no-referrer"
                    targetY={0.45}
                    maxZoom={1}
                    className="h-11 w-11 rounded-xl object-cover border border-[#F5B700]/60 bg-[#050811]"
                  />
                ) : (
                  <ClubCrest team={snapshot.kpis.leader.team} size="sm" />
                )}
              </button>
            )}
          </div>
        )}
      </section>

      {/* World Cup Group Stage Standings Snapshot */}
      {isGroupMode && (
        <section aria-label="World Cup Group Standings" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Group Stage Tables
              </h2>
              <p className="text-xs text-slate-400 font-mono-tabular mt-0.5">
                {groupCount} Groups · Top {advancePerGroup} from each group qualify for Knockout ({qualifierCount} teams)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('standings')}
              className="text-xs font-medium text-[#00F0FF] hover:underline whitespace-nowrap cursor-pointer"
            >
              Full Group Tables →
            </button>
          </div>

          {!hasAssignedGroups ? (
            <div className="glass-panel rounded-xl border border-white/[0.08] p-6 text-sm text-slate-400">
              Clubs haven&apos;t been assigned to groups yet. Go to{' '}
              <strong className="text-white">Admin → Fixtures → World Cup Group Draw</strong> to
              draw teams into Groups A–{groupTables[groupTables.length - 1]?.groupName ?? 'B'}.
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 md:grid-cols-2 ${
                groupTables.length >= 8 ? 'xl:grid-cols-4' : ''
              } gap-4`}
            >
              {groupTables.map((group) => (
                <div
                  key={group.groupName}
                  className="glass-panel rounded-xl border border-white/10 overflow-hidden"
                >
                  <div className="px-4 py-2.5 bg-[#050811]/80 border-b border-white/[0.08] flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-[#00F0FF]">
                      Group {group.groupName}
                    </h3>
                    <span className="text-[11px] font-mono-tabular text-slate-400">
                      {group.matchesCompleted}/{group.matchesTotal} played
                    </span>
                  </div>

                  {group.standings.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500">No clubs in Group {group.groupName} yet.</div>
                  ) : (
                    <div className="divide-y divide-white/[0.05] text-xs">
                      <div className="grid grid-cols-[20px_1fr_28px_36px_34px] gap-2 px-3 py-1.5 text-[10px] font-mono-tabular text-slate-500 uppercase">
                        <span>#</span>
                        <span>Club</span>
                        <span className="text-right">MP</span>
                        <span className="text-right">GD</span>
                        <span className="text-right">PTS</span>
                      </div>
                      {group.standings.map((row) => {
                        const qualifies = row.position <= advancePerGroup;
                        return (
                          <div
                            key={row.team.teamId}
                            className={`grid grid-cols-[20px_1fr_28px_36px_34px] gap-2 items-center px-3 py-2 ${
                              qualifies ? 'bg-[#00F0FF]/[0.04]' : ''
                            }`}
                          >
                            <span
                              className={`font-mono-tabular font-bold ${
                                qualifies ? 'text-[#00F0FF]' : 'text-slate-500'
                              }`}
                            >
                              {row.position}
                            </span>
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="relative shrink-0">
                                {row.team.playerPhotoUrl ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openZoom(
                                        row.team.playerPhotoUrl,
                                        `${row.team.playerName} (${row.team.clubName})`,
                                      )
                                    }
                                    className="block h-8 w-8 rounded-full overflow-hidden border border-[#00F0FF]/45 bg-[#050811] cursor-pointer"
                                    title={`View ${row.team.playerName}`}
                                  >
                                    <SmartFaceImage
                                      src={row.team.playerPhotoUrl}
                                      alt={row.team.playerName}
                                      referrerPolicy="no-referrer"
                                      targetY={0.45}
                                      maxZoom={1}
                                      className="h-full w-full object-cover"
                                    />
                                  </button>
                                ) : (
                                  <ClubCrest team={row.team} size="sm" />
                                )}
                                {row.team.playerPhotoUrl && row.team.clubPhotoUrl && (
                                  <img
                                    src={row.team.clubPhotoUrl}
                                    alt={`${row.team.clubName} logo`}
                                    referrerPolicy="no-referrer"
                                    className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full object-cover border border-[#050811] bg-[#050811] pointer-events-none"
                                  />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-white truncate leading-tight">
                                  {row.team.clubName}
                                </p>
                                <p className="text-[11px] text-slate-400 truncate leading-tight">
                                  {row.team.playerName}
                                </p>
                              </div>
                            </div>
                            <span className="text-right font-mono-tabular text-slate-300">
                              {row.mp}
                            </span>
                            <span className="text-right font-mono-tabular text-slate-300">
                              {row.gd > 0 ? `+${row.gd}` : row.gd}
                            </span>
                            <span className="text-right font-mono-tabular font-bold text-[#F5B700]">
                              {row.pts}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Live & Today's Matches */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Live &amp; Today&apos;s Matches
            </h2>
            <p className="text-xs text-slate-400 font-mono-tabular mt-0.5">
              {formatDhakaDateLabel(snapshot.dhakaToday)} · {snapshot.kpis.liveCount} live now
            </p>
          </div>
          <button
            onClick={() => onNavigate('matches')}
            className="text-xs font-medium text-[#00F0FF] hover:underline whitespace-nowrap cursor-pointer"
          >
            All fixtures →
          </button>
        </div>

        {promotedToday.length === 0 ? (
          <div className="glass-panel rounded-xl border border-white/[0.08] p-8 text-center text-sm text-slate-400">
            No matches scheduled for today ({snapshot.dhakaToday}). Check Tomorrow&apos;s Fixtures
            below.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {promotedToday.map((match) => (
              <MatchCard key={match.matchId} match={match} teamsById={teamsById} />
            ))}
          </div>
        )}
      </section>

      {/* Tomorrow & Yesterday 2-Column Rhythm */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Tomorrow&apos;s Fixtures</h2>
            <p className="text-xs text-slate-400 font-mono-tabular mt-0.5">
              {formatDhakaDateLabel(snapshot.dhakaTomorrow)}
            </p>
          </div>
          {tomorrowMatches.length === 0 ? (
            <div className="glass-panel rounded-xl border border-white/[0.08] p-6 text-sm text-slate-400">
              No fixtures scheduled for tomorrow ({snapshot.dhakaTomorrow}).
            </div>
          ) : (
            <div className="space-y-3">
              {tomorrowMatches.map((match) => (
                <MatchCard key={match.matchId} match={match} teamsById={teamsById} compact />
              ))}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Yesterday&apos;s Results</h2>
            <p className="text-xs text-slate-400 font-mono-tabular mt-0.5">
              {formatDhakaDateLabel(snapshot.dhakaYesterday)}
            </p>
          </div>
          {yesterdayResults.length === 0 ? (
            <div className="glass-panel rounded-xl border border-white/[0.08] p-6 text-sm text-slate-400">
              No completed results recorded for yesterday ({snapshot.dhakaYesterday}).
            </div>
          ) : (
            <div className="space-y-3">
              {yesterdayResults.map((match) => (
                <MatchCard key={match.matchId} match={match} teamsById={teamsById} compact />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Knockout Stage Progress Gate (hidden when LEAGUE_ONLY) */}
      {!isLeagueOnly && (
        <section className="glass-panel rounded-2xl border border-[#F5B700]/25 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                <Swords className="h-5 w-5 text-[#F5B700]" aria-hidden="true" />
                {progress.isGroupMode ? 'World Cup Knockout Stage' : 'Knockout Stage'}
              </h2>
              <p className="text-xs font-mono-tabular text-slate-400">
                {progress.allCompleted
                  ? `UNLOCKED · ${progress.completed}/${progress.total} ${progress.stageLabel} completed`
                  : `LOCKED · ${progress.completed}/${progress.total} ${progress.stageLabel} completed`}
              </p>
            </div>
            <button
              onClick={() => (onOpenKnockout ? onOpenKnockout() : onNavigate('matches'))}
              className="text-xs font-semibold text-[#F5B700] hover:underline whitespace-nowrap cursor-pointer"
            >
              Open Knockout Bracket →
            </button>
          </div>

          <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                progress.allCompleted ? 'bg-[#F5B700]' : 'bg-[#00F0FF]'
              }`}
              style={{
                width: `${progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0}%`,
              }}
            />
          </div>

          {isGroupMode && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tabular">
              {[
                { label: `Groups (${groupCount})`, active: !progress.allCompleted, done: progress.allCompleted },
                ...(qualifierCount >= 16
                  ? [{ label: 'Round of 16', active: progress.r16Matches.length > 0 && !progress.r16Done, done: progress.r16Done }]
                  : []),
                ...(qualifierCount >= 8
                  ? [{ label: 'Quarter-Finals', active: progress.qfMatches.length > 0 && !progress.qfDone, done: progress.qfDone }]
                  : []),
                { label: 'Semi-Finals', active: Boolean(progress.sf1 || progress.sf2) && !progress.sfBothCompleted, done: progress.sfBothCompleted },
                { label: 'Grand Final', active: Boolean(progress.finalMatch) && progress.finalMatch?.matchStatus !== 'Completed', done: progress.finalMatch?.matchStatus === 'Completed' },
              ].map((step, i, arr) => (
                <div key={step.label} className="flex items-center gap-2">
                  <span
                    className={`rounded-md px-2.5 py-1 border ${
                      step.done
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : step.active
                          ? 'border-[#00F0FF]/50 bg-[#00F0FF]/10 text-[#00F0FF]'
                          : 'border-white/10 bg-white/[0.03] text-slate-400'
                    }`}
                  >
                    {step.label}
                  </span>
                  {i < arr.length - 1 && <span className="text-slate-600">→</span>}
                </div>
              ))}
            </div>
          )}

          {progress.r16Matches.length > 0 ||
          progress.qfMatches.length > 0 ||
          progress.sf1 ||
          progress.sf2 ||
          progress.finalMatch ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-1">
              {progress.finalMatch && (
                <MatchCard match={progress.finalMatch} teamsById={teamsById} compact />
              )}
              {progress.sf1 && (
                <MatchCard match={progress.sf1} teamsById={teamsById} compact />
              )}
              {progress.sf2 && (
                <MatchCard match={progress.sf2} teamsById={teamsById} compact />
              )}
              {!progress.sf1 &&
                !progress.sf2 &&
                progress.qfMatches.slice(0, 4).map((m) => (
                  <MatchCard key={m.matchId} match={m} teamsById={teamsById} compact />
                ))}
              {progress.qfMatches.length === 0 &&
                !progress.sf1 &&
                !progress.sf2 &&
                progress.r16Matches.slice(0, 4).map((m) => (
                  <MatchCard key={m.matchId} match={m} teamsById={teamsById} compact />
                ))}
            </div>
          ) : (
            <div className="rounded-xl bg-[#050811]/60 border border-white/[0.06] p-4 flex items-center gap-3 text-xs text-slate-400">
              <Lock className="h-4 w-4 text-[#F5B700] shrink-0" aria-hidden="true" />
              <span>
                {progress.allCompleted
                  ? progress.isGroupMode
                    ? 'All group matches are complete. Admin can now generate the Knockout bracket from the Admin Panel.'
                    : 'All league matches are complete. Admin can now generate Semi-Finals from the Admin Panel.'
                  : progress.isGroupMode
                    ? `Top ${progress.advancePerGroup} from each group advance once every group stage match is marked Completed.`
                    : 'Semi-Finals (Top 4) unlock automatically once every league fixture is marked Completed.'}
              </span>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
