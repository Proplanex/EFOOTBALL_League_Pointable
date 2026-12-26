import { useState } from 'react';
import { Lock, LogIn, Plus, Trash2, Trophy } from 'lucide-react';
import { apiTournamentRepository } from '../services/repository';
import type {
  ChampionMode,
  MatchRecord,
  MatchStage,
  MatchStatus,
  Team,
  TournamentSnapshot,
  TournamentStatus,
  UserProfile,
} from '../types/tournament';

interface AdminViewProps {
  snapshot: TournamentSnapshot;
  teamsById: Map<string, Team>;
  profile: UserProfile | null;
  authLoading: boolean;
  onSignIn: () => Promise<void>;
  onRefresh: () => Promise<void>;
}

export function AdminView({
  snapshot,
  teamsById,
  profile,
  authLoading,
  onSignIn,
  onRefresh,
}: AdminViewProps) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Fixture Generator State
  const [legs, setLegs] = useState(2);
  const [startDate, setStartDate] = useState(snapshot.dhakaToday);
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 20);
    return d.toISOString().slice(0, 10);
  });
  const [matchesPerDay, setMatchesPerDay] = useState(4);
  const [replaceLeague, setReplaceLeague] = useState(false);

  // Single Fixture CRUD State
  const [editId, setEditId] = useState('');
  const [stage, setStage] = useState<MatchStage>('LEAGUE');
  const [roundNumber, setRoundNumber] = useState(1);
  const [matchDate, setMatchDate] = useState(snapshot.dhakaToday);
  const [matchTime, setMatchTime] = useState('21:00');
  const [homeTeamId, setHomeTeamId] = useState(snapshot.teams[0]?.teamId ?? '');
  const [awayTeamId, setAwayTeamId] = useState(snapshot.teams[1]?.teamId ?? '');
  const [homeScore, setHomeScore] = useState('');
  const [awayScore, setAwayScore] = useState('');
  const [matchStatus, setMatchStatus] = useState<MatchStatus>('Upcoming');

  // Knockout Date
  const [knockoutDate, setKnockoutDate] = useState(snapshot.dhakaTomorrow);

  // Settings
  const [championMode, setChampionMode] = useState<ChampionMode>(snapshot.settings.championMode);
  const [tournamentStatus, setTournamentStatus] = useState<TournamentStatus>(
    snapshot.settings.tournamentStatus,
  );
  const [giftNote, setGiftNote] = useState(snapshot.settings.giftNote);

  // Hall of Fame Form
  const [hofSeason, setHofSeason] = useState('Season 2');
  const [hofClub, setHofClub] = useState('');
  const [hofPlayer, setHofPlayer] = useState('');
  const [hofScore, setHofScore] = useState('');

  if (!profile) {
    return (
      <div className="glass-panel rounded-2xl border border-white/10 p-10 text-center max-w-lg mx-auto space-y-5">
        <div className="mx-auto h-12 w-12 rounded-xl bg-[#F5B700]/10 border border-[#F5B700]/30 flex items-center justify-center">
          <Lock className="h-6 w-6 text-[#F5B700]" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-bold text-white">Admin Panel</h1>
          <p className="text-sm text-slate-300">
            Authorized Tournament Admin authentication is required to manage fixtures, overrides,
            knockout generation, and Hall of Fame entries.
          </p>
        </div>
        <button
          onClick={() => void onSignIn()}
          disabled={authLoading}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F5B700] px-6 py-3 text-sm font-semibold text-[#050811] hover:bg-[#FFC933] transition-colors cursor-pointer"
        >
          <LogIn className="h-4 w-4" aria-hidden="true" />
          Admin Sign In
        </button>
      </div>
    );
  }

  if (profile.role !== 'admin') {
    return (
      <div className="glass-panel rounded-2xl border border-rose-500/30 p-10 text-center max-w-lg mx-auto space-y-3">
        <h1 className="font-display text-2xl font-bold text-white">Access Restricted</h1>
        <p className="text-sm text-slate-300">
          Your account ({profile.email}) is registered as a player. Only Tournament Admin accounts
          can access the Admin Panel.
        </p>
      </div>
    );
  }

  const runAction = async (fn: () => Promise<string>) => {
    setBusy(true);
    setFeedback(null);
    try {
      const msg = await fn();
      await onRefresh();
      setFeedback({ type: 'ok', text: msg });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    } finally {
      setBusy(false);
    }
  };

  const loadForEdit = (m: MatchRecord) => {
    setEditId(m.matchId);
    setStage(m.stage);
    setRoundNumber(m.roundNumber);
    setMatchDate(m.matchDate);
    setMatchTime(m.matchTime);
    setHomeTeamId(m.homeTeamId);
    setAwayTeamId(m.awayTeamId);
    setHomeScore(m.homeScore === null ? '' : String(m.homeScore));
    setAwayScore(m.awayScore === null ? '' : String(m.awayScore));
    setMatchStatus(m.matchStatus);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
          Admin Operations
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Tournament Admin: {profile.email} · All overrides update live clients immediately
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Single Fixture CRUD & Result Override */}
        <section className="glass-panel rounded-2xl border border-white/10 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-white">
              {editId ? `Override Match ${editId}` : 'Create Single Fixture'}
            </h2>
            {editId && (
              <button
                onClick={() => {
                  setEditId('');
                  setHomeScore('');
                  setAwayScore('');
                  setMatchStatus('Upcoming');
                }}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                New fixture
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400">Stage</span>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as MatchStage)}
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100"
              >
                <option value="LEAGUE">League</option>
                <option value="SEMI_FINAL">Semi-Final</option>
                <option value="FINAL">Grand Final</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Status</span>
              <select
                value={matchStatus}
                onChange={(e) => setMatchStatus(e.target.value as MatchStatus)}
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100"
              >
                <option value="Upcoming">Upcoming</option>
                <option value="Live">Live</option>
                <option value="Completed">Completed</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Date (YYYY-MM-DD)</span>
              <input
                type="date"
                value={matchDate}
                onChange={(e) => setMatchDate(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100 font-mono-tabular"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Time (BST)</span>
              <input
                type="time"
                value={matchTime}
                onChange={(e) => setMatchTime(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100 font-mono-tabular"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Home Team</span>
              <select
                value={homeTeamId}
                onChange={(e) => setHomeTeamId(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100"
              >
                {snapshot.teams.map((t) => (
                  <option key={t.teamId} value={t.teamId}>
                    {t.clubName}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Away Team</span>
              <select
                value={awayTeamId}
                onChange={(e) => setAwayTeamId(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100"
              >
                {snapshot.teams.map((t) => (
                  <option key={t.teamId} value={t.teamId}>
                    {t.clubName}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Home Score</span>
              <input
                type="number"
                min={0}
                max={99}
                value={homeScore}
                onChange={(e) => setHomeScore(e.target.value)}
                placeholder="—"
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100 font-mono-tabular"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Away Score</span>
              <input
                type="number"
                min={0}
                max={99}
                value={awayScore}
                onChange={(e) => setAwayScore(e.target.value)}
                placeholder="—"
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100 font-mono-tabular"
              />
            </label>
          </div>

          <button
            disabled={busy}
            onClick={() =>
              void runAction(async () => {
                await apiTournamentRepository.saveMatch({
                  matchId: editId || undefined,
                  stage,
                  roundNumber,
                  matchDate,
                  matchTime,
                  homeTeamId,
                  awayTeamId,
                  homeScore: homeScore === '' ? null : Number(homeScore),
                  awayScore: awayScore === '' ? null : Number(awayScore),
                  matchStatus,
                  isLocked: matchStatus === 'Completed',
                });
                const label = editId || 'New fixture';
                setEditId('');
                return `${label} saved successfully.`;
              })
            }
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#00F0FF] py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {editId ? 'Save Override' : 'Create Fixture'}
          </button>
        </section>

        {/* Auto Fixture Generator + Gated Knockouts */}
        <section className="space-y-6">
          <div className="glass-panel rounded-2xl border border-white/10 p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-white">Auto-Fixture Generator</h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400">Meetings / Opponent</span>
                <select
                  value={legs}
                  onChange={(e) => setLegs(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100"
                >
                  <option value={1}>1x Single Round-Robin</option>
                  <option value={2}>2x Double Round-Robin</option>
                  <option value={3}>3x Triple Round-Robin</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Matches / Day</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={matchesPerDay}
                  onChange={(e) => setMatchesPerDay(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100 font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Start Date</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100 font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">End Date</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100 font-mono-tabular"
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={replaceLeague}
                onChange={(e) => setReplaceLeague(e.target.checked)}
                className="accent-[#00F0FF]"
              />
              Replace existing league fixtures
            </label>
            <button
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  const res = await apiTournamentRepository.generateFixtures({
                    legs,
                    startDate,
                    endDate,
                    matchesPerDay,
                    replaceLeague,
                  });
                  return `Generated ${res.createdCount} league fixtures.`;
                })
              }
              className="w-full rounded-lg border border-[#00F0FF]/40 bg-[#00F0FF]/10 py-2.5 text-sm font-semibold text-[#00F0FF] hover:bg-[#00F0FF]/20 disabled:opacity-50 cursor-pointer"
            >
              Generate Fixtures
            </button>
          </div>

          <div className="glass-panel rounded-2xl border border-[#F5B700]/30 p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F5B700] flex items-center gap-2">
              <Trophy className="h-5 w-5" aria-hidden="true" />
              Gated Knockout Generators
            </h2>
            <label className="block space-y-1 text-xs">
              <span className="text-slate-400">Knockout Match Date</span>
              <input
                type="date"
                value={knockoutDate}
                onChange={(e) => setKnockoutDate(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100 font-mono-tabular"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    await apiTournamentRepository.generateSemiFinals(knockoutDate);
                    return 'Generated SF-1 (1st vs 4th) and SF-2 (2nd vs 3rd).';
                  })
                }
                className="rounded-lg bg-[#F5B700]/15 border border-[#F5B700]/40 py-2.5 text-xs font-semibold text-[#F5B700] hover:bg-[#F5B700]/25 cursor-pointer"
              >
                Generate Semi-Finals
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    await apiTournamentRepository.generateGrandFinal(knockoutDate);
                    return 'Grand Final created from Semi-Final winners.';
                  })
                }
                className="rounded-lg bg-[#F5B700] py-2.5 text-xs font-semibold text-[#050811] hover:bg-[#FFC933] cursor-pointer"
              >
                Generate Grand Final
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Tournament Settings & Hall of Fame Publisher */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="glass-panel rounded-2xl border border-white/10 p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-white">Tournament Settings</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400">Champion Mode</span>
              <select
                value={championMode}
                onChange={(e) => setChampionMode(e.target.value as ChampionMode)}
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100"
              >
                <option value="KNOCKOUT">Knockout (SF + Final)</option>
                <option value="LEAGUE_ONLY">League Only</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Status</span>
              <select
                value={tournamentStatus}
                onChange={(e) => setTournamentStatus(e.target.value as TournamentStatus)}
                className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100"
              >
                <option value="REGISTRATION">Registration</option>
                <option value="ACTIVE">Active</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </label>
          </div>
          <textarea
            value={giftNote}
            onChange={(e) => setGiftNote(e.target.value)}
            rows={2}
            className="w-full rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-xs text-slate-100"
          />
          <button
            disabled={busy}
            onClick={() =>
              void runAction(async () => {
                await apiTournamentRepository.updateSettings({
                  championMode,
                  tournamentStatus,
                  giftNote,
                });
                return 'Tournament settings updated.';
              })
            }
            className="rounded-lg bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
          >
            Save Settings
          </button>
        </section>

        <section className="glass-panel rounded-2xl border border-white/10 p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-white">Add Hall of Fame Entry</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <input
              value={hofSeason}
              onChange={(e) => setHofSeason(e.target.value)}
              placeholder="Season Label"
              className="rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100"
            />
            <input
              value={hofScore}
              onChange={(e) => setHofScore(e.target.value)}
              placeholder="Scoreline (e.g. 3 - 1)"
              className="rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100 font-mono-tabular"
            />
            <input
              value={hofClub}
              onChange={(e) => setHofClub(e.target.value)}
              placeholder="Champion Club"
              className="rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100"
            />
            <input
              value={hofPlayer}
              onChange={(e) => setHofPlayer(e.target.value)}
              placeholder="Player Name"
              className="rounded-lg bg-[#050811] border border-white/10 px-3 py-2 text-slate-100"
            />
          </div>
          <button
            disabled={busy || !hofClub.trim() || !hofPlayer.trim()}
            onClick={() =>
              void runAction(async () => {
                await apiTournamentRepository.addHallOfFame({
                  seasonLabel: hofSeason.trim(),
                  clubName: hofClub.trim(),
                  playerName: hofPlayer.trim(),
                  scoreline: hofScore.trim(),
                });
                setHofClub('');
                setHofPlayer('');
                setHofScore('');
                return 'Hall of Fame record published.';
              })
            }
            className="rounded-lg bg-[#F5B700]/20 border border-[#F5B700]/40 px-4 py-2 text-xs font-semibold text-[#F5B700] hover:bg-[#F5B700]/30 disabled:opacity-50 cursor-pointer"
          >
            Publish Champion
          </button>
        </section>
      </div>

      {/* Match Management Table */}
      <section className="glass-panel rounded-2xl border border-white/10 overflow-hidden">
        <div className="p-5 border-b border-white/[0.08]">
          <h2 className="font-display text-xl font-bold text-white">Quick Status &amp; Override Table</h2>
        </div>
        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full min-w-[680px] text-left text-xs border-collapse">
            <thead className="sticky top-0 bg-[#050811] text-slate-400 border-b border-white/[0.08]">
              <tr>
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Matchup</th>
                <th className="py-3 px-4">Score</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {snapshot.matches.map((m) => (
                <tr key={m.matchId} className="hover:bg-white/[0.03]">
                  <td className="py-2.5 px-4 font-mono-tabular text-slate-300">{m.matchId}</td>
                  <td className="py-2.5 px-4 font-mono-tabular text-slate-400">
                    {m.matchDate} {m.matchTime}
                  </td>
                  <td className="py-2.5 px-4 text-slate-100">
                    {teamsById.get(m.homeTeamId)?.clubName} vs {teamsById.get(m.awayTeamId)?.clubName}
                  </td>
                  <td className="py-2.5 px-4 font-mono-tabular text-slate-200">
                    {m.homeScore === null ? '—' : `${m.homeScore}–${m.awayScore}`}
                  </td>
                  <td className="py-2.5 px-4">
                    <span
                      className={
                        m.matchStatus === 'Live'
                          ? 'text-[#00F0FF] font-semibold'
                          : m.matchStatus === 'Completed'
                            ? 'text-emerald-400'
                            : 'text-slate-400'
                      }
                    >
                      {m.matchStatus}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right space-x-2 whitespace-nowrap">
                    <button
                      onClick={() => loadForEdit(m)}
                      className="text-[#00F0FF] hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      disabled={busy}
                      onClick={() =>
                        void runAction(async () => {
                          await apiTournamentRepository.deleteMatch(m.matchId);
                          return `Deleted ${m.matchId}.`;
                        })
                      }
                      aria-label={`Delete ${m.matchId}`}
                      className="text-rose-400 hover:text-rose-300 cursor-pointer align-middle"
                    >
                      <Trash2 className="h-3.5 w-3.5 inline" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
