import { useMemo, useState } from 'react';
import { AlertTriangle, CloudUpload, Settings2, Trash2, UserPlus } from 'lucide-react';
import { apiTournamentRepository, usingSupabaseBackend } from '../../services/repository';
import {
  countInlineBase64Photos,
  migrateInlinePhotosToStorage,
} from '../../services/supabaseRepository';
import { HallOfFameManager } from './HallOfFameManager';
import {
  fromDhakaDatetimeLocal,
  getRegistrationStatus,
  toDatetimeLocalValue,
} from '../../lib/registration';
import type { ChampionMode, TournamentSnapshot, TournamentStatus } from '../../types/tournament';

interface AdminSettingsTabProps {
  snapshot: TournamentSnapshot;
  busy: boolean;
  runAction: (fn: () => Promise<string>) => Promise<void>;
}

export function AdminSettingsTab({ snapshot, busy, runAction }: AdminSettingsTabProps) {
  const s = snapshot.settings;
  const regStatus = getRegistrationStatus(s);

  // Tournament Config
  const [tournamentName, setTournamentName] = useState(s.tournamentName);
  const [seasonLabel, setSeasonLabel] = useState(s.seasonLabel);
  const [championMode, setChampionMode] = useState<ChampionMode>(s.championMode);
  const [groupCount, setGroupCount] = useState<number>(s.groupCount ?? 2);
  const [advancePerGroup, setAdvancePerGroup] = useState<number>(s.advancePerGroup ?? 2);
  const [tournamentStatus, setTournamentStatus] = useState<TournamentStatus>(s.tournamentStatus);
  const [finalMatchId, setFinalMatchId] = useState(s.finalMatchId ?? '');
  const [startDate, setStartDate] = useState(s.startDate ?? '');
  const [adminName, setAdminName] = useState(s.adminName);
  const [giftNote, setGiftNote] = useState(s.giftNote);
  const [heroDescription, setHeroDescription] = useState(s.heroDescription ?? '');

  const wcQualifiers = groupCount * advancePerGroup;
  const wcPathPreview =
    wcQualifiers === 16
      ? 'Groups A–H → Round of 16 → Quarter-Finals → Semi-Finals → Final'
      : wcQualifiers === 8
        ? groupCount === 4
          ? 'Groups A–D → Quarter-Finals → Semi-Finals → Final'
          : 'Groups A–H → Quarter-Finals → Semi-Finals → Final'
        : wcQualifiers === 4
          ? groupCount === 2
            ? 'Groups A–B → Semi-Finals (A1vB2, B1vA2) → Final'
            : 'Groups A–D → Semi-Finals → Final'
          : 'Groups A–B → Grand Final (A1 vs B1)';

  // Registration Portal Control
  const [regActive, setRegActive] = useState(Boolean(s.regActive));
  const [regSeasonTitle, setRegSeasonTitle] = useState(s.regSeasonTitle ?? s.seasonLabel);
  const [regStartLocal, setRegStartLocal] = useState(() => toDatetimeLocalValue(s.regStart));
  const [regEndLocal, setRegEndLocal] = useState(() => toDatetimeLocalValue(s.regEnd));

  // New Season Reset Control
  const [archiveBeforeReset, setArchiveBeforeReset] = useState(true);
  const [clearMatches, setClearMatches] = useState(true);
  const [clearTeamUsers, setClearTeamUsers] = useState(true);
  const [clearTeams, setClearTeams] = useState(true);
  const [nextSeasonLabel, setNextSeasonLabel] = useState('');
  const [resetConfirmText, setResetConfirmText] = useState('');

  // Photo Storage Migration
  const [migrationProgress, setMigrationProgress] = useState<{ done: number; total: number } | null>(
    null,
  );
  const inlinePhotoCounts = useMemo(() => countInlineBase64Photos(snapshot), [snapshot]);

  return (
    <div className="space-y-6">
      {/* Tournament Configuration */}
      <section className="glass-panel rounded-2xl border border-white/10 p-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
          <Settings2 className="h-5 w-5 text-[#00F0FF]" aria-hidden="true" />
          Tournament Configuration
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
          <label className="space-y-1">
            <span className="text-slate-300">Tournament Name</span>
            <input
              value={tournamentName}
              onChange={(e) => setTournamentName(e.target.value)}
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Season Label</span>
            <input
              value={seasonLabel}
              onChange={(e) => setSeasonLabel(e.target.value)}
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Format</span>
            <select
              value={championMode}
              onChange={(e) => setChampionMode(e.target.value as ChampionMode)}
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
            >
              <option value="KNOCKOUT">KNOCKOUT (League + SF + Final)</option>
              <option value="GROUP_KNOCKOUT">WORLD CUP (Groups + Knockout)</option>
              <option value="LEAGUE_ONLY">LEAGUE_ONLY (Hide Knockout)</option>
            </select>
          </label>
          {championMode === 'GROUP_KNOCKOUT' && (
            <>
              <label className="space-y-1">
                <span className="text-[#00F0FF] font-medium">Number of Groups</span>
                <select
                  value={groupCount}
                  onChange={(e) => setGroupCount(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#050811] border border-[#00F0FF]/40 px-3 py-2 text-sm text-white"
                >
                  <option value={2}>2 Groups (A, B)</option>
                  <option value={4}>4 Groups (A, B, C, D)</option>
                  <option value={8}>8 Groups (A – H · Full World Cup)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#00F0FF] font-medium">Qualify Per Group</span>
                <select
                  value={advancePerGroup}
                  onChange={(e) => setAdvancePerGroup(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#050811] border border-[#00F0FF]/40 px-3 py-2 text-sm text-white"
                >
                  <option value={2}>Top 2 Advance (World Cup Classic)</option>
                  <option value={1}>Top 1 Only (Group Winner)</option>
                </select>
              </label>
            </>
          )}
          <label className="space-y-1">
            <span className="text-slate-300">Tournament Status</span>
            <select
              value={tournamentStatus}
              onChange={(e) => setTournamentStatus(e.target.value as TournamentStatus)}
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
            >
              <option value="REGISTRATION">REGISTRATION</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="COMPLETED">COMPLETED</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Final Match ID</span>
            <select
              value={snapshot.matches.some((m) => m.matchId === finalMatchId) ? finalMatchId : ''}
              onChange={(e) => setFinalMatchId(e.target.value)}
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular"
            >
              <option value="">None (Auto-detect Final)</option>
              {[...snapshot.matches]
                .sort((a, b) => {
                  const aFinal = a.stage === 'FINAL' ? 0 : 1;
                  const bFinal = b.stage === 'FINAL' ? 0 : 1;
                  return aFinal - bFinal || a.matchId.localeCompare(b.matchId);
                })
                .map((m) => (
                  <option key={m.matchId} value={m.matchId}>
                    {m.matchId} ({m.stage})
                  </option>
                ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Start Date</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular"
            />
          </label>
          <label className="space-y-1 sm:col-span-2 lg:col-span-1">
            <span className="text-slate-300">Admin Name</span>
            <input
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-slate-300">Champion Gift Note</span>
            <input
              value={giftNote}
              onChange={(e) => setGiftNote(e.target.value)}
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="space-y-1 sm:col-span-2 lg:col-span-3">
            <span className="text-slate-300">Banner Description (under headline)</span>
            <input
              value={heroDescription}
              onChange={(e) => setHeroDescription(e.target.value)}
              placeholder="Every club meets every opponent across fixtures with live standings and instant score updates."
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white placeholder:text-slate-500"
            />
          </label>
        </div>
        {championMode === 'GROUP_KNOCKOUT' && (
          <p className="text-xs rounded-lg bg-[#00F0FF]/[0.07] border border-[#00F0FF]/25 px-3.5 py-2.5 text-[#00F0FF]">
            World Cup Path: <span className="text-white font-medium">{wcPathPreview}</span>
          </p>
        )}
        <button
          disabled={busy}
          onClick={() =>
            void runAction(async () => {
              const validFinalId = snapshot.matches.some((m) => m.matchId === finalMatchId.trim())
                ? finalMatchId.trim()
                : '';
              const nextDesc = heroDescription.trim();
              const prevDesc = (s.heroDescription ?? '').trim();
              await apiTournamentRepository.updateSettings({
                tournamentName: tournamentName.trim(),
                seasonLabel: seasonLabel.trim(),
                championMode,
                groupCount: championMode === 'GROUP_KNOCKOUT' ? groupCount : undefined,
                advancePerGroup: championMode === 'GROUP_KNOCKOUT' ? advancePerGroup : undefined,
                tournamentStatus,
                finalMatchId: validFinalId,
                startDate: startDate || null,
                adminName: adminName.trim(),
                giftNote,
                heroDescription: nextDesc !== prevDesc ? nextDesc : undefined,
              });
              return 'Tournament configuration saved.';
            })
          }
          className="rounded-lg bg-[#00F0FF] px-5 py-2 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] disabled:opacity-50 cursor-pointer"
        >
          Save Tournament Settings
        </button>
      </section>

      {/* Registration Portal Control */}
      <section className="glass-panel rounded-2xl border border-[#F5B700]/30 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-[#F5B700] flex items-center gap-2">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
            Registration Portal Control
          </h2>
          <span
            className={`text-xs font-mono-tabular font-semibold ${
              regStatus.isOpen ? 'text-emerald-400' : 'text-slate-400'
            }`}
          >
            {regStatus.state} · {regStatus.label}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
          <label className="flex items-center gap-2.5 rounded-lg bg-[#050811] border border-white/15 px-3 py-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={regActive}
              onChange={(e) => setRegActive(e.target.checked)}
              className="accent-[#F5B700] h-4 w-4"
            />
            <span className="text-sm text-white font-medium">Enable Portal</span>
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Season Title</span>
            <input
              value={regSeasonTitle}
              onChange={(e) => setRegSeasonTitle(e.target.value)}
              placeholder="Season 3"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Opens At (Asia/Dhaka)</span>
            <input
              type="datetime-local"
              value={regStartLocal}
              onChange={(e) => setRegStartLocal(e.target.value)}
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Closes At (Asia/Dhaka)</span>
            <input
              type="datetime-local"
              value={regEndLocal}
              onChange={(e) => setRegEndLocal(e.target.value)}
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular"
            />
          </label>
        </div>

        <button
          disabled={busy}
          onClick={() =>
            void runAction(async () => {
              await apiTournamentRepository.updateSettings({
                regActive,
                regSeasonTitle: regSeasonTitle.trim() || seasonLabel,
                regStart: fromDhakaDatetimeLocal(regStartLocal),
                regEnd: fromDhakaDatetimeLocal(regEndLocal),
              });
              return regActive
                ? 'Registration portal schedule updated & enabled.'
                : 'Registration portal disabled.';
            })
          }
          className="rounded-lg bg-[#F5B700] px-5 py-2 text-sm font-semibold text-[#050811] hover:bg-[#FFC933] disabled:opacity-50 cursor-pointer"
        >
          Save Registration Window
        </button>
      </section>

      {/* Hall of Fame Photo & Archive Manager */}
      <HallOfFameManager snapshot={snapshot} busy={busy} runAction={runAction} />

      {/* Media Storage Migration (Supabase CDN) */}
      {usingSupabaseBackend && (
        <section className="glass-panel rounded-2xl border border-[#00F0FF]/25 p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                <CloudUpload className="h-5 w-5 text-[#00F0FF]" aria-hidden="true" />
                Move Existing Photos to Storage
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                Uploads any photos still stored inside database rows into the{' '}
                <span className="font-mono-tabular text-[#00F0FF]">pitchpulse-media</span> bucket
                (folders <span className="font-mono-tabular text-slate-200">players/</span>,{' '}
                <span className="font-mono-tabular text-slate-200">clubs/</span>, and{' '}
                <span className="font-mono-tabular text-slate-200">hof/</span> are created
                automatically) so images are served from Supabase CDN instead of burning database
                egress. Face-focus framing is preserved.
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#050811] px-3.5 py-2 text-right font-mono-tabular text-xs">
              {inlinePhotoCounts.total === 0 ? (
                <span className="text-emerald-400 font-semibold">All photos in Storage</span>
              ) : (
                <span className="text-[#F5B700] font-semibold">
                  {inlinePhotoCounts.total} database{' '}
                  {inlinePhotoCounts.total === 1 ? 'photo' : 'photos'} remaining
                </span>
              )}
              {inlinePhotoCounts.total > 0 && (
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Teams: {inlinePhotoCounts.teamPhotos} · HoF: {inlinePhotoCounts.hofPhotos}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy || inlinePhotoCounts.total === 0}
              onClick={() =>
                void runAction(async () => {
                  setMigrationProgress({ done: 0, total: inlinePhotoCounts.total });
                  try {
                    const res = await migrateInlinePhotosToStorage(snapshot, (done, total) => {
                      setMigrationProgress({ done, total });
                    });
                    if (res.failedItems.length > 0) {
                      return `Moved ${res.migratedPhotos} photos (${res.updatedTeams} teams, ${res.updatedHofEntries} HoF entries). Failed: ${res.failedItems.join('; ')}`;
                    }
                    return `Moved ${res.migratedPhotos} photos to pitchpulse-media (${res.updatedTeams} teams, ${res.updatedHofEntries} Hall of Fame entries).`;
                  } finally {
                    setMigrationProgress(null);
                  }
                })
              }
              className="inline-flex items-center gap-2 rounded-lg bg-[#00F0FF] px-5 py-2 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <CloudUpload className="h-4 w-4" aria-hidden="true" />
              {migrationProgress
                ? `Migrating ${migrationProgress.done} / ${migrationProgress.total}...`
                : 'Migrate Photos to Storage'}
            </button>
          </div>
        </section>
      )}

      {/* Danger Zone: Archive & Reset Season Data */}
      <section className="glass-panel rounded-2xl border border-rose-500/35 bg-rose-950/10 p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-rose-300 flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-rose-400" aria-hidden="true" />
            Finish Tournament &amp; Reset Season Data
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
            Clears finished tournament data from Supabase and the website so you can start a fresh
            season cleanly. Your <strong className="text-white">Admin UID &amp; PIN</strong>,{' '}
            <strong className="text-white">Rules</strong>, and{' '}
            <strong className="text-white">Hall of Fame archive</strong> are always kept safe.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex items-start gap-2.5 rounded-lg bg-[#050811]/80 border border-white/10 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={archiveBeforeReset}
              onChange={(e) => setArchiveBeforeReset(e.target.checked)}
              className="accent-[#F5B700] h-4 w-4 mt-0.5"
            />
            <span>
              <strong className="block text-white">Auto-save current Champion first</strong>
              <span className="text-slate-400">
                Archives winner, runner-up, and all 4 photos into Hall of Fame before clearing.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 rounded-lg bg-[#050811]/80 border border-white/10 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={clearMatches}
              onChange={(e) => setClearMatches(e.target.checked)}
              className="accent-rose-500 h-4 w-4 mt-0.5"
            />
            <span>
              <strong className="block text-white">Clear all match history</strong>
              <span className="text-slate-400">
                Deletes all league &amp; knockout matches ({snapshot.matches.length} records).
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 rounded-lg bg-[#050811]/80 border border-white/10 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={clearTeamUsers}
              onChange={(e) => setClearTeamUsers(e.target.checked)}
              className="accent-rose-500 h-4 w-4 mt-0.5"
            />
            <span>
              <strong className="block text-white">Clear player / team logins</strong>
              <span className="text-slate-400">
                Deletes all TEAM accounts &amp; sessions (keeps Admin accounts intact).
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 rounded-lg bg-[#050811]/80 border border-white/10 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={clearTeams}
              onChange={(e) => setClearTeams(e.target.checked)}
              className="accent-rose-500 h-4 w-4 mt-0.5"
            />
            <span>
              <strong className="block text-white">Clear registered clubs</strong>
              <span className="text-slate-400">
                Removes all clubs ({snapshot.teams.length} teams). Also clears matches if checked.
              </span>
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs pt-1">
          <label className="space-y-1">
            <span className="text-slate-300">Next Season Label (optional)</span>
            <input
              value={nextSeasonLabel}
              onChange={(e) => setNextSeasonLabel(e.target.value)}
              placeholder="e.g. Season 3"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-rose-200">
              Type <strong className="font-mono-tabular">RESET</strong> to confirm
            </span>
            <input
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder="RESET"
              className="w-full rounded-lg bg-[#050811] border border-rose-500/40 px-3 py-2 text-sm text-white font-mono-tabular focus:outline-none focus:border-rose-400"
            />
          </label>
        </div>

        <button
          disabled={
            busy ||
            resetConfirmText.trim().toUpperCase() !== 'RESET' ||
            (!clearMatches && !clearTeamUsers && !clearTeams)
          }
          onClick={() =>
            void runAction(async () => {
              const res = await apiTournamentRepository.resetSeason({
                archiveCurrentChampion: archiveBeforeReset,
                clearMatches,
                clearTeamUsers,
                clearTeams,
                nextSeasonLabel: nextSeasonLabel.trim() || undefined,
              });
              setResetConfirmText('');
              setNextSeasonLabel('');
              return `Season reset complete. Matches cleared: ${res.deletedMatches}, Team logins cleared: ${res.deletedTeamUsers}, Clubs cleared: ${res.deletedTeams}${res.archived ? ' · Champion archived to Hall of Fame.' : '.'}`;
            })
          }
          className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          Reset Season Data
        </button>
      </section>
    </div>
  );
}
