import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Plus, Save, SlidersHorizontal, ShieldAlert, Trash2 } from 'lucide-react';
import { apiTournamentRepository } from '../../services/repository';
import {
  encodeMatchSpecBody,
  getMatchSpecsFromRules,
  getRegularRules,
  getRuleHighlightsFromRules,
  MATCH_SPEC_CATEGORY,
  RULE_HIGHLIGHT_CATEGORY,
  type MatchSpecItem,
  type RuleHighlightItem,
} from '../../lib/rulesConfig';
import type { RuleItem, TournamentSnapshot } from '../../types/tournament';

interface AdminRulesTabProps {
  snapshot: TournamentSnapshot;
  busy: boolean;
  runAction: (fn: () => Promise<string>) => Promise<void>;
}

export function AdminRulesTab({ snapshot, busy, runAction }: AdminRulesTabProps) {
  const sourceRules = snapshot.allRules ?? snapshot.rules;
  const rulesList = useMemo(() => getRegularRules(sourceRules), [sourceRules]);

  // Editable Official Match Settings Strip (4 cards)
  const initialSpecs = useMemo(() => getMatchSpecsFromRules(sourceRules), [sourceRules]);
  const [specDrafts, setSpecDrafts] = useState<MatchSpecItem[]>(initialSpecs);
  useEffect(() => {
    setSpecDrafts(initialSpecs);
  }, [initialSpecs]);

  // Editable Fair Play & Disconnection Highlights (3 cards)
  const initialHighlights = useMemo(
    () => getRuleHighlightsFromRules(sourceRules, snapshot.settings.adminName),
    [sourceRules, snapshot.settings.adminName],
  );
  const [highlightDrafts, setHighlightDrafts] = useState<RuleHighlightItem[]>(initialHighlights);
  useEffect(() => {
    setHighlightDrafts(initialHighlights);
  }, [initialHighlights]);

  const updateSpec = (slot: number, patch: Partial<MatchSpecItem>) => {
    setSpecDrafts((prev) =>
      prev.map((item) => (item.slot === slot ? { ...item, ...patch } : item)),
    );
  };

  const updateHighlight = (slot: number, patch: Partial<RuleHighlightItem>) => {
    setHighlightDrafts((prev) =>
      prev.map((item) => (item.slot === slot ? { ...item, ...patch } : item)),
    );
  };

  // Add new rule form
  const [order, setOrder] = useState(rulesList.length + 1);
  const [category, setCategory] = useState('General');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [status, setStatus] = useState<'ENABLED' | 'DISABLED'>('ENABLED');

  // Inline card drafts
  const [drafts, setDrafts] = useState<Record<number, RuleItem>>({});

  const getDraft = (r: RuleItem): RuleItem => drafts[r.id] ?? r;
  const patchDraft = (r: RuleItem, patch: Partial<RuleItem>) => {
    const cur = getDraft(r);
    setDrafts((prev) => ({ ...prev, [r.id]: { ...cur, ...patch } }));
  };

  return (
    <div className="space-y-6">
      {/* Editable Official Match Settings Strip (4 top cards on Rules page) */}
      <section className="glass-panel rounded-2xl border border-[#00F0FF]/30 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <SlidersHorizontal className="h-5 w-5 text-[#00F0FF]" aria-hidden="true" />
              Match Settings Cards (Rules Page Top Strip)
            </h2>
            <p className="text-xs text-slate-400">
              Edit Match Time, Injuries, Extra Time / Penalty, and Condition cards shown on the Rules page.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runAction(async () => {
                for (const item of specDrafts) {
                  await apiTournamentRepository.saveRule({
                    id: item.ruleId,
                    displayOrder: item.slot,
                    category: MATCH_SPEC_CATEGORY,
                    title: item.label.trim() || `Setting ${item.slot}`,
                    body: encodeMatchSpecBody(item.value || 'Off', item.sub),
                    status: 'ENABLED',
                  });
                }
                return 'Saved all 4 Match Settings cards.';
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#00F0FF] px-4 py-2 text-xs font-semibold text-[#050811] hover:bg-[#4DF5FF] disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Save All 4 Cards
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {specDrafts.map((item) => (
            <div
              key={item.slot}
              className="rounded-xl bg-[#050811]/70 border border-white/10 p-3.5 space-y-2.5"
            >
              <label className="space-y-1 block">
                <span className="text-slate-400">Label</span>
                <input
                  value={item.label}
                  onChange={(e) => updateSpec(item.slot, { label: e.target.value })}
                  className="w-full rounded-lg bg-[#0B1120] border border-white/15 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#00F0FF]"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-slate-400">Value</span>
                <input
                  value={item.value}
                  onChange={(e) => updateSpec(item.slot, { value: e.target.value })}
                  className="w-full rounded-lg bg-[#0B1120] border border-white/15 px-2.5 py-1.5 text-sm font-bold text-[#00F0FF] focus:outline-none focus:border-[#00F0FF]"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-slate-400">Subtitle</span>
                <input
                  value={item.sub}
                  onChange={(e) => updateSpec(item.slot, { sub: e.target.value })}
                  className="w-full rounded-lg bg-[#0B1120] border border-white/15 px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-[#00F0FF]"
                />
              </label>
            </div>
          ))}
        </div>
      </section>

      {/* Editable Fair Play & Disconnection Highlights (3 cards on Rules page) */}
      <section className="glass-panel rounded-2xl border border-[#F5B700]/30 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-[#F5B700]" aria-hidden="true" />
              Fair Play &amp; Disconnect Highlight Cards
            </h2>
            <p className="text-xs text-slate-400">
              Edit the 3 highlight cards (supports Bangla &amp; English).
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runAction(async () => {
                for (const item of highlightDrafts) {
                  await apiTournamentRepository.saveRule({
                    id: item.ruleId,
                    displayOrder: item.slot,
                    category: RULE_HIGHLIGHT_CATEGORY,
                    title: item.title.trim() || `Highlight ${item.slot}`,
                    body: item.body.trim() || '-',
                    status: 'ENABLED',
                  });
                }
                return 'Saved all 3 Fair Play highlight cards.';
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5B700] px-4 py-2 text-xs font-semibold text-[#050811] hover:bg-[#FFC933] disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Save All 3 Highlights
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
          {highlightDrafts.map((item) => (
            <div
              key={item.slot}
              className="rounded-xl bg-[#050811]/70 border border-white/10 p-3.5 space-y-2.5"
            >
              <label className="space-y-1 block">
                <span className="text-slate-400">Heading #{item.slot}</span>
                <input
                  value={item.title}
                  onChange={(e) => updateHighlight(item.slot, { title: e.target.value })}
                  className="w-full rounded-lg bg-[#0B1120] border border-white/15 px-2.5 py-1.5 text-sm font-semibold text-white focus:outline-none focus:border-[#F5B700]"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-slate-400">Description</span>
                <textarea
                  rows={3}
                  value={item.body}
                  onChange={(e) => updateHighlight(item.slot, { body: e.target.value })}
                  className="w-full rounded-lg bg-[#0B1120] border border-white/15 px-2.5 py-1.5 text-xs text-slate-200 font-bengali focus:outline-none focus:border-[#F5B700]"
                />
              </label>
            </div>
          ))}
        </div>
      </section>

      {/* Add Rule Form */}
      <div className="glass-panel rounded-2xl border border-white/10 p-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
          <Plus className="h-5 w-5 text-[#00F0FF]" aria-hidden="true" />
          Add Tournament Rule
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-300">Display Order</span>
            <input
              type="number"
              min={1}
              value={order}
              onChange={(e) => setOrder(Number(e.target.value))}
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-mono-tabular"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Category</span>
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="General / Match / Fair Play"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Rule Title *</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Short rule heading"
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white font-bengali"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'ENABLED' | 'DISABLED')}
              className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-sm text-white"
            >
              <option value="ENABLED">ENABLED</option>
              <option value="DISABLED">DISABLED</option>
            </select>
          </label>
        </div>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          placeholder="Rule description (supports Bangla & English)..."
          className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2.5 text-sm text-white font-bengali"
        />
        <button
          disabled={busy || !title.trim() || !body.trim()}
          onClick={() =>
            void runAction(async () => {
              await apiTournamentRepository.saveRule({
                displayOrder: order,
                category: category.trim() || 'General',
                title: title.trim(),
                body: body.trim(),
                status,
              });
              setTitle('');
              setBody('');
              setOrder(rulesList.length + 2);
              return 'New rule added.';
            })
          }
          className="rounded-lg bg-[#00F0FF] px-5 py-2 text-sm font-semibold text-[#050811] hover:bg-[#4DF5FF] disabled:opacity-50 cursor-pointer"
        >
          Add Rule
        </button>
      </div>

      {/* Inline Rule Cards */}
      <section className="space-y-3">
        <h3 className="font-display text-xl font-bold text-white flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-[#F5B700]" aria-hidden="true" />
          Manage Existing Rules ({rulesList.length})
        </h3>
        {rulesList.map((r) => {
          const d = getDraft(r);
          return (
            <article
              key={r.id}
              className={`glass-panel rounded-xl border p-5 space-y-3 ${
                d.status === 'DISABLED' ? 'border-white/5 opacity-75' : 'border-white/10'
              }`}
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
                <input
                  type="number"
                  min={1}
                  value={d.displayOrder}
                  onChange={(e) => patchDraft(r, { displayOrder: Number(e.target.value) })}
                  aria-label={`Rule ${r.id} order`}
                  className="sm:col-span-1 rounded-lg bg-[#050811] border border-white/15 px-2.5 py-2 font-mono-tabular text-white"
                />
                <input
                  value={d.category}
                  onChange={(e) => patchDraft(r, { category: e.target.value })}
                  aria-label={`Rule ${r.id} category`}
                  className="sm:col-span-2 rounded-lg bg-[#050811] border border-white/15 px-2.5 py-2 text-slate-200"
                />
                <input
                  value={d.title}
                  onChange={(e) => patchDraft(r, { title: e.target.value })}
                  aria-label={`Rule ${r.id} title`}
                  className="sm:col-span-6 rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-white font-semibold font-bengali"
                />
                <select
                  value={d.status}
                  onChange={(e) =>
                    patchDraft(r, { status: e.target.value as 'ENABLED' | 'DISABLED' })
                  }
                  aria-label={`Rule ${r.id} status`}
                  className="sm:col-span-3 rounded-lg bg-[#050811] border border-white/15 px-2.5 py-2 text-white"
                >
                  <option value="ENABLED">ENABLED</option>
                  <option value="DISABLED">DISABLED</option>
                </select>
              </div>
              <textarea
                value={d.body}
                onChange={(e) => patchDraft(r, { body: e.target.value })}
                rows={2}
                aria-label={`Rule ${r.id} body`}
                className="w-full rounded-lg bg-[#050811] border border-white/15 px-3 py-2 text-xs text-slate-200 font-bengali"
              />
              <div className="flex items-center justify-end gap-3">
                <button
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      await apiTournamentRepository.saveRule({
                        id: r.id,
                        displayOrder: d.displayOrder,
                        category: d.category,
                        title: d.title,
                        body: d.body,
                        status: d.status === 'DISABLED' ? 'DISABLED' : 'ENABLED',
                      });
                      return `Rule #${d.displayOrder} saved.`;
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5B700]/20 border border-[#F5B700]/40 px-3.5 py-1.5 text-xs font-semibold text-[#F5B700] hover:bg-[#F5B700]/30 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  Save
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      await apiTournamentRepository.deleteRule(r.id);
                      return `Deleted rule "${r.title}".`;
                    })
                  }
                  aria-label={`Delete rule ${r.title}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </button>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
