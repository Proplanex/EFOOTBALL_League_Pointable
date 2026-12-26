import { useState } from 'react';
import { Archive, Pencil, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { apiTournamentRepository } from '../../services/repository';
import type { HallOfFameEntry, TournamentSnapshot } from '../../types/tournament';

interface HallOfFameManagerProps {
  snapshot: TournamentSnapshot;
  busy: boolean;
  runAction: (fn: () => Promise<string>) => Promise<void>;
}

interface PhotoSlotProps {
  label: string;
  accent: 'gold' | 'cyan';
  value: string;
  onChange: (dataUrl: string) => void;
  onError: (msg: string) => void;
}

function PhotoSlot({ label, accent, value, onChange, onError }: PhotoSlotProps) {
  const borderColor = accent === 'gold' ? 'border-[#F5B700]/40' : 'border-[#00F0FF]/40';

  const handlePick = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      onError(`${label} must be smaller than 1.5MB.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onChange(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="rounded-xl bg-[#050811]/70 border border-white/10 p-3 flex items-center gap-3">
      <div
        className={`relative h-14 w-14 rounded-lg border ${borderColor} bg-[#0B1120] overflow-hidden shrink-0 flex items-center justify-center text-[10px] text-slate-500`}
      >
        {value ? (
          <img src={value} alt={label} className="h-full w-full object-cover" />
        ) : (
          <Upload className="h-4 w-4 text-slate-500" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1.5 text-xs">
        <p className="text-slate-200 font-medium truncate">{label}</p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1 rounded bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20 cursor-pointer">
            Upload
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                handlePick(e.target.files?.[0]);
                e.currentTarget.value = '';
              }}
              className="hidden"
            />
          </label>
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="text-[11px] text-rose-300 hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function getCurrentSeasonSummary(snapshot: TournamentSnapshot) {
  const mode = snapshot.settings.championMode;
  const finalMatch = snapshot.matches.find((m) => m.stage === 'FINAL');
  const isFinalDone =
    (mode === 'KNOCKOUT' || mode === 'GROUP_KNOCKOUT') &&
    finalMatch &&
    finalMatch.matchStatus === 'Completed' &&
    finalMatch.homeScore !== null &&
    finalMatch.awayScore !== null &&
    finalMatch.homeScore !== finalMatch.awayScore;

  if (isFinalDone && finalMatch) {
    const homeWon = (finalMatch.homeScore ?? 0) > (finalMatch.awayScore ?? 0);
    const champId = homeWon ? finalMatch.homeTeamId : finalMatch.awayTeamId;
    const runnerId = homeWon ? finalMatch.awayTeamId : finalMatch.homeTeamId;
    const champ = snapshot.teams.find((t) => t.teamId === champId);
    const runner = snapshot.teams.find((t) => t.teamId === runnerId);
    return {
      seasonLabel: snapshot.settings.seasonLabel,
      champClub: champ?.clubName ?? '',
      champPlayer: champ?.playerName ?? '',
      champPlayerPhoto: champ?.playerPhotoUrl ?? '',
      champClubPhoto: champ?.clubPhotoUrl ?? '',
      runnerClub: runner?.clubName ?? '',
      runnerPlayer: runner?.playerName ?? '',
      runnerPlayerPhoto: runner?.playerPhotoUrl ?? '',
      runnerClubPhoto: runner?.clubPhotoUrl ?? '',
      scoreline: `${champ?.clubName ?? ''} ${homeWon ? finalMatch.homeScore : finalMatch.awayScore} - ${homeWon ? finalMatch.awayScore : finalMatch.homeScore} ${runner?.clubName ?? ''}`.trim(),
    };
  }

  const s1 = snapshot.standings[0];
  const s2 = snapshot.standings[1];
  return {
    seasonLabel: snapshot.settings.seasonLabel,
    champClub: s1?.team.clubName ?? '',
    champPlayer: s1?.team.playerName ?? '',
    champPlayerPhoto: s1?.team.playerPhotoUrl ?? '',
    champClubPhoto: s1?.team.clubPhotoUrl ?? '',
    runnerClub: s2?.team.clubName ?? '',
    runnerPlayer: s2?.team.playerName ?? '',
    runnerPlayerPhoto: s2?.team.playerPhotoUrl ?? '',
    runnerClubPhoto: s2?.team.clubPhotoUrl ?? '',
    scoreline: s1 ? `${s1.pts} PTS (GD ${s1.gd >= 0 ? '+' : ''}${s1.gd})` : '',
  };
}

export function HallOfFameManager({ snapshot, busy, runAction }: HallOfFameManagerProps) {
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Add new Archive Champion form
  const [hofSeason, setHofSeason] = useState(snapshot.settings.seasonLabel);
  const [hofClub, setHofClub] = useState(snapshot.standings[0]?.team.clubName ?? '');
  const [hofPlayer, setHofPlayer] = useState(snapshot.standings[0]?.team.playerName ?? '');
  const [hofRunnerClub, setHofRunnerClub] = useState(snapshot.standings[1]?.team.clubName ?? '');
  const [hofRunnerPlayer, setHofRunnerPlayer] = useState(
    snapshot.standings[1]?.team.playerName ?? '',
  );
  const [hofScore, setHofScore] = useState('');
  const [hofNotes, setHofNotes] = useState('');
  const [hofChampPhoto, setHofChampPhoto] = useState('');
  const [hofChampClubPhoto, setHofChampClubPhoto] = useState('');
  const [hofRunnerPhoto, setHofRunnerPhoto] = useState('');
  const [hofRunnerClubPhoto, setHofRunnerClubPhoto] = useState('');

  // Edit existing Hall of Fame entry state
  const [editing, setEditing] = useState<HallOfFameEntry | null>(null);
  const [editSeason, setEditSeason] = useState('');
  const [editClub, setEditClub] = useState('');
  const [editPlayer, setEditPlayer] = useState('');
  const [editRunnerClub, setEditRunnerClub] = useState('');
  const [editRunnerPlayer, setEditRunnerPlayer] = useState('');
  const [editScore, setEditScore] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editChampPhoto, setEditChampPhoto] = useState('');
  const [editChampClubPhoto, setEditChampClubPhoto] = useState('');
  const [editRunnerPhoto, setEditRunnerPhoto] = useState('');
  const [editRunnerClubPhoto, setEditRunnerClubPhoto] = useState('');

  const handleAutoFill = () => {
    const auto = getCurrentSeasonSummary(snapshot);
    setHofSeason(auto.seasonLabel);
    setHofClub(auto.champClub);
    setHofPlayer(auto.champPlayer);
    setHofChampPhoto(auto.champPlayerPhoto);
    setHofChampClubPhoto(auto.champClubPhoto);
    setHofRunnerClub(auto.runnerClub);
    setHofRunnerPlayer(auto.runnerPlayer);
    setHofRunnerPhoto(auto.runnerPlayerPhoto);
    setHofRunnerClubPhoto(auto.runnerClubPhoto);
    setHofScore(auto.scoreline);
    setUploadError(null);
  };

  const openEdit = (entry: HallOfFameEntry) => {
    setEditing(entry);
    setEditSeason(entry.seasonLabel);
    setEditClub(entry.clubName);
    setEditPlayer(entry.playerName);
    setEditRunnerClub(entry.runnerUpClub);
    setEditRunnerPlayer(entry.runnerUpPlayer);
    setEditScore(entry.scoreline);
    setEditNotes(entry.notes);
    setEditChampPhoto(entry.photoUrl ?? '');
    setEditChampClubPhoto(entry.clubPhotoUrl ?? '');
    setEditRunnerPhoto(entry.runnerUpPhotoUrl ?? '');
    setEditRunnerClubPhoto(entry.runnerUpClubPhotoUrl ?? '');
    setUploadError(null);
  };

  return (
    <div className="space-y-6">
      {uploadError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {uploadError}
        </div>
      )}

      {/* Existing Hall of Fame Records — Upload / Update Photos Manually */}
      <section className="glass-panel rounded-2xl border border-[#F5B700]/30 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold text-[#F5B700]">
              Existing Hall of Fame Entries
            </h2>
            <p className="text-xs text-slate-400">
              Click <strong className="text-white">Edit Photos</strong> on any record below to
              upload Champion &amp; Runner-Up player/club photos manually.
            </p>
          </div>
          <span className="text-xs font-mono-tabular text-slate-400">
            {snapshot.hallOfFame.length} records
          </span>
        </div>

        {snapshot.hallOfFame.length === 0 ? (
          <p className="text-xs text-slate-400">No Hall of Fame entries yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {snapshot.hallOfFame.map((entry) => {
              const photoCount = [
                entry.photoUrl,
                entry.clubPhotoUrl,
                entry.runnerUpPhotoUrl,
                entry.runnerUpClubPhotoUrl,
              ].filter(Boolean).length;

              return (
                <div
                  key={entry.id}
                  className="rounded-xl bg-[#050811]/70 border border-white/10 p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-11 w-11 rounded-lg border border-[#F5B700]/40 bg-[#0B1120] overflow-hidden shrink-0 flex items-center justify-center text-[10px] text-[#F5B700] font-mono-tabular">
                      {entry.photoUrl ? (
                        <img
                          src={entry.photoUrl}
                          alt={entry.playerName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        `${photoCount}/4`
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F5B700] truncate">
                        {entry.seasonLabel}
                      </p>
                      <p className="text-sm font-bold text-white truncate">
                        {entry.clubName}
                        {entry.runnerUpClub ? ` vs ${entry.runnerUpClub}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-400 font-mono-tabular">
                        {photoCount}/4 photos saved
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(entry)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#00F0FF]/15 border border-[#00F0FF]/40 px-3 py-1.5 text-xs font-semibold text-[#00F0FF] hover:bg-[#00F0FF]/25 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit Photos
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAction(async () => {
                          await apiTournamentRepository.deleteHallOfFame(entry.id);
                          if (editing?.id === entry.id) setEditing(null);
                          return `Deleted Hall of Fame record "${entry.clubName}".`;
                        })
                      }
                      aria-label={`Delete ${entry.clubName}`}
                      className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Inline Edit Card for Selected Hall of Fame Record */}
        {editing && (
          <div className="rounded-2xl bg-[#0B1120] border border-[#00F0FF]/45 p-5 space-y-4 mt-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-[#00F0FF]">
                Update Photos &amp; Details · {editing.seasonLabel}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Close edit form"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <input
                value={editSeason}
                onChange={(e) => setEditSeason(e.target.value)}
                placeholder="Season Label"
                className="rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
              />
              <input
                value={editClub}
                onChange={(e) => setEditClub(e.target.value)}
                placeholder="Champion Club"
                className="rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
              />
              <input
                value={editPlayer}
                onChange={(e) => setEditPlayer(e.target.value)}
                placeholder="Champion Player"
                className="rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
              />
              <input
                value={editRunnerClub}
                onChange={(e) => setEditRunnerClub(e.target.value)}
                placeholder="Runner-Up Club"
                className="rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
              />
              <input
                value={editRunnerPlayer}
                onChange={(e) => setEditRunnerPlayer(e.target.value)}
                placeholder="Runner-Up Player"
                className="rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
              />
              <input
                value={editScore}
                onChange={(e) => setEditScore(e.target.value)}
                placeholder="Scoreline / Points"
                className="rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <PhotoSlot
                label="Champion Player Photo"
                accent="gold"
                value={editChampPhoto}
                onChange={setEditChampPhoto}
                onError={setUploadError}
              />
              <PhotoSlot
                label="Champion Club Logo"
                accent="gold"
                value={editChampClubPhoto}
                onChange={setEditChampClubPhoto}
                onError={setUploadError}
              />
              <PhotoSlot
                label="Runner-Up Player Photo"
                accent="cyan"
                value={editRunnerPhoto}
                onChange={setEditRunnerPhoto}
                onError={setUploadError}
              />
              <PhotoSlot
                label="Runner-Up Club Logo"
                accent="cyan"
                value={editRunnerClubPhoto}
                onChange={setEditRunnerClubPhoto}
                onError={setUploadError}
              />
            </div>

            <textarea
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              rows={2}
              placeholder="Notes..."
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-xs text-white"
            />

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    await apiTournamentRepository.updateHallOfFame(editing.id, {
                      seasonLabel: editSeason.trim(),
                      clubName: editClub.trim(),
                      playerName: editPlayer.trim(),
                      runnerUpClub: editRunnerClub.trim(),
                      runnerUpPlayer: editRunnerPlayer.trim(),
                      photoUrl: editChampPhoto,
                      clubPhotoUrl: editChampClubPhoto,
                      runnerUpPhotoUrl: editRunnerPhoto,
                      runnerUpClubPhotoUrl: editRunnerClubPhoto,
                      scoreline: editScore.trim(),
                      notes: editNotes.trim(),
                    });
                    setEditing(null);
                    setUploadError(null);
                    return `Saved Hall of Fame photos for ${editClub}.`;
                  })
                }
                className="rounded-lg bg-[#00F0FF] px-5 py-2 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] disabled:opacity-50 cursor-pointer"
              >
                Save Photos &amp; Changes
              </button>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Archive New Champion Form */}
      <section className="glass-panel rounded-2xl border border-white/10 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <Archive className="h-5 w-5 text-[#F5B700]" aria-hidden="true" />
              Archive New Champion to Hall of Fame
            </h2>
            <p className="text-xs text-slate-400">
              Leave photos blank to auto-capture from registered teams, or upload manually below.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAutoFill}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5B700]/45 bg-[#F5B700]/10 px-3.5 py-2 text-xs font-semibold text-[#F5B700] hover:bg-[#F5B700]/20 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Auto-Fill from Current Season
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <input
            value={hofSeason}
            onChange={(e) => setHofSeason(e.target.value)}
            placeholder="Season Label *"
            className="rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
          />
          <input
            value={hofClub}
            onChange={(e) => setHofClub(e.target.value)}
            placeholder="Champion Club *"
            className="rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
          />
          <input
            value={hofPlayer}
            onChange={(e) => setHofPlayer(e.target.value)}
            placeholder="Champion Player *"
            className="rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
          />
          <input
            value={hofRunnerClub}
            onChange={(e) => setHofRunnerClub(e.target.value)}
            placeholder="Runner-Up Club"
            className="rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
          />
          <input
            value={hofRunnerPlayer}
            onChange={(e) => setHofRunnerPlayer(e.target.value)}
            placeholder="Runner-Up Player"
            className="rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
          />
          <input
            value={hofScore}
            onChange={(e) => setHofScore(e.target.value)}
            placeholder="Final Scoreline / Points"
            className="rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <PhotoSlot
            label="Champion Player Photo (optional)"
            accent="gold"
            value={hofChampPhoto}
            onChange={setHofChampPhoto}
            onError={setUploadError}
          />
          <PhotoSlot
            label="Champion Club Logo (optional)"
            accent="gold"
            value={hofChampClubPhoto}
            onChange={setHofChampClubPhoto}
            onError={setUploadError}
          />
          <PhotoSlot
            label="Runner-Up Player Photo (optional)"
            accent="cyan"
            value={hofRunnerPhoto}
            onChange={setHofRunnerPhoto}
            onError={setUploadError}
          />
          <PhotoSlot
            label="Runner-Up Club Logo (optional)"
            accent="cyan"
            value={hofRunnerClubPhoto}
            onChange={setHofRunnerClubPhoto}
            onError={setUploadError}
          />
        </div>

        <textarea
          value={hofNotes}
          onChange={(e) => setHofNotes(e.target.value)}
          rows={2}
          placeholder="Optional season notes or award details..."
          className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-xs text-white"
        />
        <button
          disabled={busy || !hofSeason.trim() || !hofClub.trim() || !hofPlayer.trim()}
          onClick={() =>
            void runAction(async () => {
              await apiTournamentRepository.addHallOfFame({
                seasonLabel: hofSeason.trim(),
                clubName: hofClub.trim(),
                playerName: hofPlayer.trim(),
                runnerUpClub: hofRunnerClub.trim(),
                runnerUpPlayer: hofRunnerPlayer.trim(),
                photoUrl: hofChampPhoto,
                clubPhotoUrl: hofChampClubPhoto,
                runnerUpPhotoUrl: hofRunnerPhoto,
                runnerUpClubPhotoUrl: hofRunnerClubPhoto,
                scoreline: hofScore.trim(),
                notes: hofNotes.trim(),
              });
              setHofScore('');
              setHofNotes('');
              setHofChampPhoto('');
              setHofChampClubPhoto('');
              setHofRunnerPhoto('');
              setHofRunnerClubPhoto('');
              setUploadError(null);
              return `Archived ${hofClub} (${hofSeason}) to Hall of Fame.`;
            })
          }
          className="rounded-lg bg-[#F5B700]/20 border border-[#F5B700]/45 px-5 py-2 text-sm font-semibold text-[#F5B700] hover:bg-[#F5B700]/30 disabled:opacity-50 cursor-pointer"
        >
          Archive Champion
        </button>
      </section>
    </div>
  );
}
