import { useState } from 'react';
import { Lock, UserPlus } from 'lucide-react';
import { apiTournamentRepository } from '../services/repository';
import { readAndOptimizeImage } from '../lib/imageUpload';
import { getRegistrationStatus } from '../lib/registration';
import type { PaymentType, TournamentSnapshot } from '../types/tournament';

interface RegisterViewProps {
  snapshot: TournamentSnapshot;
  onRegistered: (uid: string) => void;
  onCancel: () => void;
}

export function RegisterView({ snapshot, onRegistered, onCancel }: RegisterViewProps) {
  const regStatus = getRegistrationStatus(snapshot.settings);
  const [playerName, setPlayerName] = useState('');
  const [clubName, setClubName] = useState('');
  const [userId, setUserId] = useState('');
  const [pin, setPin] = useState('');
  const [paymentType, setPaymentType] = useState<PaymentType>('Free');
  const [paymentRef, setPaymentRef] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [playerPreview, setPlayerPreview] = useState('');
  const [clubPreview, setClubPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleImagePick = async (file: File | undefined, setter: (url: string) => void) => {
    if (!file) {
      setter('');
      return;
    }
    try {
      const optimized = await readAndOptimizeImage(file);
      setError(null);
      setter(optimized);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read image.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (userId.trim().length < 3) {
      setError('Login UID must be at least 3 characters.');
      return;
    }
    if (pin.length < 4) {
      setError('PIN must be at least 4 characters.');
      return;
    }
    if (paymentType !== 'Free' && !paymentRef.trim()) {
      setError(
        paymentType === 'Bkash'
          ? 'Please enter your Bkash Transaction ID.'
          : 'Please enter the receiver name for Cash payment.',
      );
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await apiTournamentRepository.registerPublicTeam({
        playerName: playerName.trim(),
        clubName: clubName.trim(),
        accountId: userId.trim(),
        pin,
        mobileNumber: mobileNumber.trim(),
        paymentType,
        paymentRef: paymentType === 'Free' ? '' : paymentRef.trim(),
        clubPhotoUrl: clubPreview,
        playerPhotoUrl: playerPreview,
      });
      onRegistered(res.accountId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (!regStatus.isOpen) {
    return (
      <div className="max-w-lg mx-auto glass-panel rounded-2xl border border-white/10 p-10 text-center space-y-4">
        <div className="mx-auto h-12 w-12 rounded-xl bg-[#F5B700]/10 border border-[#F5B700]/30 flex items-center justify-center">
          <Lock className="h-6 w-6 text-[#F5B700]" aria-hidden="true" />
        </div>
        <h1 className="font-display text-3xl font-bold text-white">{regStatus.label}</h1>
        <p className="text-sm text-slate-400">
          {regStatus.seasonTitle} registration is not currently accepting new entries. Ask the
          Tournament Admin to open the registration window in Admin Settings.
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg bg-white/10 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/20 cursor-pointer"
        >
          Back to Home
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <header className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white flex items-center gap-2.5">
            <UserPlus className="h-7 w-7 text-[#F5B700]" aria-hidden="true" />
            Tournament Registration
          </h1>
          <span className="text-xs font-semibold text-[#F5B700]">{regStatus.seasonTitle}</span>
        </div>
        <p className="text-sm text-slate-400">
          Register your manager profile, club details, and UID/PIN login credentials.
        </p>
      </header>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="glass-panel rounded-2xl border border-[#F5B700]/30 p-6 sm:p-8 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 text-xs">
            <span className="text-slate-300 font-medium">1. Player Name *</span>
            <input
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              required
              placeholder="e.g. Aras Raihan"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="text-slate-300 font-medium">2. Club Name *</span>
            <input
              type="text"
              value={clubName}
              onChange={(e) => setClubName(e.target.value)}
              required
              placeholder="e.g. Liverpool FC"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="text-slate-300 font-medium">3. User ID (Login UID) *</span>
            <input
              type="text"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              required
              placeholder="e.g. liverpool_aras"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2.5 text-sm text-white font-mono-tabular placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="text-slate-300 font-medium">4. PIN / Password *</span>
            <input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              required
              minLength={4}
              placeholder="Min 4 characters"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2.5 text-sm text-white font-mono-tabular placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="text-slate-300 font-medium">5. Payment Type *</span>
            <select
              value={paymentType}
              onChange={(e) => {
                setPaymentType(e.target.value as 'Free' | 'Bkash' | 'Cash');
                setPaymentRef('');
              }}
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#00F0FF]"
            >
              <option value="Free">No Entry Fee (Season 2)</option>
              <option value="Bkash">Bkash</option>
              <option value="Cash">Cash</option>
            </select>
          </label>

          {paymentType !== 'Free' && (
            <label className="space-y-1.5 text-xs">
              <span className="text-slate-300 font-medium">
                6. {paymentType === 'Bkash' ? 'Bkash Transaction ID *' : 'Provided Name (Cash) *'}
              </span>
              <input
                type="text"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                required
                placeholder={paymentType === 'Bkash' ? 'e.g. 9K7A2B4C1D' : 'Receiver name'}
                className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2.5 text-sm text-white font-mono-tabular placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
              />
            </label>
          )}

          <label className="space-y-1.5 text-xs">
            <span className="text-slate-300 font-medium">7. Mobile Number *</span>
            <input
              type="tel"
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
              required
              placeholder="e.g. 017XXXXXXXX"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2.5 text-sm text-white font-mono-tabular placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/[0.08]">
          <div className="space-y-2 text-xs">
            <span className="text-slate-300 font-medium block">8. Player Photo (Preview)</span>
            <div className="flex items-center gap-3">
              <div className="h-14 w-14 rounded-xl border border-[#00F0FF]/40 bg-[#050811] overflow-hidden shrink-0 flex items-center justify-center text-[10px] text-slate-500">
                {playerPreview ? (
                  <img
                    src={playerPreview}
                    alt="Player preview"
                    className="h-full w-full object-cover object-[50%_20%]"
                  />
                ) : (
                  'Photo'
                )}
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void handleImagePick(e.target.files?.[0], setPlayerPreview)}
                className="text-xs text-slate-300 file:mr-3 file:rounded-md file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-white/20"
              />
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <span className="text-slate-300 font-medium block">9. Club Logo (Preview)</span>
            <div className="flex items-center gap-3">
              <div className="h-14 w-14 rounded-xl border border-[#F5B700]/40 bg-[#050811] overflow-hidden shrink-0 flex items-center justify-center text-[10px] text-slate-500">
                {clubPreview ? (
                  <img src={clubPreview} alt="Club logo preview" className="h-full w-full object-cover" />
                ) : (
                  'Logo'
                )}
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void handleImagePick(e.target.files?.[0], setClubPreview)}
                className="text-xs text-slate-300 file:mr-3 file:rounded-md file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-white/20"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={busy}
            className="flex-1 rounded-lg bg-[#F5B700] py-3 text-sm font-semibold text-[#050811] hover:bg-[#FFC933] transition-colors disabled:opacity-60 cursor-pointer"
          >
            {busy ? 'Submitting...' : 'Submit Registration'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-white/15 px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
