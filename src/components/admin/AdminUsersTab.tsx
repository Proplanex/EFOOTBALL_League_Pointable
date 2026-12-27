import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import { apiTournamentRepository } from '../../services/repository';
import { PhotoUploadSlot } from './PhotoUploadSlot';
import type { PortalUserRow, TournamentSnapshot } from '../../types/tournament';

interface AdminUsersTabProps {
  snapshot: TournamentSnapshot;
  busy: boolean;
  runAction: (fn: () => Promise<string>) => Promise<void>;
}

export function AdminUsersTab({ snapshot, busy, runAction }: AdminUsersTabProps) {
  const [accounts, setAccounts] = useState<PortalUserRow[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  // Add account form
  const [newUid, setNewUid] = useState('');
  const [newRole, setNewRole] = useState<'TEAM' | 'ADMIN'>('TEAM');
  const [newTeamId, setNewTeamId] = useState(snapshot.teams[0]?.teamId ?? '');
  const [newPin, setNewPin] = useState('');

  // Inline Edit Card state
  const [editing, setEditing] = useState<PortalUserRow | null>(null);
  const [editRole, setEditRole] = useState<'ADMIN' | 'TEAM'>('TEAM');
  const [editTeamId, setEditTeamId] = useState('');
  const [editPin, setEditPin] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [editClubName, setEditClubName] = useState('');
  const [editPlayerName, setEditPlayerName] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editPayType, setEditPayType] = useState('Free');
  const [editPayRef, setEditPayRef] = useState('');
  const [editTeamStatus, setEditTeamStatus] = useState('ACTIVE');
  const [editClubPhotoUrl, setEditClubPhotoUrl] = useState('');
  const [editPlayerPhotoUrl, setEditPlayerPhotoUrl] = useState('');
  const [editPhotoError, setEditPhotoError] = useState('');

  const fetchAccounts = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const list = await apiTournamentRepository.listPortalAccounts();
      setAccounts(list);
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Unable to load portal accounts.');
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void fetchAccounts();
  }, [fetchAccounts]);

  const startEdit = (row: PortalUserRow) => {
    setEditing(row);
    setEditRole(row.role);
    setEditTeamId(row.teamId ?? '');
    setEditPin('');
    setEditActive(row.isActive);
    setEditClubName(row.clubName);
    setEditPlayerName(row.playerName);
    setEditMobile(row.mobileNumber);
    setEditPayType(row.paymentType || 'Free');
    setEditPayRef(row.paymentRef || '');
    setEditTeamStatus(row.status || 'ACTIVE');
    setEditClubPhotoUrl(row.clubPhotoUrl ?? '');
    setEditPlayerPhotoUrl(row.playerPhotoUrl ?? '');
    setEditPhotoError('');
  };

  return (
    <div className="space-y-6">
      {/* Add Account Form */}
      <div className="glass-panel rounded-2xl border border-white/10 p-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
          <Plus className="h-5 w-5 text-[#00F0FF]" aria-hidden="true" />
          Add Admin / Team UID Account
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-300">Account UID *</span>
            <input
              value={newUid}
              onChange={(e) => setNewUid(e.target.value)}
              placeholder="e.g. co-admin or TM-02"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Role</span>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as 'TEAM' | 'ADMIN')}
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
            >
              <option value="TEAM">Team Manager</option>
              <option value="ADMIN">Administrator</option>
            </select>
          </label>
          {newRole === 'TEAM' ? (
            <label className="space-y-1">
              <span className="text-slate-300">Linked Team</span>
              <select
                value={newTeamId}
                onChange={(e) => setNewTeamId(e.target.value)}
                className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
              >
                {snapshot.teams.map((t) => (
                  <option key={t.teamId} value={t.teamId}>
                    {t.teamId} · {t.clubName}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="space-y-1">
              <span className="text-slate-300">Linked Team</span>
              <div className="rounded-lg bg-[#050811]/50 border border-white/10 px-3 py-2 text-sm text-slate-500">
                Full Admin Access
              </div>
            </div>
          )}
          <label className="space-y-1">
            <span className="text-slate-300">Initial PIN *</span>
            <input
              type="password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="Min 4 chars"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular"
            />
          </label>
        </div>
        <button
          disabled={busy || !newUid.trim() || newPin.length < 4}
          onClick={() =>
            void runAction(async () => {
              await apiTournamentRepository.savePortalAccount({
                accountId: newUid.trim(),
                role: newRole,
                teamId: newRole === 'TEAM' ? newTeamId : null,
                pin: newPin,
                isActive: true,
              });
              setNewUid('');
              setNewPin('');
              await fetchAccounts();
              return 'Portal account created.';
            })
          }
          className="rounded-lg bg-[#00F0FF] px-5 py-2 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] disabled:opacity-50 cursor-pointer"
        >
          Create Account
        </button>
      </div>

      {/* Inline Edit User & Team Record Card */}
      {editing && (
        <div className="glass-panel rounded-2xl border border-[#F5B700]/45 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-xl font-bold text-[#F5B700]">
              Edit User &amp; Team Record · {editing.accountId}
            </h3>
            <button
              onClick={() => setEditing(null)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Close edit card"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-300">Role</span>
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as 'ADMIN' | 'TEAM')}
                className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
              >
                <option value="TEAM">Team Manager</option>
                <option value="ADMIN">Administrator</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-300">Account Active</span>
              <select
                value={editActive ? 'yes' : 'no'}
                onChange={(e) => setEditActive(e.target.value === 'yes')}
                className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
              >
                <option value="yes">Active (Can Sign In)</option>
                <option value="no">Suspended</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 flex items-center gap-1">
                <KeyRound className="h-3 w-3 text-[#F5B700]" aria-hidden="true" />
                Reset PIN (leave blank to keep)
              </span>
              <input
                type="password"
                value={editPin}
                onChange={(e) => setEditPin(e.target.value)}
                placeholder="New PIN (optional)"
                className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular"
              />
            </label>
            {editRole === 'TEAM' && (
              <>
                <label className="space-y-1">
                  <span className="text-slate-300">Linked Team ID</span>
                  <select
                    value={editTeamId}
                    onChange={(e) => setEditTeamId(e.target.value)}
                    className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
                  >
                    {snapshot.teams.map((t) => (
                      <option key={t.teamId} value={t.teamId}>
                        {t.teamId} · {t.clubName}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-300">Club Name</span>
                  <input
                    value={editClubName}
                    onChange={(e) => setEditClubName(e.target.value)}
                    className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-300">Player Name</span>
                  <input
                    value={editPlayerName}
                    onChange={(e) => setEditPlayerName(e.target.value)}
                    className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-300">Mobile Number</span>
                  <input
                    value={editMobile}
                    onChange={(e) => setEditMobile(e.target.value)}
                    className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-300">Payment Type</span>
                  <select
                    value={editPayType}
                    onChange={(e) => setEditPayType(e.target.value)}
                    className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
                  >
                    <option value="Free">Free</option>
                    <option value="Bkash">Bkash</option>
                    <option value="Cash">Cash</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-300">Payment Ref / TrxID</span>
                  <input
                    value={editPayRef}
                    onChange={(e) => setEditPayRef(e.target.value)}
                    className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-300">Team Status</span>
                  <select
                    value={editTeamStatus}
                    onChange={(e) => setEditTeamStatus(e.target.value)}
                    className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </label>
              </>
            )}
          </div>
          {editRole === 'TEAM' && (
            <div className="space-y-3 pt-2 border-t border-white/[0.08]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <PhotoUploadSlot
                  label="Player Photo"
                  accent="cyan"
                  value={editPlayerPhotoUrl}
                  onChange={setEditPlayerPhotoUrl}
                  onError={setEditPhotoError}
                  portrait
                />
                <PhotoUploadSlot
                  label="Club Logo"
                  accent="gold"
                  value={editClubPhotoUrl}
                  onChange={setEditClubPhotoUrl}
                  onError={setEditPhotoError}
                />
              </div>
              {editPhotoError && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {editPhotoError}
                </div>
              )}
            </div>
          )}
          <div className="flex items-center gap-3">
            <button
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  const clubPhotoChanged =
                    editRole === 'TEAM' && editClubPhotoUrl !== (editing.clubPhotoUrl ?? '');
                  const playerPhotoChanged =
                    editRole === 'TEAM' && editPlayerPhotoUrl !== (editing.playerPhotoUrl ?? '');
                  await apiTournamentRepository.savePortalAccount({
                    accountId: editing.accountId,
                    role: editRole,
                    teamId: editRole === 'TEAM' ? editTeamId : null,
                    pin: editPin,
                    isActive: editActive,
                    clubName: editRole === 'TEAM' ? editClubName : undefined,
                    playerName: editRole === 'TEAM' ? editPlayerName : undefined,
                    mobileNumber: editRole === 'TEAM' ? editMobile : undefined,
                    paymentType: editRole === 'TEAM' ? editPayType : undefined,
                    paymentRef: editRole === 'TEAM' ? editPayRef : undefined,
                    teamStatus: editRole === 'TEAM' ? editTeamStatus : undefined,
                    clubPhotoUrl: clubPhotoChanged ? editClubPhotoUrl : undefined,
                    playerPhotoUrl: playerPhotoChanged ? editPlayerPhotoUrl : undefined,
                  });
                  setEditing(null);
                  setEditPhotoError('');
                  await fetchAccounts();
                  return `Updated ${editing.accountId}.`;
                })
              }
              className="rounded-lg bg-[#F5B700] px-5 py-2 text-sm font-semibold text-[#050811] hover:bg-[#FFC933] disabled:opacity-50 cursor-pointer"
            >
              Save Changes
            </button>
            <button
              onClick={() => setEditing(null)}
              className="rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-300 hover:bg-white/10 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Accounts Table */}
      <section className="glass-panel rounded-2xl border border-white/10 overflow-hidden">
        <div className="p-5 border-b border-white/[0.08] flex items-center justify-between gap-2">
          <h3 className="font-display text-xl font-bold text-white flex items-center gap-2">
            <Users className="h-5 w-5 text-[#00F0FF]" aria-hidden="true" />
            Portal Accounts
          </h3>
          <button
            type="button"
            onClick={() => void fetchAccounts()}
            className="text-xs text-[#00F0FF] hover:underline cursor-pointer"
          >
            Refresh
          </button>
        </div>

        {listError && (
          <div className="p-4 text-xs text-rose-300 bg-rose-500/10 border-b border-rose-500/30">
            {listError}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-xs border-collapse">
            <thead className="bg-[#050811] text-slate-400 border-b border-white/[0.08]">
              <tr>
                <th className="py-3 px-4">UID</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Team / Club</th>
                <th className="py-3 px-4">Player</th>
                <th className="py-3 px-4">Mobile</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {loadingList ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading accounts...
                  </td>
                </tr>
              ) : accounts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No accounts returned yet.
                  </td>
                </tr>
              ) : (
                accounts.map((row) => (
                  <tr key={row.accountId} className="hover:bg-white/[0.03]">
                    <td className="py-3 px-4 font-mono-tabular text-white font-semibold">
                      {row.accountId}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={
                          row.role === 'ADMIN'
                            ? 'text-[#F5B700] font-semibold'
                            : 'text-[#00F0FF]'
                        }
                      >
                        {row.role}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-200">
                      {row.teamId ? `${row.teamId} · ${row.clubName}` : 'All Clubs'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        {row.role === 'TEAM' && (
                          row.playerPhotoUrl ? (
                            <img
                              src={row.playerPhotoUrl}
                              alt={row.playerName}
                              className="h-7 w-7 rounded-full object-cover object-[50%_20%] border border-[#00F0FF]/40 shrink-0"
                            />
                          ) : (
                            <div className="h-7 w-7 rounded-full border border-dashed border-white/20 bg-white/[0.03] shrink-0 flex items-center justify-center text-[9px] text-slate-500">
                              —
                            </div>
                          )
                        )}
                        <span className="text-slate-300">{row.playerName || '—'}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-slate-400">
                      {row.mobileNumber || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <span className={row.isActive ? 'text-emerald-400' : 'text-rose-400'}>
                        {row.isActive ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                      <button
                        onClick={() => startEdit(row)}
                        className="inline-flex items-center gap-1 text-[#00F0FF] hover:underline cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </button>
                      <button
                        disabled={busy}
                        onClick={() =>
                          void runAction(async () => {
                            await apiTournamentRepository.deletePortalAccount(row.accountId);
                            await fetchAccounts();
                            return `Deleted account ${row.accountId}.`;
                          })
                        }
                        aria-label={`Delete ${row.accountId}`}
                        className="text-rose-400 hover:text-rose-300 cursor-pointer align-middle"
                      >
                        <Trash2 className="h-3.5 w-3.5 inline" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
