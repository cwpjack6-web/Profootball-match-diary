import { MatchData, ProMatchAnalysis, ProQuarterStats, ProGoalAssistEvent, ProDrillItem } from '../types';

export interface ParsedProFixture {
  key: string;
  dateISO: string;       // YYYY-MM-DD (empty if not found in .md)
  displayDate: string;   // e.g. "06 Dec 2026"
  opponent: string;
  analysis: ProMatchAnalysis;
}

const MONTHS: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};

export function parseDateToISO(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  // Already YYYY-MM-DD
  const iso = trimmed.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;

  // "06 Dec 2026" or "6 Sep 2026"
  const dmyText = trimmed.match(/(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})/);
  if (dmyText) {
    const mon = MONTHS[dmyText[2].slice(0, 3).toLowerCase()];
    if (mon) return `${dmyText[3]}-${mon}-${dmyText[1].padStart(2, '0')}`;
  }

  // "06/12/2026" or "06-12-2026"
  const dmyNum = trimmed.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmyNum) {
    return `${dmyNum[3]}-${dmyNum[2].padStart(2, '0')}-${dmyNum[1].padStart(2, '0')}`;
  }
  return '';
}

function normalizePortfolioMatch(m: any, source: ProMatchAnalysis['source']): ParsedProFixture {
  const dateISO = parseDateToISO(m.date || m.dateISO || '');
  const qData: ProQuarterStats[] = Array.isArray(m.qData)
    ? m.qData.map((q: any) => ({
        q: String(q.q || ''),
        seq: Number(q.seq || 0),
        touches: Number(q.touches || 0),
        box: Number(q.box || 0),
        g: Number(q.g || 0),
        s: Number(q.s || 0),
        sot: Number(q.sot || 0),
        a: Number(q.a || 0),
        kp: Number(q.kp || 0),
        pc: Number(q.pc || 0),
        pa: Number(q.pa || 0),
        dw: Number(q.dw || 0),
        da: Number(q.da || 0),
        carry: Number(q.carry || 0),
        press: Number(q.press || 0),
        tkl: Number(q.tkl || 0),
        rec: Number(q.rec || 0),
      }))
    : [];

  const ga: ProGoalAssistEvent[] = Array.isArray(m.ga)
    ? m.ga.map((ev: any) => ({
        q: String(ev.q || ''),
        time: String(ev.time || ''),
        type: ev.type === 'ASSIST' ? 'ASSIST' : 'GOAL',
        en: String(ev.en || ''),
        zh: String(ev.zh || ev.en || ''),
      }))
    : [];

  const analysis: ProMatchAnalysis = {
    source,
    importedAt: Date.now(),
    quartersLabel: m.quarters || '',
    qCount: Number(m.qCount || qData.length || 0),
    kitNoteEn: m.kitNoteEn || '',
    kitNoteZh: m.kitNoteZh || '',
    noteEn: m.noteEn || '',
    noteZh: m.noteZh || '',
    seq: Number(m.seq || 0),
    touches: Number(m.touches || 0),
    box: Number(m.box || 0),
    g: Number(m.g || 0),
    s: Number(m.s || 0),
    sot: Number(m.sot || 0),
    a: Number(m.a || 0),
    preAssists: Number(m.preAssists || 0),
    kp: Number(m.kp || 0),
    pc: Number(m.pc || 0),
    pa: Number(m.pa || 0),
    dw: Number(m.dw || 0),
    da: Number(m.da || 0),
    carry: Number(m.carry || 0),
    press: Number(m.press || 0),
    tkl: Number(m.tkl || 0),
    rec: Number(m.rec || 0),
    qData,
    ga,
    strengths: Array.isArray(m.strengths) ? m.strengths : undefined,
    improvements: Array.isArray(m.improvements) ? m.improvements : undefined,
  };

  return {
    key: `${dateISO || m.id || Math.random().toString(36).slice(2)}_${m.opponent || 'match'}`,
    dateISO,
    displayDate: m.date || dateISO || 'Unknown Date',
    opponent: m.opponent || 'Unknown Opponent',
    analysis,
  };
}

