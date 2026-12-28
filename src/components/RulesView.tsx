import { Clock, ShieldAlert, WifiOff } from 'lucide-react';
import {
  getMatchSpecsFromRules,
  getRegularRules,
  getRuleHighlightsFromRules,
} from '../lib/rulesConfig';
import type { TournamentSnapshot } from '../types/tournament';

interface RulesViewProps {
  snapshot: TournamentSnapshot;
}

const HIGHLIGHT_ICONS = [
  { Icon: WifiOff, color: 'text-[#F5B700]' },
  { Icon: Clock, color: 'text-[#00F0FF]' },
  { Icon: ShieldAlert, color: 'text-[#F5B700]' },
] as const;

export function RulesView({ snapshot }: RulesViewProps) {
  const sourceRules = snapshot.allRules ?? snapshot.rules;
  const matchSpecs = getMatchSpecsFromRules(sourceRules);
  const highlights = getRuleHighlightsFromRules(sourceRules, snapshot.settings.adminName);
  const regularRules = getRegularRules(snapshot.rules);

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
          Tournament Rules &amp; Match Settings
        </h1>
        <p className="text-sm text-slate-300 font-bengali">
          {snapshot.settings.seasonLabel} — প্রতিটি অংশগ্রহণকারীর জন্য নিচের নিয়মাবলী ও ম্যাচ সেটিংস বাধ্যতামূলক।
        </p>
      </header>

      {/* Official Match Settings Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {matchSpecs.map((spec) => (
          <div
            key={spec.slot}
            className="glass-panel rounded-xl border border-[#00F0FF]/25 p-4 space-y-1"
          >
            <p className="text-xs text-slate-400">{spec.label}</p>
            <p className="font-display text-2xl font-bold text-[#00F0FF]">{spec.value}</p>
            <p className="text-[11px] text-slate-400">{spec.sub}</p>
          </div>
        ))}
      </section>

      {/* Quick Disconnection & Fair Play Highlights */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {highlights.map((item, idx) => {
          const { Icon, color } = HIGHLIGHT_ICONS[idx] ?? HIGHLIGHT_ICONS[0];
          return (
            <div
              key={item.slot}
              className="glass-panel rounded-xl border border-white/[0.08] p-5 flex items-start gap-3"
            >
              <Icon className={`h-5 w-5 ${color} shrink-0 mt-0.5`} aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="font-semibold text-white text-sm">{item.title}</h2>
                <p className="text-xs text-slate-300 leading-relaxed font-bengali whitespace-pre-line">
                  {item.body}
                </p>
              </div>
            </div>
          );
        })}
      </section>

      {/* Bangla-First Rule Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {regularRules.map((rule) => (
          <article
            key={rule.id}
            className="glass-panel rounded-xl border border-white/[0.08] p-6 space-y-2.5"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="font-mono-tabular text-[#00F0FF]">
                {String(rule.displayOrder).padStart(2, '0')}
              </span>
              <span>{rule.category}</span>
            </div>
            <h3 className="font-bengali text-lg font-bold text-white leading-snug">
              {rule.title}
            </h3>
            <p className="font-bengali text-sm text-slate-300 leading-relaxed whitespace-pre-line">
              {rule.body}
            </p>
          </article>
        ))}
      </section>
    </div>
  );
}
