import { useState } from 'react';
import { Lock, LogIn, ShieldCheck } from 'lucide-react';
import { ClubCrest } from './ClubCrest';
import { MatchCard } from './MatchCard';
import { apiTournamentRepository } from '../services/repository';
import { getDhakaDateString } from '../lib/dhakaTime';
import type { Team, TournamentSnapshot, UserProfile } from '../types/tournament';

interface MyTeamViewProps {
  snapshot: TournamentSnapshot;
  teamsById: Map<string, Team>;
  profile: UserProfile | null;
  authLoading: boolean;
  onSignIn: () => Promise<void>;
  onRefresh: () => Promise<void>;
}

export function MyTeamView({
  snapshot,
  teamsById,
  profile,
  authLoading,
  onSignIn,
  onRefresh,
}: MyTeamViewProps) {
  const [claimTeamId, setClaimTeamId] = useState('');
  const [clubName, setClubName] = useState('');
  const [playerName, setPlayerName] = useState(profile?.displayName ?? '');
  const [efootballId, setEfootballId] = useState('');
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, { home: string; away: string }>>({});
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!profile) {
    return (
      <div className="glass-panel rounded-2xl border border-white/10 p-10 text-center max-w-lg mx-auto space-y-5">
        <div className="mx-auto h-12 w-12 rounded-xl bg-[#00F0FF]/10 border border-[#00F0FF]/30 flex items-center justify-center">
          <ShieldCheck className="h-6 w-6 text-[#00F0FF]" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-bold text-white">Player Dashboard</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Sign in to manage your club profile, view your standing, and submit locked match scores
            (0–99). Auth sessions stay strictly in memory and clear on logout or browser close.
          </p>
        </div>
        <button
          onClick={() => void onSignIn()}
          disabled={authLoading}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#00F0FF] px-6 py-3 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] transition-colors disabled:opacity-60 cursor-pointer"
        >
          <LogIn className="h-4 w-4" aria-hidden="true" />
          {authLoading ? 'Signing in...' : 'Sign In'}
        </button>
      </div>
    );
  }

  const myTeam =
    snapshot.teams.find(
      (t) =>
        t.ownerUserId === profile.uid ||
        (profile.linkedTeamId !== null && t.teamId === profile.linkedTeamId),
    ) ?? null;
  const unclaimedTeams = snapshot.teams.filter((t) => !t.ownerUserId);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimTeamId) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiTournamentRepository.linkTeam({
        mode: 'claim',
        teamId: claimTeamId,
        efootballUserId: efootballId || undefined,
      });
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Club linked to your manager profile.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to link club.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clubName.trim() || !playerName.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiTournamentRepository.linkTeam({
        mode: 'create',
        clubName: clubName.trim(),
        playerName: playerName.trim(),
        efootballUserId: efootballId.trim(),
      });
      await onRefresh();
      setFeedback({ type: 'ok', text: 'New club created and linked to your profile.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create club.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitScore = async (matchId: string) => {
    const draft = scoreDrafts[matchId];
    const h = Number(draft?.home);
    const a = Number(draft?.away);
    if (
      draft === undefined ||
      draft.home === '' ||
      draft.away === '' ||
      !Number.isInteger(h) ||
      !Number.isInteger(a) ||
      h < 0 ||
      h > 99 ||
      a < 0 ||
      a > 99
    ) {
      setFeedback({ type: 'err', text: 'Enter whole-number scores between 0 and 99 for both teams.' });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      await apiTournamentRepository.submitScore(matchId, h, a);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: `Match ${matchId} score (${h}–${a}) submitted and permanently locked.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Score submission failed.' });
    } finally {
      setBusy(false);
    }
  };

  if (!myTeam) {
    return (
      <div className="space-y-6 max-w-2xl mx-auto">
        <header>
          <h1 className="font-display text-3xl font-bold text-white">Link Your Club</h1>
          <p className="text-sm text-slate-400 mt-1">
            Signed in as {profile.email} · Claim an open league club or register a new squad.
          </p>
        </header>

        {feedback && (
          <div
            className={`rounded-xl border p-3.5 text-sm ${
              feedback.type === 'ok'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <form
          onSubmit={handleClaim}
          className="glass-panel rounded-2xl border border-white/10 p-6 space-y-4"
        >
          <h2 className="font-display text-xl font-bold text-white">Claim an Unassigned Club</h2>
          <select
            value={claimTeamId}
            onChange={(e) => setClaimTeamId(e.target.value)}
            required
            className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-[#00F0FF]/60"
          >
            <option value="">Select club...</option>
            {unclaimedTeams.map((t) => (
              <option key={t.teamId} value={t.teamId}>
                {t.clubName} ({t.playerName})
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={busy || !claimTeamId}
            className="rounded-lg bg-[#00F0FF] px-5 py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] disabled:opacity-50 cursor-pointer"
          >
            Link Selected Club
          </button>
        </form>

        <form
          onSubmit={handleCreate}
          className="glass-panel rounded-2xl border border-white/10 p-6 space-y-4"
        >
          <h2 className="font-display text-xl font-bold text-white">Or Register a New Club</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={clubName}
              onChange={(e) => setClubName(e.target.value)}
              placeholder="Club Name"
              required
              className="rounded-lg bg-[#050811] border border-white/10 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]/60"
            />
            <input
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Player Name"
              required
              className="rounded-lg bg-[#050811] border border-white/10 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]/60"
            />
          </div>
          <input
            type="text"
            value={efootballId}
            onChange={(e) => setEfootballId(e.target.value)}
            placeholder="eFootball User ID (optional)"
            className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2.5 text-sm text-slate-100 font-mono-tabular placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]/60"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg border border-[#00F0FF]/40 bg-[#00F0FF]/10 px-5 py-2.5 text-sm font-semibold text-[#00F0FF] hover:bg-[#00F0FF]/20 disabled:opacity-50 cursor-pointer"
          >
            Register Club
          </button>
        </form>
      </div>
    );
  }

  const standing = snapshot.standings.find((s) => s.team.teamId === myTeam.teamId);
  const myMatches = snapshot.matches.filter(
    (m) => m.homeTeamId === myTeam.teamId || m.awayTeamId === myTeam.teamId,
  );
  const myLive = myMatches.filter((m) => m.matchStatus === 'Live');

  const today = snapshot.dhakaToday;
  const plusSeven = getDhakaDateString(new Date(), 7);
  const myUpcoming7 = myMatches.filter(
    (m) => m.matchStatus === 'Upcoming' && m.matchDate >= today && m.matchDate <= plusSeven,
  );
  const myCompleted = myMatches.filter((m) => m.matchStatus === 'Completed');

  return (
    <div className="space-y-8">
      {/* Team Profile Banner */}
      <section className="glass-panel rounded-2xl border border-[#00F0FF]/25 p-6 flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <ClubCrest team={myTeam} size="lg" />
          <div>
            <p className="text-xs text-[#00F0FF] font-mono-tabular">{myTeam.teamId}</p>
            <h1 className="font-display text-3xl font-bold text-white">{myTeam.clubName}</h1>
            <p className="text-sm text-slate-300">
              {myTeam.playerName}
              {myTeam.efootballUserId && (
                <span className="text-slate-400 font-mono-tabular"> · {myTeam.efootballUserId}</span>
              )}
            </p>
          </div>
        </div>

        {standing && (
          <div className="grid grid-cols-4 gap-4 text-center font-mono-tabular">
            <div>
              <div className="text-xs text-slate-400">POS</div>
              <div className="text-2xl font-bold text-[#F5B700]">#{standing.position}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">MP</div>
              <div className="text-2xl font-bold text-white">{standing.mp}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">GD</div>
              <div className="text-2xl font-bold text-slate-200">
                {standing.gd >= 0 ? `+${standing.gd}` : standing.gd}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">PTS</div>
              <div className="text-2xl font-bold text-[#00F0FF]">{standing.pts}</div>
            </div>
          </div>
        )}
      </section>

      {feedback && (
        <div
          className={`rounded-xl border p-3.5 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* MY LIVE MATCHES */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">My Live Matches</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Submitting a score permanently locks the match. Only admins can edit finalized scores.
          </p>
        </div>

        {myLive.length === 0 ? (
          <div className="glass-panel rounded-xl border border-white/[0.08] p-6 text-sm text-slate-400">
            No live matches assigned to {myTeam.clubName} right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myLive.map((m) => {
              const home = teamsById.get(m.homeTeamId);
              const away = teamsById.get(m.awayTeamId);
              const draft = scoreDrafts[m.matchId] ?? {
                home: m.homeScore !== null ? String(m.homeScore) : '',
                away: m.awayScore !== null ? String(m.awayScore) : '',
              };
              return (
                <div
                  key={m.matchId}
                  className="glass-panel rounded-xl border border-[#00F0FF]/45 p-5 space-y-4"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-tabular text-slate-300">
                      {m.matchId} · {m.matchDate} {m.matchTime}
                    </span>
                    <span className="flex items-center gap-1.5 text-[#00F0FF] font-semibold">
                      <span className="h-2 w-2 rounded-full bg-[#00F0FF] animate-pulse" aria-hidden="true" />
                      Live
                    </span>
                  </div>

                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                    <div className="space-y-1.5">
                      <p className="text-xs text-slate-300 font-semibold truncate">
                        {home?.clubName}
                      </p>
                      <input
                        type="number"
                        min={0}
                        max={99}
                        value={draft.home}
                        onChange={(e) =>
                          setScoreDrafts((prev) => ({
                            ...prev,
                            [m.matchId]: { ...draft, home: e.target.value },
                          }))
                        }
                        aria-label={`${home?.clubName} score`}
                        className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-center font-mono-tabular text-lg font-bold text-white focus:outline-none focus:border-[#00F0FF]"
                      />
                    </div>
                    <span className="text-slate-500 font-mono-tabular pt-5">–</span>
                    <div className="space-y-1.5">
                      <p className="text-xs text-slate-300 font-semibold truncate text-right">
                        {away?.clubName}
                      </p>
                      <input
                        type="number"
                        min={0}
                        max={99}
                        value={draft.away}
                        onChange={(e) =>
                          setScoreDrafts((prev) => ({
                            ...prev,
                            [m.matchId]: { ...draft, away: e.target.value },
                          }))
                        }
                        aria-label={`${away?.clubName} score`}
                        className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-center font-mono-tabular text-lg font-bold text-white focus:outline-none focus:border-[#00F0FF]"
                      />
                    </div>
                  </div>

                  <button
                    onClick={() => void handleSubmitScore(m.matchId)}
                    disabled={busy || m.isLocked}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#00F0FF] py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] disabled:opacity-50 cursor-pointer"
                  >
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    Submit &amp; Lock Final Score
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Upcoming 7 Days & Completed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold text-white">Upcoming (Next 7 Days)</h2>
          {myUpcoming7.length === 0 ? (
            <div className="glass-panel rounded-xl border border-white/[0.08] p-6 text-sm text-slate-400">
              No fixtures scheduled in the next 7 days.
            </div>
          ) : (
            myUpcoming7.map((m) => (
              <MatchCard key={m.matchId} match={m} teamsById={teamsById} compact />
            ))
          )}
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold text-white">Completed History</h2>
          {myCompleted.length === 0 ? (
            <div className="glass-panel rounded-xl border border-white/[0.08] p-6 text-sm text-slate-400">
              No completed matches yet.
            </div>
          ) : (
            myCompleted.map((m) => (
              <MatchCard key={m.matchId} match={m} teamsById={teamsById} compact />
            ))
          )}
        </section>
      </div>
    </div>
  );
}
