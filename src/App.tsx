import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  BookOpen,
  Calendar,
  Home,
  LogOut,
  Shield,
  Table2,
  Trophy,
  UserCircle2,
} from 'lucide-react';
import { auth, logOut, signInWithGoogle } from './lib/firebase';
import { getDhakaClockString } from './lib/dhakaTime';
import { apiTournamentRepository } from './services/repository';
import { HomeView } from './components/HomeView';
import { StandingsView } from './components/StandingsView';
import { MatchesView } from './components/MatchesView';
import { RulesView } from './components/RulesView';
import { ChampionsView } from './components/ChampionsView';
import { MyTeamView } from './components/MyTeamView';
import { AdminView } from './components/AdminView';
import type { Team, TournamentSnapshot, UserProfile } from './types/tournament';

type NavTab = 'home' | 'standings' | 'matches' | 'rules' | 'champions' | 'my-team' | 'admin';

const PRIMARY_NAV: Array<{ id: NavTab; label: string; short: string }> = [
  { id: 'home', label: 'Home', short: 'Home' },
  { id: 'standings', label: 'Points Table', short: 'Table' },
  { id: 'matches', label: 'Matches', short: 'Matches' },
  { id: 'rules', label: 'Rules', short: 'Rules' },
  { id: 'champions', label: 'Champions', short: 'HoF' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [snapshot, setSnapshot] = useState<TournamentSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [dhakaClock, setDhakaClock] = useState(() => getDhakaClockString());

  // Live Asia/Dhaka clock
  useEffect(() => {
    const id = window.setInterval(() => setDhakaClock(getDhakaClockString()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const fetchSnapshot = useCallback(async () => {
    try {
      const data = await apiTournamentRepository.getSnapshot();
      setSnapshot(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load tournament data.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load + realtime SSE subscription
  useEffect(() => {
    void fetchSnapshot();
    const unsub = apiTournamentRepository.subscribe(() => {
      void fetchSnapshot();
    });
    return () => unsub();
  }, [fetchSnapshot]);

  // Memory-only Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setProfile(null);
        return;
      }
      try {
        const me = await apiTournamentRepository.getProfile();
        setProfile(me);
      } catch (err) {
        console.error('Failed to sync profile:', err);
      }
    });
    return () => unsub();
  }, []);

  const handleSignIn = useCallback(async () => {
    setAuthLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
      const me = await apiTournamentRepository.getProfile();
      setProfile(me);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in cancelled or failed.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await logOut();
    setProfile(null);
    if (activeTab === 'admin' || activeTab === 'my-team') {
      setActiveTab('home');
    }
  }, [activeTab]);

  const teamsById = useMemo(() => {
    const map = new Map<string, Team>();
    if (snapshot) {
      for (const t of snapshot.teams) map.set(t.teamId, t);
    }
    return map;
  }, [snapshot]);

  const navigate = (tab: NavTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#050811] text-slate-100 stadium-glow flex flex-col pb-20 md:pb-0">
      {/* Sticky Glassmorphic Header */}
      <header className="sticky top-0 z-40 h-14 md:h-16 glass-panel border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Emblem + Wordmark */}
          <button
            onClick={() => navigate('home')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <svg viewBox="0 0 32 32" className="h-7 w-7 shrink-0" aria-hidden="true">
              <path
                d="M16 2 L28 7.5 V16.5 C28 23.2 22.8 27.9 16 30 C9.2 27.9 4 23.2 4 16.5 V7.5 Z"
                fill="#0B1120"
                stroke="#00F0FF"
                strokeWidth="2"
              />
              <path
                d="M10 17 H13.5 L15.2 12.5 L17.6 20 L19.2 16 H22"
                fill="none"
                stroke="#F5B700"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="font-display font-bold text-xl tracking-wide text-white whitespace-nowrap shrink-0">
              PitchPulse OS
            </span>
          </button>

          {/* Zone 2: Desktop Single-Line Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {PRIMARY_NAV.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => navigate(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                    active
                      ? 'text-[#00F0FF] border-[#00F0FF]'
                      : 'text-slate-300 border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              onClick={() => navigate('my-team')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                activeTab === 'my-team'
                  ? 'text-[#00F0FF] border-[#00F0FF]'
                  : 'text-slate-300 border-transparent hover:text-white'
              }`}
            >
              My Team
            </button>
            {profile?.role === 'admin' && (
              <button
                onClick={() => navigate('admin')}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                  activeTab === 'admin'
                    ? 'text-[#F5B700] border-[#F5B700]'
                    : 'text-[#F5B700]/80 border-transparent hover:text-[#F5B700]'
                }`}
              >
                Admin
              </button>
            )}
          </nav>

          {/* Zone 3: Live Asia/Dhaka Clock + Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden lg:inline font-mono-tabular text-xs text-slate-400 whitespace-nowrap">
              {dhakaClock} BST
            </span>

            {profile ? (
              <button
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-white/30 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign Out
              </button>
            ) : (
              <button
                onClick={() => void handleSignIn()}
                disabled={authLoading}
                className="rounded-lg bg-[#00F0FF] px-3.5 py-1.5 text-xs font-semibold text-[#050811] hover:bg-[#4DF5FF] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
              >
                {authLoading ? 'Signing in...' : 'Sign In'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 flex items-center justify-between gap-4"
          >
            <span>{error}</span>
            <button
              onClick={() => void fetchSnapshot()}
              className="text-xs font-semibold underline shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {loading || !snapshot ? (
          <div className="space-y-6 animate-pulse" aria-label="Loading tournament data">
            <div className="h-64 rounded-2xl bg-[#0B1120] border border-white/[0.06]" />
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-24 rounded-xl bg-[#0B1120] border border-white/[0.06]" />
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="h-32 rounded-xl bg-[#0B1120] border border-white/[0.06]" />
              <div className="h-32 rounded-xl bg-[#0B1120] border border-white/[0.06]" />
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'home' && (
              <HomeView
                snapshot={snapshot}
                teamsById={teamsById}
                onNavigate={(t) => navigate(t)}
              />
            )}
            {activeTab === 'standings' && <StandingsView snapshot={snapshot} />}
            {activeTab === 'matches' && (
              <MatchesView snapshot={snapshot} teamsById={teamsById} />
            )}
            {activeTab === 'rules' && <RulesView snapshot={snapshot} />}
            {activeTab === 'champions' && (
              <ChampionsView snapshot={snapshot} teamsById={teamsById} />
            )}
            {activeTab === 'my-team' && (
              <MyTeamView
                snapshot={snapshot}
                teamsById={teamsById}
                profile={profile}
                authLoading={authLoading}
                onSignIn={handleSignIn}
                onRefresh={fetchSnapshot}
              />
            )}
            {activeTab === 'admin' && (
              <AdminView
                snapshot={snapshot}
                teamsById={teamsById}
                profile={profile}
                authLoading={authLoading}
                onSignIn={handleSignIn}
                onRefresh={fetchSnapshot}
              />
            )}
          </>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="hidden md:block border-t border-white/[0.06] py-6 mt-12">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between text-xs text-slate-500">
          <span>PitchPulse OS · Efootball Super League Season 2</span>
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('admin')}
              className="hover:text-slate-300 transition-colors cursor-pointer"
            >
              Admin Panel
            </button>
            <span className="font-mono-tabular">Asia/Dhaka (UTC+6)</span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Navigation (Compact 58px height -> 56+58=114px <= 14% of mobile viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[58px] glass-panel border-t border-white/10 grid grid-cols-6 items-center px-1"
      >
        {[
          { id: 'home' as NavTab, label: 'Home', Icon: Home },
          { id: 'standings' as NavTab, label: 'Table', Icon: Table2 },
          { id: 'matches' as NavTab, label: 'Matches', Icon: Calendar },
          { id: 'rules' as NavTab, label: 'Rules', Icon: BookOpen },
          { id: 'champions' as NavTab, label: 'HoF', Icon: Trophy },
          profile?.role === 'admin'
            ? { id: 'admin' as NavTab, label: 'Admin', Icon: Shield }
            : { id: 'my-team' as NavTab, label: 'Team', Icon: UserCircle2 },
        ].map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => navigate(id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                active
                  ? id === 'admin'
                    ? 'text-[#F5B700]'
                    : 'text-[#00F0FF]'
                  : 'text-slate-400'
              }`}
            >
              <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              <span className="leading-none">{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
