import { ExamRule, Role } from '../types';

export interface RuleTextSegment {
  text: string;
  underlined: boolean;
}

export function shouldShowExamRules(role: Role): boolean {
  return role === 'STUDENT';
}

export function canManageExamRules(role: Role): boolean {
  return role === 'ADMIN';
}

export function sortExamRules(rules: ExamRule[]): ExamRule[] {
  return [...rules].sort((a, b) => a.order - b.order);
}

export function normalizeRuleOrders(rules: ExamRule[]): ExamRule[] {
  return rules.map((rule, idx) => ({
    ...rule,
    order: idx + 1,
  }));
}

export function reorderExamRules(
  rules: ExamRule[],
  fromIndex: number,
  toIndex: number
): ExamRule[] {
  const sorted = sortExamRules(rules);
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= sorted.length ||
    toIndex >= sorted.length ||
    fromIndex === toIndex
  ) {
    return sorted;
  }

  const next = [...sorted];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return normalizeRuleOrders(next);
}

export function validateExamRuleInput(text: string): { valid: boolean; error?: string } {
  const trimmed = text.trim();
  if (!trimmed) {
    return { valid: false, error: 'Rule text cannot be empty.' };
  }
  if (trimmed.length < 5) {
    return { valid: false, error: 'Rule text must be at least 5 characters long.' };
  }
  if (trimmed.length > 600) {
    return { valid: false, error: 'Rule text must be 600 characters or fewer.' };
  }
  return { valid: true };
}

export function parseUnderlinedTermsInput(raw: string): string[] {
  return raw
    .split(',')
    .map((term) => term.trim())
    .filter((term) => term.length > 0);
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parseRuleSegments(
  text: string,
  underlinedTerms: string[] = []
): RuleTextSegment[] {
  const cleanedTerms = Array.from(
    new Set(
      underlinedTerms
        .map((t) => t.trim())
        .filter((t) => t.length > 0)
        .sort((a, b) => b.length - a.length)
    )
  );

  if (cleanedTerms.length === 0) {
    return [{ text, underlined: false }];
  }

  const pattern = new RegExp(`(${cleanedTerms.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern).filter((p) => p.length > 0);
  const lowerTerms = new Set(cleanedTerms.map((t) => t.toLowerCase()));

  return parts.map((part) => ({
    text: part,
    underlined: lowerTerms.has(part.toLowerCase()),
  }));
}
