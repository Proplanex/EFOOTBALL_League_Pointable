import { Clock, ShieldAlert, WifiOff } from 'lucide-react';
import type { TournamentSnapshot } from '../types/tournament';

interface RulesViewProps {
  snapshot: TournamentSnapshot;
}

export function RulesView({ snapshot }: RulesViewProps) {
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
          Tournament Rules &amp; Match Settings
        </h1>
        <p className="text-sm text-slate-300 font-bengali">
          ই-ফুটবল সুপার লিগ সিজন ২ — প্রতিটি অংশগ্রহণকারীর জন্য নিচের নিয়মাবলী ও ম্যাচ সেটিংস বাধ্যতামূলক।
        </p>
      </header>

      {/* Official Match Settings Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'Match Time', value: '8 Min', sub: 'Standard league duration' },
          { label: 'Injuries', value: 'Off', sub: 'Disabled for fair play' },
          { label: 'Extra Time / Penalty', value: 'Off', sub: 'League stage draws stand' },
          { label: 'Condition', value: 'Normal', sub: 'Equalized squad arrow' },
        ].map((spec) => (
          <div
            key={spec.label}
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
        <div className="glass-panel rounded-xl border border-white/[0.08] p-5 flex items-start gap-3">
          <WifiOff className="h-5 w-5 text-[#F5B700] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="font-semibold text-white text-sm">1 Extra Disconnect Chance</h2>
            <p className="text-xs text-slate-300 leading-relaxed font-bengali">
              যেকোনো স্কোরেই প্রতিটি টিম ১টি অতিরিক্ত সুযোগ পাবে। এরপর আবার ডিসকানেক্ট হলে প্রতিপক্ষ ১-০ গোলে জয়ী।
            </p>
          </div>
        </div>
        <div className="glass-panel rounded-xl border border-white/[0.08] p-5 flex items-start gap-3">
          <Clock className="h-5 w-5 text-[#00F0FF] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="font-semibold text-white text-sm">Rage Quit = Direct Loss</h2>
            <p className="text-xs text-slate-300 leading-relaxed font-bengali">
              ইচ্ছাকৃতভাবে ম্যাচ ত্যাগ করলে কোনো পুনরায় সুযোগ ছাড়াই সরাসরি পরাজয় হিসেবে গণ্য হবে।
            </p>
          </div>
        </div>
        <div className="glass-panel rounded-xl border border-white/[0.08] p-5 flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-[#F5B700] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="font-semibold text-white text-sm">Admin Decision Is Final</h2>
            <p className="text-xs text-slate-300 leading-relaxed font-bengali">
              টুর্নামেন্টের যেকোনো বিতর্কে অ্যাডমিন {snapshot.settings.adminName}-এর সিদ্ধান্তই চূড়ান্ত।
            </p>
          </div>
        </div>
      </section>

      {/* Bangla-First Rule Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {snapshot.rules.map((rule) => (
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
