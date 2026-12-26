import { useEffect, useState } from 'react';
import { KeyRound, ShieldCheck, X } from 'lucide-react';
import {
  claimFirstAdmin,
  getPortalAdminSetupStatus,
  getSupabaseClient,
  portalLogin,
} from '../services/supabaseRepository';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => Promise<void>;
  initialUid?: string;
}

export function AuthModal({ open, onClose, onSuccess, initialUid }: AuthModalProps) {
  const [accountId, setAccountId] = useState(initialUid ?? '');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [mode, setMode] = useState<'login' | 'setup'>('login');
  const [checkingSetup, setCheckingSetup] = useState(false);
  const [setupAvailable, setSetupAvailable] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialUid) setAccountId(initialUid);
    let active = true;
    const client = getSupabaseClient();
    if (!client) return;

    setCheckingSetup(true);
    setError(null);
    getPortalAdminSetupStatus(client)
      .then((res) => {
        if (!active) return;
        setSetupAvailable(res.available);
        setMode(res.needsSetup ? 'setup' : 'login');
      })
      .finally(() => {
        if (active) setCheckingSetup(false);
      });

    return () => {
      active = false;
    };
  }, [open, initialUid]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getSupabaseClient();
    if (!client) {
      setError('Supabase connection is not configured.');
      return;
    }

    if (mode === 'setup') {
      if (accountId.trim().length < 3) {
        setError('Admin UID must be at least 3 characters.');
        return;
      }
      if (pin.length < 4) {
        setError('PIN must be at least 4 characters.');
        return;
      }
      if (pin !== confirmPin) {
        setError('PIN and Confirm PIN do not match.');
        return;
      }
    }

    setBusy(true);
    setError(null);

    try {
      if (mode === 'setup') {
        await claimFirstAdmin(client, accountId.trim(), pin);
      } else {
        await portalLogin(client, accountId.trim(), pin);
      }
      setPin('');
      setConfirmPin('');
      await onSuccess();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (msg.includes('portal_login') || msg.includes('PGRST202')) {
        setError(
          'UID sign-in is not enabled in Supabase yet. Run supabase/migrations/002_portal_pin_rpc.sql in your SQL Editor first.',
        );
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md glass-panel rounded-2xl border border-white/15 p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border ${
                mode === 'setup'
                  ? 'bg-[#F5B700]/10 border-[#F5B700]/35'
                  : 'bg-[#00F0FF]/10 border-[#00F0FF]/30'
              }`}
            >
              {mode === 'setup' ? (
                <ShieldCheck className="h-5 w-5 text-[#F5B700]" aria-hidden="true" />
              ) : (
                <KeyRound className="h-5 w-5 text-[#00F0FF]" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2 id="auth-modal-title" className="font-display text-2xl font-bold text-white">
                {mode === 'setup' ? 'First-Time Admin Setup' : 'UID Sign In'}
              </h2>
              <p className="text-xs text-slate-400">
                {mode === 'setup'
                  ? 'Set your Admin UID & PIN once — locks automatically after saving'
                  : 'No email needed · Enter your Account UID & PIN'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200 leading-relaxed">
            {error}
          </div>
        )}

        {checkingSetup ? (
          <div className="py-6 text-center text-xs text-slate-400">Checking account status...</div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block space-y-1.5 text-xs">
              <span className="text-slate-300 font-medium">
                {mode === 'setup' ? 'Choose Your Admin UID' : 'Account / Team UID'}
              </span>
              <input
                type="text"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                required
                autoComplete="username"
                placeholder={mode === 'setup' ? 'e.g. julhash-admin' : 'e.g. admin-main or TM-01'}
                className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2.5 text-sm text-white font-mono-tabular placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
              />
            </label>

            <label className="block space-y-1.5 text-xs">
              <span className="text-slate-300 font-medium">
                {mode === 'setup' ? 'Choose Secret PIN' : 'PIN'}
              </span>
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                required
                autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
                placeholder={mode === 'setup' ? 'Minimum 4 characters' : 'Enter your secret PIN'}
                className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2.5 text-sm text-white font-mono-tabular placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
              />
            </label>

            {mode === 'setup' && (
              <label className="block space-y-1.5 text-xs">
                <span className="text-slate-300 font-medium">Confirm PIN</span>
                <input
                  type="password"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  required
                  autoComplete="new-password"
                  placeholder="Re-enter your secret PIN"
                  className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2.5 text-sm text-white font-mono-tabular placeholder:text-slate-500 focus:outline-none focus:border-[#F5B700]"
                />
              </label>
            )}

            <button
              type="submit"
              disabled={busy}
              className={`w-full rounded-lg py-2.5 text-sm font-semibold text-[#050811] transition-colors disabled:opacity-60 cursor-pointer ${
                mode === 'setup'
                  ? 'bg-[#F5B700] hover:bg-[#FFC933]'
                  : 'bg-[#00F0FF] hover:bg-[#4DF5FF]'
              }`}
            >
              {busy
                ? 'Please wait...'
                : mode === 'setup'
                  ? 'Save Admin UID & Sign In'
                  : 'Sign In with UID'}
            </button>

            {setupAvailable === false && (
              <p className="text-[11px] text-center text-[#F5B700]/90 leading-relaxed">
                To enable First-Time Admin Setup here, run{' '}
                <code className="font-mono-tabular">004_first_run_admin_claim.sql</code> in
                Supabase SQL Editor once.
              </p>
            )}

            <p className="text-[11px] text-center text-slate-400">
              Session token stays strictly in memory and clears on logout or tab close.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
