import { useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckSquare,
  Lock,
  LogIn,
  Settings,
  UserPlus,
  Users,
} from 'lucide-react';
import { AdminTeamsTab } from './admin/AdminTeamsTab';
import { AdminUsersTab } from './admin/AdminUsersTab';
import { AdminFixturesTab } from './admin/AdminFixturesTab';
import { AdminResultsTab } from './admin/AdminResultsTab';
import { AdminRulesTab } from './admin/AdminRulesTab';
import { AdminSettingsTab } from './admin/AdminSettingsTab';
import type { Team, TournamentSnapshot, UserProfile } from '../types/tournament';

interface AdminViewProps {
  snapshot: TournamentSnapshot;
  teamsById: Map<string, Team>;
  profile: UserProfile | null;
  authLoading: boolean;
  onSignIn: () => Promise<void>;
  onRefresh: () => Promise<void>;
}

type AdminTabId = 'teams' | 'users' | 'fixtures' | 'results' | 'rules' | 'settings';

const ADMIN_TABS: Array<{ id: AdminTabId; label: string; Icon: typeof UserPlus }> = [
  { id: 'teams', label: 'Team Registration', Icon: UserPlus },
  { id: 'users', label: 'User Management', Icon: Users },
  { id: 'fixtures', label: 'Fixture Management', Icon: CalendarDays },
  { id: 'results', label: 'Match Results', Icon: CheckSquare },
  { id: 'rules', label: 'Rules Management', Icon: BookOpen },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

export function AdminView({
  snapshot,
  teamsById,
  profile,
  authLoading,
  onSignIn,
  onRefresh,
}: AdminViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTabId>('teams');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!profile) {
    return (
      <div className="glass-panel rounded-2xl border border-white/10 p-10 text-center max-w-lg mx-auto space-y-5">
        <div className="mx-auto h-12 w-12 rounded-xl bg-[#F5B700]/10 border border-[#F5B700]/30 flex items-center justify-center">
          <Lock className="h-6 w-6 text-[#F5B700]" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-bold text-white">Admin Control Center</h1>
          <p className="text-sm text-slate-300">
            Authorized Tournament Admin UID &amp; PIN authentication is required to manage teams,
            users, fixtures, match overrides, rules, and registration windows.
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
          Your account ({profile.email}) is registered as a team manager. Only Administrator UIDs
          can access the Control Center.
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

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Admin Control Center
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Signed in as <span className="font-mono-tabular text-[#F5B700]">{profile.uid}</span> ·
            Live changes sync instantly to all connected browsers
          </p>
        </div>
      </header>

      {/* 6-Tab Navigation Strip */}
      <nav
        aria-label="Admin control tabs"
        className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-white/[0.08]"
      >
        {ADMIN_TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => {
                setActiveTab(id);
                setFeedback(null);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-t-lg whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#F5B700] text-[#F5B700] bg-[#F5B700]/[0.06]'
                  : 'border-transparent text-slate-400 hover:text-white hover:bg-white/[0.03]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </nav>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border p-3.5 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {activeTab === 'teams' && (
        <AdminTeamsTab snapshot={snapshot} busy={busy} runAction={runAction} />
      )}
      {activeTab === 'users' && (
        <AdminUsersTab snapshot={snapshot} busy={busy} runAction={runAction} />
      )}
      {activeTab === 'fixtures' && (
        <AdminFixturesTab
          snapshot={snapshot}
          teamsById={teamsById}
          busy={busy}
          runAction={runAction}
        />
      )}
      {activeTab === 'results' && (
        <AdminResultsTab
          snapshot={snapshot}
          teamsById={teamsById}
          busy={busy}
          runAction={runAction}
        />
      )}
      {activeTab === 'rules' && (
        <AdminRulesTab snapshot={snapshot} busy={busy} runAction={runAction} />
      )}
      {activeTab === 'settings' && (
        <AdminSettingsTab snapshot={snapshot} busy={busy} runAction={runAction} />
      )}
    </div>
  );
}
