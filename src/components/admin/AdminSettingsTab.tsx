import { useState } from 'react';
import { Settings2, UserPlus } from 'lucide-react';
import { apiTournamentRepository } from '../../services/repository';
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
  const [tournamentStatus, setTournamentStatus] = useState<TournamentStatus>(s.tournamentStatus);
  const [finalMatchId, setFinalMatchId] = useState(s.finalMatchId ?? '');
  const [startDate, setStartDate] = useState(s.startDate ?? '');
  const [adminName, setAdminName] = useState(s.adminName);
  const [giftNote, setGiftNote] = useState(s.giftNote);

  // Registration Portal Control
  const [regActive, setRegActive] = useState(Boolean(s.regActive));
  const [regSeasonTitle, setRegSeasonTitle] = useState(s.regSeasonTitle ?? s.seasonLabel);
  const [regStartLocal, setRegStartLocal] = useState(() => toDatetimeLocalValue(s.regStart));
  const [regEndLocal, setRegEndLocal] = useState(() => toDatetimeLocalValue(s.regEnd));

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
              <option value="KNOCKOUT">KNOCKOUT (SF + Final)</option>
              <option value="LEAGUE_ONLY">LEAGUE_ONLY (Hide Knockout)</option>
            </select>
          </label>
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
            <input
              value={finalMatchId}
              onChange={(e) => setFinalMatchId(e.target.value)}
              placeholder="e.g. FINAL"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular"
            />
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
        </div>
        <button
          disabled={busy}
          onClick={() =>
            void runAction(async () => {
              await apiTournamentRepository.updateSettings({
                tournamentName: tournamentName.trim(),
                seasonLabel: seasonLabel.trim(),
                championMode,
                tournamentStatus,
                finalMatchId: finalMatchId.trim() || '',
                startDate: startDate || null,
                adminName: adminName.trim(),
                giftNote,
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
    </div>
  );
}