/**
 * Parses:
 * 1) Antigravity Scout Portfolio HTML (extracting `const DATA = {...};`)
 * 2) Antigravity JSON (either `{ matches: [...] }` or a single match object)
 * 3) Antigravity Markdown Scout Report (`Arthur_9_Match_Stats_and_Scout_Report.md`)
 */
export function parseAntigravityInput(content: string, filename = ''): ParsedProFixture[] {
  const trimmed = content.trim();
  if (!trimmed) return [];

  // 1. HTML Portfolio containing `const DATA = {...};`
  if (trimmed.includes('const DATA =') || filename.toLowerCase().endsWith('.html')) {
    const match = trimmed.match(/const\s+DATA\s*=\s*(\{[\s\S]*?\});\s*(?:\n|$)/);
    if (match && match[1]) {
      try {
        const parsed = JSON.parse(match[1]);
        if (Array.isArray(parsed.matches) && parsed.matches.length > 0) {
          return parsed.matches.map((m: any) => normalizePortfolioMatch(m, 'antigravity_html'));
        }
      } catch (e) {
        console.error('Failed to parse HTML DATA block', e);
      }
    }
  }

  // 2. JSON (single match or { matches: [...] })
  if (trimmed.startsWith('{') || trimmed.startsWith('[') || filename.toLowerCase().endsWith('.json')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((m: any) => normalizePortfolioMatch(m, 'antigravity_json'));
      }
      if (Array.isArray(parsed.matches)) {
        return parsed.matches.map((m: any) => normalizePortfolioMatch(m, 'antigravity_json'));
      }
      if (parsed && (parsed.touches !== undefined || parsed.qData !== undefined || parsed.seq !== undefined)) {
        return [normalizePortfolioMatch(parsed, 'antigravity_json')];
      }
    } catch {
      // Fall through to Markdown parser
    }
  }

  // 3. Markdown Scout Report (`Arthur_9_Match_Stats_and_Scout_Report.md`)
  return parseMarkdownScoutReport(trimmed, filename);
}

