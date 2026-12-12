import { MatchData } from '../types';

/**
 * Repairs double-encoded UTF-8 mojibake (especially ⚽, 👟, ⚡, ×, 【節X】, 入球：)
 * that was previously written by QuickLogSheet before the UTF-8 fix.
 */
export function sanitizeMojibakeText(text: string): string {
  if (!text) return text;
  return text
    .replace(/âš½Ã—/g, '⚽×')
    .replace(/âš½/g, '⚽')
    .replace(/ðŸ‘ŸÃ—/g, '👟×')
    .replace(/ðŸ‘Ÿ/g, '👟')
    .replace(/ðŸ’Ÿ/g, '👟')
    .replace(/âš¡/g, '⚡')
    .replace(/Â·/g, '·')
    .replace(/â€”/g, '—')
    .replace(/â€“/g, '–')
    .replace(/âˆ’/g, '−')
    .replace(/â€¦/g, '…')
    .replace(/ðŸ†/g, '🏆')
    .replace(/Ã—/g, '×')
    .replace(/ã€ ç¯€(\d+)ã€‘/g, '【節$1】')
    .replace(/ã€ Q(\d+)ã€‘/g, '【Q$1】')
    .replace(/å…¥ç ƒï¼š/g, '入球：')
    .replace(/ã€ /g, '、');
}

export function sanitizeMatchData(match: MatchData): { match: MatchData; changed: boolean } {
  const original = JSON.stringify(match);
  const cleaned = sanitizeMojibakeText(original);
  if (cleaned === original) {
    return { match, changed: false };
  }
  try {
    return { match: JSON.parse(cleaned) as MatchData, changed: true };
  } catch {
    // Fallback: sanitize text fields individually
    return {
      match: {
        ...match,
        dadComment: sanitizeMojibakeText(match.dadComment || ''),
        kidInterview: sanitizeMojibakeText(match.kidInterview || ''),
      },
      changed: true,
    };
  }
}
