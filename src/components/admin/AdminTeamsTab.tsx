import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { apiTournamentRepository } from '../../services/repository';
import { ClubCrest } from '../ClubCrest';
import { usePhotoZoom } from '../PhotoZoom';
import { getGroupLetters } from '../../lib/tournamentMath';
import type { PaymentType, TournamentSnapshot } from '../../types/tournament';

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

  const pickFile = (file: File | undefined, setter: (val: string) => void) => {
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setter(reader.result);
    };
    reader.readAsDataURL(file);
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
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-lg border border-[#F5B700]/40 bg-[#050811] overflow-hidden shrink-0 flex items-center justify-center text-[10px] text-slate-500">
              {clubPhotoUrl ? (
                <img src={clubPhotoUrl} alt="Club preview" className="h-full w-full object-cover" />
              ) : (
                'Logo'
              )}
            </div>
            <label className="flex-1 space-y-1">
              <span className="text-slate-300 block">Club Logo (optional, &lt;1.5MB)</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => pickFile(e.target.files?.[0], setClubPhotoUrl)}
                className="text-xs text-slate-400 file:mr-2 file:rounded file:border-0 file:bg-white/10 file:px-2.5 file:py-1 file:text-xs file:text-white"
              />
            </label>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-lg border border-[#00F0FF]/40 bg-[#050811] overflow-hidden shrink-0 flex items-center justify-center text-[10px] text-slate-500">
              {playerPhotoUrl ? (
                <img src={playerPhotoUrl} alt="Player preview" className="h-full w-full object-cover" />
              ) : (
                'Photo'
              )}
            </div>
            <label className="flex-1 space-y-1">
              <span className="text-slate-300 block">Player Photo (optional, &lt;1.5MB)</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => pickFile(e.target.files?.[0], setPlayerPhotoUrl)}
                className="text-xs text-slate-400 file:mr-2 file:rounded file:border-0 file:bg-white/10 file:px-2.5 file:py-1 file:text-xs file:text-white"
              />
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-[#00F0FF] px-5 py-2.5 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] disabled:opacity-50 cursor-pointer"
        >
          Register Team &amp; UID
        </button>
      </form>

      <section className="glass-panel rounded-2xl border border-white/10 overflow-hidden">
        <div className="p-5 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="font-display text-xl font-bold text-white">Registered Teams</h3>
          <span className="text-xs font-mono-tabular text-slate-400">
            {snapshot.teams.length} clubs
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs border-collapse">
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
                  <td className="py-3 px-4 text-slate-200">{t.playerName}</td>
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