function extractFirstNumber(cell: string): number {
  const m = cell.replace(/\*\*/g, '').match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

function extractPair(cell: string): [number, number] {
  const clean = cell.replace(/\*\*/g, '');
  const pair = clean.match(/(\d+)\s*\/\s*(\d+)/);
  if (pair) return [Number(pair[1]), Number(pair[2])];
  const single = extractFirstNumber(clean);
  return [single, single];
}

function parseMarkdownScoutReport(md: string, filename: string): ParsedProFixture[] {
  const lines = md.split(/\r?\n/);

  // Try to detect date & opponent from title or first 15 lines
  const headerText = lines.slice(0, 15).join(' ') + ' ' + filename;
  const dateISO = parseDateToISO(headerText);
  const vsMatch = headerText.match(/vs\.?\s+([A-Za-z0-9\s'&-]{2,35}?)(?:\s*[\(\|\-\–\—\n]|$)/i);
  const opponent = vsMatch ? vsMatch[1].trim() : 'Match Report';

  const stats: Record<string, string> = {};
  for (const line of lines) {
    if (!line.trim().startsWith('|')) continue;
    const cols = line.split('|').map((c) => c.trim()).filter(Boolean);
    if (cols.length < 2) continue;
    const label = cols[0].replace(/\*\*/g, '').toLowerCase();
    const totalCell = cols[cols.length - 1];
    stats[label] = totalCell;
  }

  const findStat = (keywords: string[]): string => {
    for (const [k, v] of Object.entries(stats)) {
      if (keywords.some((kw) => k.includes(kw))) return v;
    }
    return '';
  };

  const [pc, pa] = extractPair(findStat(['passes completed', '傳球']));
  const [dw, da] = extractPair(findStat(['1v1', 'dribbles', 'take-on', '突破']));

  // Extract bullet strengths & drills if present
  const strengths: string[] = [];
  const improvements: ProDrillItem[] = [];
  let section: 'none' | 'str' | 'imp' = 'none';
  for (const line of lines) {
    const lower = line.toLowerCase();
    if (lower.includes('strengths') || line.includes('優點')) { section = 'str'; continue; }
    if (lower.includes('improvement') || lower.includes('drills') || line.includes('改進') || line.includes('練習')) { section = 'imp'; continue; }
    if (line.startsWith('## ')) { section = 'none'; continue; }
    const bullet = line.match(/^\s*(?:[-*]|\d+\.)\s+(.+)/);
    if (bullet) {
      const clean = bullet[1].replace(/\*\*/g, '').trim();
      if (section === 'str' && strengths.length < 5) strengths.push(clean);
      if (section === 'imp' && improvements.length < 5) {
        improvements.push({
          id: `drill_${improvements.length + 1}`,
          area: clean.split(/[:：]/)[0] || 'Focus',
          drill: clean,
          completed: false,
        });
      }
    }
  }

  const analysis: ProMatchAnalysis = {
    source: 'antigravity_md',
    importedAt: Date.now(),
    qCount: 4,
    seq: extractFirstNumber(findStat(['action sequences', '動作'])),
    touches: extractFirstNumber(findStat(['on-ball touches', 'total touches', '總觸球'])),
    box: extractFirstNumber(findStat(['opposition box', '禁區觸球'])),
    g: extractFirstNumber(findStat(['goals', '入球'])),
    s: extractFirstNumber(findStat(['total shots', '射門'])),
    sot: extractFirstNumber(findStat(['shots on target', '中目標'])),
    a: extractFirstNumber(findStat(['assists', '助攻'])),
    kp: extractFirstNumber(findStat(['key passes', '關鍵傳球'])),
    pc,
    pa,
    dw,
    da,
    carry: extractFirstNumber(findStat(['progressive carries', '推進'])),
    press: extractFirstNumber(findStat(['high-pressing', 'high press', '逼搶'])),
    tkl: extractFirstNumber(findStat(['tackles', '搶斷'])),
    rec: extractFirstNumber(findStat(['recovery runs', '回防'])),
    qData: [],
    ga: [],
    strengths: strengths.length > 0 ? strengths : undefined,
    improvements: improvements.length > 0 ? improvements : undefined,
    rawReportMd: md,
  };

  if (analysis.touches === 0 && analysis.seq === 0 && !analysis.rawReportMd) return [];

  return [
    {
      key: `${dateISO || Date.now()}_${opponent}`,
      dateISO,
      displayDate: dateISO || 'Manual Match',
      opponent,
      analysis,
    },
  ];
}

/**
 * Automatically pairs parsed Antigravity fixtures against existing MatchData records
 * by exact/near date + fuzzy opponent name.
 */
export function autoMatchFixtureId(
  parsed: ParsedProFixture,
  existingMatches: MatchData[]
): string | null {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const targetOpp = norm(parsed.opponent);

  // 1. Exact date + opponent substring match
  if (parsed.dateISO) {
    const sameDate = existingMatches.filter((m) => m.date === parsed.dateISO);
    if (sameDate.length === 1) return sameDate[0].id;
    const exactOpp = sameDate.find((m) => {
      const mo = norm(m.opponent);
      return mo.includes(targetOpp) || targetOpp.includes(mo);
    });
    if (exactOpp) return exactOpp.id;

    // 2. Within ±2 days + opponent match
    const targetTime = new Date(parsed.dateISO).getTime();
    const nearMatch = existingMatches.find((m) => {
      if (!m.date) return false;
      const diffDays = Math.abs(new Date(m.date).getTime() - targetTime) / 86400000;
      if (diffDays > 2) return false;
      const mo = norm(m.opponent);
      return mo.includes(targetOpp) || targetOpp.includes(mo);
    });
    if (nearMatch) return nearMatch.id;
  }

  return null;
}
