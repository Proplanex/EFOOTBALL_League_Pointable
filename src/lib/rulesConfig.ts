import type { RuleItem } from '../types/tournament';

export const MATCH_SPEC_CATEGORY = '__MATCH_SPEC__';
export const RULE_HIGHLIGHT_CATEGORY = '__RULE_HIGHLIGHT__';

export interface MatchSpecItem {
  slot: number; // 1..4
  ruleId: number | null;
  label: string;
  value: string;
  sub: string;
}

export interface RuleHighlightItem {
  slot: number; // 1..3
  ruleId: number | null;
  title: string;
  body: string;
}

export function isReservedRuleCategory(category: string): boolean {
  return category === MATCH_SPEC_CATEGORY || category === RULE_HIGHLIGHT_CATEGORY;
}

export function getDefaultMatchSpecs(): MatchSpecItem[] {
  return [
    { slot: 1, ruleId: null, label: 'Match Time', value: '8 Min', sub: 'Standard league duration' },
    { slot: 2, ruleId: null, label: 'Injuries', value: 'Off', sub: 'Disabled for fair play' },
    { slot: 3, ruleId: null, label: 'Extra Time / Penalty', value: 'Off', sub: 'League stage draws stand' },
    { slot: 4, ruleId: null, label: 'Condition', value: 'Normal', sub: 'Equalized squad arrow' },
  ];
}

export function getDefaultRuleHighlights(adminName: string): RuleHighlightItem[] {
  return [
    {
      slot: 1,
      ruleId: null,
      title: '1 Extra Disconnect Chance',
      body: 'যেকোনো স্কোরেই প্রতিটি টিম ১টি অতিরিক্ত সুযোগ পাবে। এরপর আবার ডিসকানেক্ট হলে প্রতিপক্ষ ১-০ গোলে জয়ী।',
    },
    {
      slot: 2,
      ruleId: null,
      title: 'Rage Quit = Direct Loss',
      body: 'ইচ্ছাকৃতভাবে ম্যাচ ত্যাগ করলে কোনো পুনরায় সুযোগ ছাড়াই সরাসরি পরাজয় হিসেবে গণ্য হবে।',
    },
    {
      slot: 3,
      ruleId: null,
      title: 'Admin Decision Is Final',
      body: `টুর্নামেন্টের যেকোনো বিতর্কে অ্যাডমিন ${adminName || 'Tournament Admin'}-এর সিদ্ধান্তই চূড়ান্ত।`,
    },
  ];
}

function parseMatchSpecBody(raw: string, fallback: { value: string; sub: string }) {
  try {
    const parsed = JSON.parse(raw) as { value?: unknown; sub?: unknown };
    if (parsed && typeof parsed === 'object') {
      return {
        value: typeof parsed.value === 'string' && parsed.value.trim() ? parsed.value : fallback.value,
        sub: typeof parsed.sub === 'string' ? parsed.sub : fallback.sub,
      };
    }
  } catch {
    // Plain-text fallback
  }
  return {
    value: raw.trim() || fallback.value,
    sub: fallback.sub,
  };
}

export function encodeMatchSpecBody(value: string, sub: string): string {
  return JSON.stringify({ value: value.trim(), sub: sub.trim() });
}

export function getMatchSpecsFromRules(allRules: RuleItem[]): MatchSpecItem[] {
  const defaults = getDefaultMatchSpecs();
  const saved = allRules.filter((r) => r.category === MATCH_SPEC_CATEGORY);
  return defaults.map((def) => {
    const match = saved.find((r) => r.displayOrder === def.slot);
    if (!match) return def;
    const parsed = parseMatchSpecBody(match.body, def);
    return {
      slot: def.slot,
      ruleId: match.id,
      label: match.title || def.label,
      value: parsed.value,
      sub: parsed.sub,
    };
  });
}

export function getRuleHighlightsFromRules(
  allRules: RuleItem[],
  adminName: string,
): RuleHighlightItem[] {
  const defaults = getDefaultRuleHighlights(adminName);
  const saved = allRules.filter((r) => r.category === RULE_HIGHLIGHT_CATEGORY);
  return defaults.map((def) => {
    const match = saved.find((r) => r.displayOrder === def.slot);
    if (!match) return def;
    return {
      slot: def.slot,
      ruleId: match.id,
      title: match.title || def.title,
      body: match.body || def.body,
    };
  });
}

export function getRegularRules(allRules: RuleItem[]): RuleItem[] {
  return allRules.filter((r) => !isReservedRuleCategory(r.category));
}
