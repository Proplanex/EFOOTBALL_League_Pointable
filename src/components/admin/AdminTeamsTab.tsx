import { useState } from 'react';
import { Pencil, UserPlus, X } from 'lucide-react';
import { apiTournamentRepository } from '../../services/repository';
import { ClubCrest } from '../ClubCrest';
import { usePhotoZoom } from '../PhotoZoom';
import { getGroupLetters } from '../../lib/tournamentMath';
import { PhotoUploadSlot } from './PhotoUploadSlot';
import type { PaymentType, Team, TournamentSnapshot } from '../../types/tournament';

interface AdminTeamsTabProps {
  snapshot: TournamentSnapshot;
  busy: boolean;
  runAction: (fn: () => Promise<string>) => Promise<void>;
}

export function AdminTeamsTab({ snapshot, busy, runAction }: AdminTeamsTabProps) {
  const { openZoom } = usePhotoZoom();
  const isGroupMode = snapshot.settings.championMode === 'GROUP_KNOCKOUT';
  const groupLetters = getGroupLetters(snapshot.settings.groupCount ?? 2);
  const [playerName, setPlayerName] = useState('');
  const [clubName, setClubName] = useState('');
  const [accountId, setAccountId] = useState('');
  const [pin, setPin] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [paymentType, setPaymentType] = useState<PaymentType>('Free');
  const [paymentRef, setPaymentRef] = useState('');
  const [clubColor, setClubColor] = useState('#00F0FF');
  const [clubPhotoUrl, setClubPhotoUrl] = useState('');
  const [playerPhotoUrl, setPlayerPhotoUrl] = useState('');
  const [uploadError, setUploadError] = useState('');

  // Inline Edit Team & Photos state
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [editClubName, setEditClubName] = useState('');
  const [editPlayerName, setEditPlayerName] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editPaymentType, setEditPaymentType] = useState<PaymentType>('Free');
  const [editPaymentRef, setEditPaymentRef] = useState('');
  const [editClubColor, setEditClubColor] = useState('#00F0FF');
  const [editStatus, setEditStatus] = useState('ACTIVE');
  const [editClubPhotoUrl, setEditClubPhotoUrl] = useState('');
  const [editPlayerPhotoUrl, setEditPlayerPhotoUrl] = useState('');
  const [editError, setEditError] = useState('');

  const openEditTeam = (team: Team) => {
    setEditingTeam(team);
    setEditClubName(team.clubName);
    setEditPlayerName(team.playerName);
    setEditMobile(team.mobileNumber ?? '');
    const pType = team.paymentType === 'Bkash' || team.paymentType === 'Cash' ? team.paymentType : 'Free';
    setEditPaymentType(pType);
    setEditPaymentRef(team.paymentRef ?? '');
    setEditClubColor(team.clubColor || '#00F0FF');
    setEditStatus(team.status || 'ACTIVE');
    setEditClubPhotoUrl(team.clubPhotoUrl ?? '');
    setEditPlayerPhotoUrl(team.playerPhotoUrl ?? '');
    setEditError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runAction(async () => {
      const res = await apiTournamentRepository.adminRegisterTeam({
        playerName: playerName.trim(),
        clubName: clubName.trim(),
        accountId: accountId.trim(),
        pin,
        mobileNumber: mobileNumber.trim(),
        paymentType,
        paymentRef: paymentType === 'Free' ? '' : paymentRef.trim(),
        clubPhotoUrl,
        playerPhotoUrl,
        clubColor,
      });
      setPlayerName('');
      setClubName('');
      setAccountId('');
      setPin('');
      setMobileNumber('');
      setPaymentType('Free');
      setPaymentRef('');
      setClubPhotoUrl('');
      setPlayerPhotoUrl('');
      setUploadError('');
      return `Registered ${res.teamId} (UID: ${res.accountId}).`;
    });
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="glass-panel rounded-2xl border border-white/10 p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-[#00F0FF]" aria-hidden="true" />
            Register New Club &amp; Manager
          </h2>
          <span className="text-xs text-slate-400 font-mono-tabular">
            Creates Team + Login UID
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
          <label className="space-y-1">
            <span className="text-slate-300">Player Name *</span>
            <input
              required
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="e.g. Aras Raihan"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#00F0FF]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Club Name *</span>
            <input
              required
              value={clubName}
              onChange={(e) => setClubName(e.target.value)}
              placeholder="e.g. Liverpool FC"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#00F0FF]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Login UID *</span>
            <input
              required
              minLength={3}
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              placeholder="e.g. liverpool_aras"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#00F0FF]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Account PIN *</span>
            <input
              required
              type="password"
              minLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Min 4 chars"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#00F0FF]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Mobile Number</span>
            <input
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
              placeholder="017XXXXXXXX"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#00F0FF]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Payment Type</span>
            <select
              value={paymentType}
              onChange={(e) => {
                setPaymentType(e.target.value as PaymentType);
                setPaymentRef('');
              }}
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#00F0FF]"
            >
              <option value="Free">Free / No Entry Fee</option>
              <option value="Bkash">Bkash</option>
              <option value="Cash">Cash</option>
            </select>
          </label>
          {paymentType !== 'Free' && (
            <label className="space-y-1">
              <span className="text-slate-300">
                {paymentType === 'Bkash' ? 'Bkash TrxID *' : 'Cash Receiver *'}
              </span>
              <input
                required
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder={paymentType === 'Bkash' ? 'e.g. 9K7A2B4C1D' : 'Receiver name'}
                className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#00F0FF]"
              />
            </label>
          )}
          <label className="space-y-1">
            <span className="text-slate-300">Crest Accent Color</span>
            <input
              type="color"
              value={clubColor}
              onChange={(e) => setClubColor(e.target.value)}
              className="h-9 w-full rounded-lg bg-[#050811] border border-white/15 px-1 py-1 cursor-pointer"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/[0.08] text-xs">
          <PhotoUploadSlot
            label="Club Logo (optional)"
            accent="gold"
            value={clubPhotoUrl}
            onChange={setClubPhotoUrl}
            onError={setUploadError}
          />
          <PhotoUploadSlot
            label="Player Photo (optional)"
            accent="cyan"
            value={playerPhotoUrl}
            onChange={setPlayerPhotoUrl}
            onError={setUploadError}
            portrait
          />
        </div>
        {uploadError && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {uploadError}
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-[#00F0FF] px-5 py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] disabled:opacity-50 cursor-pointer"
        >
          Register Team &amp; UID
        </button>
      </form>

      {editingTeam && (
        <section className="glass-panel rounded-2xl border border-[#F5B700]/45 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-xl font-bold text-[#F5B700]">
                Edit Team &amp; Photos · {editingTeam.teamId} ({editingTeam.clubName})
              </h3>
              <p className="text-xs text-slate-400">
                Upload, replace, or clear player photo and club logo. Large photos are resized automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingTeam(null)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Close edit team panel"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-300">Club Name</span>
              <input
                value={editClubName}
                onChange={(e) => setEditClubName(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#00F0FF]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300">Player Name</span>
              <input
                value={editPlayerName}
                onChange={(e) => setEditPlayerName(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#00F0FF]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300">Mobile Number</span>
              <input
                value={editMobile}
                onChange={(e) => setEditMobile(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#00F0FF]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300">Payment Type</span>
              <select
                value={editPaymentType}
                onChange={(e) => setEditPaymentType(e.target.value as PaymentType)}
                className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#00F0FF]"
              >
                <option value="Free">Free / No Entry Fee</option>
                <option value="Bkash">Bkash</option>
                <option value="Cash">Cash</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-300">Payment Ref</span>
              <input
                value={editPaymentRef}
                onChange={(e) => setEditPaymentRef(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#00F0FF]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-slate-300">Status</span>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="w-full rounded-lg bg-[#050811] border border-white/15 px-2.5 py-2 text-sm text-white focus:outline-none focus:border-[#00F0FF]"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-300">Color</span>
                <input
                  type="color"
                  value={editClubColor}
                  onChange={(e) => setEditClubColor(e.target.value)}
                  className="h-9 w-full rounded-lg bg-[#050811] border border-white/15 px-1 py-1 cursor-pointer"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <PhotoUploadSlot
              label="Player Photo"
              accent="cyan"
              value={editPlayerPhotoUrl}
              onChange={setEditPlayerPhotoUrl}
              onError={setEditError}
              portrait
            />
            <PhotoUploadSlot
              label="Club Logo"
              accent="gold"
              value={editClubPhotoUrl}
              onChange={setEditClubPhotoUrl}
              onError={setEditError}
            />
          </div>

          {editError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {editError}
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  const clubChanged = editClubPhotoUrl !== (editingTeam.clubPhotoUrl ?? '');
                  const playerChanged = editPlayerPhotoUrl !== (editingTeam.playerPhotoUrl ?? '');
                  await apiTournamentRepository.adminUpdateTeam({
                    teamId: editingTeam.teamId,
                    clubName: editClubName.trim() || undefined,
                    playerName: editPlayerName.trim() || undefined,
                    mobileNumber: editMobile.trim(),
                    paymentType: editPaymentType,
                    paymentRef: editPaymentType === 'Free' ? '' : editPaymentRef.trim(),
                    clubColor: editClubColor,
                    teamStatus: editStatus,
                    clubPhotoUrl: clubChanged ? editClubPhotoUrl : undefined,
                    playerPhotoUrl: playerChanged ? editPlayerPhotoUrl : undefined,
                  });
                  const label = editClubName.trim() || editingTeam.clubName;
                  setEditingTeam(null);
                  setEditError('');
                  return `Updated ${label} (${editingTeam.teamId}).`;
                })
              }
              className="rounded-lg bg-[#F5B700] px-5 py-2 text-sm font-semibold text-[#050811] hover:bg-[#FFC933] disabled:opacity-50 cursor-pointer"
            >
              Save Team &amp; Photos
            </button>
            <button
              type="button"
              onClick={() => setEditingTeam(null)}
              className="rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-300 hover:bg-white/10 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      <section className="glass-panel rounded-2xl border border-white/10 overflow-hidden">
        <div className="p-5 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="font-display text-xl font-bold text-white">Registered Teams</h3>
          <span className="text-xs font-mono-tabular text-slate-400">
            {snapshot.teams.length} clubs
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs border-collapse">
            <thead className="bg-[#050811] text-slate-400 border-b border-white/[0.08]">
              <tr>
                <th className="py-3 px-4">Team ID</th>
                <th className="py-3 px-4">Club</th>
                <th className="py-3 px-4">Player</th>
                <th className="py-3 px-4">UID</th>
                <th className="py-3 px-4">Mobile</th>
                <th className="py-3 px-4">Payment</th>
                {isGroupMode && <th className="py-3 px-4">Group</th>}
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {snapshot.teams.map((t) => (
                <tr key={t.teamId} className="hover:bg-white/[0.03]">
                  <td className="py-3 px-4 font-mono-tabular text-slate-300">{t.teamId}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => t.clubPhotoUrl && openZoom(t.clubPhotoUrl, t.clubName)}
                        className={t.clubPhotoUrl ? 'cursor-pointer shrink-0' : 'shrink-0'}
                      >
                        <ClubCrest team={t} size="sm" />
                      </button>
                      <span className="font-semibold text-white">{t.clubName}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      {t.playerPhotoUrl ? (
                        <button
                          type="button"
                          onClick={() => openZoom(t.playerPhotoUrl, `${t.playerName} (${t.clubName})`)}
                          className="h-8 w-8 rounded-full border border-[#00F0FF]/40 overflow-hidden shrink-0 cursor-pointer"
                          title="View player photo"
                        >
                          <img
                            src={t.playerPhotoUrl}
                            alt={t.playerName}
                            className="h-full w-full object-cover object-[50%_20%]"
                          />
                        </button>
                      ) : (
                        <div
                          className="h-8 w-8 rounded-full border border-dashed border-white/20 bg-white/[0.03] shrink-0 flex items-center justify-center text-[9px] text-slate-500"
                          title="No player photo"
                        >
                          —
                        </div>
                      )}
                      <span className="text-slate-200">{t.playerName}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono-tabular text-[#00F0FF]">
                    {t.efootballUserId || '—'}
                  </td>
                  <td className="py-3 px-4 font-mono-tabular text-slate-300">
                    {t.mobileNumber || '—'}
                  </td>
                  <td className="py-3 px-4 text-slate-300">
                    {t.paymentType || 'Free'}
                    {t.paymentRef ? ` · ${t.paymentRef}` : ''}
                  </td>
                  {isGroupMode && (
                    <td className="py-3 px-4">
                      <select
                        disabled={busy}
                        aria-label={`Group for ${t.clubName}`}
                        value={(t.groupName ?? '').toUpperCase()}
                        onChange={(e) => {
                          const nextGroup = e.target.value;
                          void runAction(async () => {
                            await apiTournamentRepository.setTeamGroups([
                              { teamId: t.teamId, groupName: nextGroup },
                            ]);
                            return nextGroup
                              ? `Moved ${t.clubName} to Group ${nextGroup}.`
                              : `Removed ${t.clubName} from its group.`;
                          });
                        }}
                        className="rounded bg-[#050811] border border-white/15 px-2 py-1 text-xs text-[#00F0FF]"
                      >
                        <option value="">None</option>
                        {groupLetters.map((g) => (
                          <option key={g} value={g}>
                            Group {g}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}
                  <td className="py-3 px-4">
                    <span
                      className={
                        t.status === 'ACTIVE'
                          ? 'text-emerald-400 font-semibold'
                          : 'text-slate-400'
                      }
                    >
                      {t.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEditTeam(t)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#00F0FF]/15 border border-[#00F0FF]/35 px-2.5 py-1 text-[11px] font-semibold text-[#00F0FF] hover:bg-[#00F0FF]/25 cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                      Edit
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
