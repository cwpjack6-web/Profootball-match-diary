import React, { useState } from 'react';
import { MatchData, ProMatchAnalysis } from '../types';
import { useLanguage } from '../context/LanguageContext';

interface HexTrait {
  en: string;
  zh: string;
  pct: number;
  sub: string;
}

const HexTraitsSVG: React.FC<{ traits: HexTrait[]; language: string }> = ({ traits, language }) => {
  const W = 400, H = 265, cx = W / 2, cy = H / 2 + 4, R = 82;
  const angles = [-90, -30, 30, 90, 150, 210].map((a) => (a * Math.PI) / 180);
  const pt = (r: number, ang: number): [number, number] => [cx + r * Math.cos(ang), cy + r * Math.sin(ang)];

  const labelPos = [
    { x: cx - 56, y: cy - R - 16, align: 'end' as const },
    { x: cx + 56, y: cy - R - 16, align: 'start' as const },
    { x: cx + R + 12, y: cy - 3, align: 'start' as const },
    { x: cx + 56, y: cy + R + 14, align: 'start' as const },
    { x: cx - 56, y: cy + R + 14, align: 'end' as const },
    { x: cx - R - 12, y: cy - 3, align: 'end' as const },
  ];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[380px] h-auto mx-auto block">
      <defs>
        <radialGradient id="pfmdHexGrad" cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#be123c" stopOpacity="0.88" />
        </radialGradient>
      </defs>
      {[1, 0.66, 0.33].map((scale, idx) => (
        <polygon
          key={scale}
          points={angles.map((a) => pt(R * scale, a).map((n) => n.toFixed(1)).join(',')).join(' ')}
          fill={idx === 0 ? '#1b1d24' : 'none'}
          stroke={`rgba(148,163,184,${idx === 0 ? 0.35 : 0.16})`}
          strokeWidth="1.2"
        />
      ))}
      {traits.map((tr, i) => {
        const a1 = angles[(i + 5) % 6];
        const a2 = angles[i];
        const r = R * Math.max(0.08, Math.min(1, tr.pct / 100));
        const p1 = pt(r, a1);
        const p2 = pt(r, a2);
        const fillOpacity = tr.pct >= 75 ? 0.92 : tr.pct >= 55 ? 0.72 : 0.45;
        return (
          <polygon
            key={tr.en}
            points={`${cx},${cy} ${p1[0].toFixed(1)},${p1[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`}
            fill="url(#pfmdHexGrad)"
            fillOpacity={fillOpacity}
            stroke="#0c0f17"
            strokeWidth="1.5"
          >
            <title>{`${language === 'zh' ? tr.zh : tr.en}: ${tr.pct}% (${tr.sub})`}</title>
          </polygon>
        );
      })}
      {angles.map((a, i) => {
        const p = pt(R, a);
        return (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={p[0].toFixed(1)}
            y2={p[1].toFixed(1)}
            stroke="rgba(255,255,255,0.18)"
            strokeWidth="1"
          />
        );
      })}
      <circle cx={cx} cy={cy} r="4.5" fill="#14151a" stroke="rgba(255,255,255,0.3)" strokeWidth="1.2" />
      {traits.map((tr, i) => {
        const lp = labelPos[i];
        return (
          <g key={tr.en}>
            <text x={lp.x} y={lp.y} fill="#f8fafc" fontSize="10.5" fontWeight="700" textAnchor={lp.align}>
              {language === 'zh' ? tr.zh : tr.en}
            </text>
            <text x={lp.x} y={lp.y + 13} fill="#94a3b8" fontSize="9.8" fontWeight="600" textAnchor={lp.align}>
              {tr.pct}% <tspan fill="#64748b" fontSize="8.5">({tr.sub})</tspan>
            </text>
          </g>
        );
      })}
    </svg>
  );
};

interface ButterflyRow {
  label: string;
  left: number;
  right: number;
  onClick?: () => void;
}

const ButterflySVG: React.FC<{ rows: ButterflyRow[] }> = ({ rows }) => {
  if (rows.length === 0) return null;
  const W = 460, rowH = rows.length <= 4 ? 34 : 26, padT = 8, padB = 18, midW = 52;
  const H = padT + rows.length * rowH + padB;
  const sideW = (W - midW - 44) / 2;
  const leftAxis = 22 + sideW;
  const rightAxis = leftAxis + midW;
  const maxL = Math.max(5, Math.ceil(Math.max(...rows.map((r) => r.left)) / 5) * 5);
  const maxR = Math.max(5, Math.ceil(Math.max(...rows.map((r) => r.right)) / 5) * 5);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block">
      <defs>
        <linearGradient id="pfmdBfRight" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#a3e635" />
          <stop offset="100%" stopColor="#06b6d4" />
        </linearGradient>
      </defs>
      {rows.map((r, i) => {
        const y = padT + i * rowH + 4;
        const bh = rows.length <= 4 ? 20 : 15;
        const lw = r.left ? Math.max(4, (r.left / maxL) * sideW) : 0;
        const rw = r.right ? Math.max(4, (r.right / maxR) * sideW) : 0;
        return (
          <g key={r.label + i} onClick={r.onClick} className={r.onClick ? 'cursor-pointer hover:opacity-85' : ''}>
            <rect x={leftAxis - lw} y={y} width={lw} height={bh} rx="3" fill="#64748b" />
            <text x={leftAxis - lw - 5} y={y + bh - 4} fill="#cbd5e1" fontSize="10" fontWeight="700" textAnchor="end">
              {r.left}
            </text>
            <text x={leftAxis + midW / 2} y={y + bh - 4} fill="#f4d35e" fontSize="10" fontWeight="800" textAnchor="middle">
              {r.label}
            </text>
            <rect x={rightAxis} y={y} width={rw} height={bh} rx="3" fill="url(#pfmdBfRight)" />
            <text x={rightAxis + rw + 5} y={y + bh - 4} fill="#f8fafc" fontSize="10" fontWeight="800" textAnchor="start">
              {r.right}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

// ── Single Match Pro Telemetry Card (inside MatchTimeline) ───────────────────

export const ProTelemetryPanel: React.FC<{
  analysis: ProMatchAnalysis;
  onToggleDrill?: (drillId: string) => void;
}> = ({ analysis, onToggleDrill }) => {
  const { language } = useLanguage();
  const [expanded, setExpanded] = useState(false);

  const shotPct = analysis.s ? Math.round((analysis.sot / analysis.s) * 100) : 0;
  const passPct = analysis.pa ? Math.round((analysis.pc / analysis.pa) * 100) : 0;
  const dribPct = analysis.da ? Math.round((analysis.dw / analysis.da) * 100) : 0;
  const convPct = analysis.s ? Math.round((analysis.g / analysis.s) * 100) : 0;
  const qCount = Math.max(1, analysis.qCount || analysis.qData.length || 2);
  const defTotal = analysis.press + analysis.tkl + analysis.rec;
  const defRate = Math.min(100, Math.round((defTotal / (qCount * 14)) * 100));
  const progRate = Math.min(100, Math.round(((analysis.carry + analysis.dw) / (qCount * 7)) * 100));

  const traits: HexTrait[] = [
    { en: 'Shot Acc', zh: '射門中目標', pct: shotPct, sub: `${analysis.sot}/${analysis.s}` },
    { en: 'Pass Comp', zh: '傳球成功', pct: passPct, sub: `${analysis.pc}/${analysis.pa}` },
    { en: '1v1 Won', zh: '1v1 突破', pct: dribPct, sub: `${analysis.dw}/${analysis.da}` },
    { en: 'Def. Rate', zh: '防守覆蓋', pct: defRate, sub: `${defTotal}` },
    { en: 'Goal Conv', zh: '入球轉化', pct: convPct, sub: `${analysis.g}/${analysis.s}` },
    { en: 'Progress', zh: '推進帶球', pct: progRate, sub: `${analysis.carry}` },
  ];

  const summaryNote = language === 'zh' ? analysis.noteZh || analysis.noteEn : analysis.noteEn || analysis.noteZh;

  return (
    <div
      className="mt-3 rounded-xl overflow-hidden border border-slate-800 bg-[#0f1420] text-slate-100 shadow-md"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header Strip */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between bg-gradient-to-r from-[#161d2f] to-[#101522] border-b border-slate-800/80 text-left"
      >
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          <span className="text-[11px] font-black tracking-wide uppercase text-amber-300">
            {language === 'zh' ? 'AI Pro 影片數據' : 'AI Pro Video Telemetry'}
          </span>
          {analysis.quartersLabel && (
            <span className="text-[10px] text-slate-400 font-semibold hidden sm:inline">
              · {analysis.quartersLabel}
            </span>
          )}
        </div>
        <span className="text-[10px] font-bold text-emerald-300 flex items-center gap-1">
          {expanded
            ? (language === 'zh' ? '收起圖表' : 'Hide Charts')
            : (language === 'zh' ? '展開雷達圖 & 明細' : 'Charts & Ledger')}
          <i className={`fas fa-chevron-${expanded ? 'up' : 'down'} text-[9px]`} />
        </span>
      </button>

      {/* Compact FotMob Summary Strip (always visible) */}
      <div className="grid grid-cols-5 gap-1 p-2.5 text-center bg-[#14171f]">
        <div>
          <div className="text-sm font-black text-white">{analysis.touches}</div>
          <div className="text-[9px] text-slate-400 font-bold">
            {language === 'zh' ? `觸球(${analysis.box}禁)` : `Touch(${analysis.box}B)`}
          </div>
        </div>
        <div>
          <div className="text-sm font-black text-amber-300">
            {analysis.sot}/{analysis.s}
          </div>
          <div className="text-[9px] text-slate-400 font-bold">
            {language === 'zh' ? '射中目標' : 'Shots OT'}
          </div>
        </div>
        <div>
          <div className="text-sm font-black text-emerald-400">{passPct}%</div>
          <div className="text-[9px] text-slate-400 font-bold">
            {language === 'zh' ? `傳球 ${analysis.pc}/${analysis.pa}` : `Pass ${analysis.pc}/${analysis.pa}`}
          </div>
        </div>
        <div>
          <div className="text-sm font-black text-sky-400">{dribPct}%</div>
          <div className="text-[9px] text-slate-400 font-bold">
            {language === 'zh' ? `過人 ${analysis.dw}/${analysis.da}` : `1v1 ${analysis.dw}/${analysis.da}`}
          </div>
        </div>
        <div>
          <div className="text-sm font-black text-lime-400">{defTotal}</div>
          <div className="text-[9px] text-slate-400 font-bold">
            {language === 'zh' ? '逼搶/斷/防' : 'Def Acts'}
          </div>
        </div>
      </div>

      {/* Expandable Charts, Quarter Ledger, G/A Cards & FA Drills */}
      {expanded && (
        <div className="p-3 space-y-3 border-t border-slate-800/70">
          {summaryNote && (
            <p className="text-xs text-slate-300 leading-relaxed bg-slate-900/70 border-l-2 border-emerald-400 pl-2.5 py-1.5 rounded-r">
              {summaryNote}
            </p>
          )}

          {/* Hex Traits */}
          <div className="bg-[#14151a] rounded-xl p-2.5 border border-slate-800">
            <div className="text-[11px] font-black text-slate-200 mb-1">
              {language === 'zh' ? '單場 6 維實戰剖面' : 'Single-Match 6-Trait Profile'}
            </div>
            <HexTraitsSVG traits={traits} language={language} />
          </div>

          {/* Quarter-by-Quarter Butterfly */}
          {analysis.qData.length > 0 && (
            <div className="bg-[#121622] rounded-xl p-2.5 border border-slate-800">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-black text-slate-200">
                  {language === 'zh' ? '各節防守 vs 進攻威脅' : 'Quarter Defense vs Attack'}
                </span>
                <div className="flex gap-2 text-[9px] text-slate-400 font-bold">
                  <span><i className="fas fa-square text-slate-500 mr-1" />{language === 'zh' ? '防守' : 'Def'}</span>
                  <span><i className="fas fa-square text-lime-400 mr-1" />{language === 'zh' ? '進攻' : 'Atk'}</span>
                </div>
              </div>
              <ButterflySVG
                rows={analysis.qData.map((q) => ({
                  label: q.q,
                  left: q.press + q.tkl + q.rec,
                  right: q.s + q.kp + q.dw + q.carry,
                }))}
              />
            </div>
          )}

          {/* Quarter Table */}
          {analysis.qData.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full text-[10px] text-center border-collapse">
                <thead className="bg-slate-900 text-slate-400">
                  <tr>
                    <th className="py-1.5 px-1.5 text-left">Q</th>
                    <th className="py-1.5 px-1">{language === 'zh' ? '觸(禁)' : 'T(B)'}</th>
                    <th className="py-1.5 px-1">G/A</th>
                    <th className="py-1.5 px-1">{language === 'zh' ? '射(中)' : 'S(OT)'}</th>
                    <th className="py-1.5 px-1">{language === 'zh' ? '傳' : 'Pass'}</th>
                    <th className="py-1.5 px-1">1v1</th>
                    <th className="py-1.5 px-1">{language === 'zh' ? '逼/斷/防' : 'P/T/R'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {analysis.qData.map((q) => (
                    <tr key={q.q} className="text-slate-200">
                      <td className="py-1.5 px-1.5 text-left font-black text-amber-300">{q.q}</td>
                      <td className="py-1.5 px-1">{q.touches}({q.box})</td>
                      <td className="py-1.5 px-1 font-bold text-emerald-400">{q.g}/{q.a}</td>
                      <td className="py-1.5 px-1">{q.s}({q.sot})</td>
                      <td className="py-1.5 px-1">{q.pc}/{q.pa}</td>
                      <td className="py-1.5 px-1">{q.dw}/{q.da}</td>
                      <td className="py-1.5 px-1">{q.press}/{q.tkl}/{q.rec}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Verified G/A Moments */}
          {analysis.ga.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-black text-amber-300 uppercase tracking-wider">
                {language === 'zh' ? `核實入球與助攻 (${analysis.ga.length})` : `Verified Goals & Assists (${analysis.ga.length})`}
              </div>
              {analysis.ga.map((ev, i) => (
                <div key={i} className="flex items-start gap-2 bg-slate-900/70 border border-slate-800 rounded-lg p-2">
                  <span
                    className={`text-[9px] font-black px-1.5 py-0.5 rounded shrink-0 ${
                      ev.type === 'GOAL'
                        ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                        : 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/40'
                    }`}
                  >
                    {ev.type === 'GOAL' ? (language === 'zh' ? '入球' : 'GOAL') : (language === 'zh' ? '助攻' : 'ASSIST')}
                  </span>
                  <div className="text-[11px] leading-snug">
                    <span className="font-bold text-white mr-1.5">{ev.q} · {ev.time}</span>
                    <span className="text-slate-300">{language === 'zh' ? ev.zh : ev.en}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* FA Four-Corner Drills Checklist */}
          {analysis.improvements && analysis.improvements.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-black text-sky-400 uppercase tracking-wider">
                {language === 'zh' ? 'UK FA 5 分鐘公園練習清單' : 'UK FA 5-Min Park Drills'}
              </div>
              {analysis.improvements.map((item) => (
                <label
                  key={item.id}
                  className="flex items-start gap-2 bg-slate-900/70 border border-slate-800 rounded-lg p-2 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(item.completed)}
                    onChange={() => onToggleDrill && onToggleDrill(item.id)}
                    className="mt-0.5 accent-emerald-500"
                  />
                  <span className={`text-[11px] ${item.completed ? 'line-through text-slate-500' : 'text-slate-200'}`}>
                    {item.drill}
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ── Season Pro Overview Card (inside AnalyticsDashboard) ─────────────────────

export const ProSeasonOverview: React.FC<{
  matches: MatchData[];
  onNavigateToMatch?: (matchId: string) => void;
}> = ({ matches, onNavigateToMatch }) => {
  const { language } = useLanguage();
  const [compareOverlay, setCompareOverlay] = useState(true);
  const [qMode, setQMode] = useState<'avg' | 'total'>('avg');

  const proMatches = matches
    .filter((m) => Boolean(m.proAnalysis))
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  if (proMatches.length === 0) return null;

  const sumGroup = (arr: MatchData[]) =>
    arr.reduce(
      (acc, m) => {
        const p = m.proAnalysis!;
        acc.q += p.qCount || p.qData.length || 0;
        acc.touches += p.touches;
        acc.box += p.box;
        acc.g += p.g;
        acc.a += p.a;
        acc.s += p.s;
        acc.sot += p.sot;
        acc.pc += p.pc;
        acc.pa += p.pa;
        acc.dw += p.dw;
        acc.da += p.da;
        acc.carry += p.carry;
        acc.press += p.press;
        acc.tkl += p.tkl;
        acc.rec += p.rec;
        return acc;
      },
      { q: 0, touches: 0, box: 0, g: 0, a: 0, s: 0, sot: 0, pc: 0, pa: 0, dw: 0, da: 0, carry: 0, press: 0, tkl: 0, rec: 0 }
    );

  const buildTraits = (arr: MatchData[]): HexTrait[] => {
    const t = sumGroup(arr);
    const shotPct = t.s ? Math.round((t.sot / t.s) * 100) : 0;
    const passPct = t.pa ? Math.round((t.pc / t.pa) * 100) : 0;
    const dribPct = t.da ? Math.round((t.dw / t.da) * 100) : 0;
    const convPct = t.s ? Math.round((t.g / t.s) * 100) : 0;
    const defTotal = t.press + t.tkl + t.rec;
    const defRate = Math.min(100, Math.round((defTotal / Math.max(1, t.q * 11)) * 100));
    const progRate = Math.min(100, Math.round(((t.carry + t.dw) / Math.max(1, t.q * 6)) * 100));
    return [
      { en: 'Shot Accuracy', zh: '射門中目標率', pct: shotPct, sub: `${t.sot}/${t.s}` },
      { en: 'Pass Completion', zh: '傳球成功率', pct: passPct, sub: `${t.pc}/${t.pa}` },
      { en: '1v1 Take-Ons', zh: '1v1 突破成功', pct: dribPct, sub: `${t.dw}/${t.da}` },
      { en: 'Def. Work Rate', zh: '防守逼搶覆蓋', pct: defRate, sub: `${defTotal}` },
      { en: 'Goal Conversion', zh: '射門轉化入球', pct: convPct, sub: `${t.g}/${t.s}` },
      { en: 'Ball Progression', zh: '持球推進威脅', pct: progRate, sub: `${t.carry}` },
    ];
  };

  const totals = sumGroup(proMatches);
  const shotPct = totals.s ? Math.round((totals.sot / totals.s) * 100) : 0;
  const half = Math.max(1, Math.floor(proMatches.length / 2));
  const earlyTraits = buildTraits(proMatches.slice(0, half));
  const recentTraits = buildTraits(proMatches.slice(proMatches.length - half));
  const allTraits = buildTraits(proMatches);

  // Q1-Q4 High-Pressing + Defensive Engine (Fair Per-Played-Quarter Average vs Total!)
  const qStats = ['Q1', 'Q2', 'Q3', 'Q4'].map((qLabel) => {
    let pressTotal = 0;
    let defTotal = 0;
    let playedCount = 0;
    proMatches.forEach((m) => {
      const qEntry = m.proAnalysis?.qData?.find((qd) => qd.q.toUpperCase() === qLabel);
      if (qEntry) {
        playedCount += 1;
        pressTotal += qEntry.press;
        defTotal += qEntry.press + qEntry.tkl + qEntry.rec;
      }
    });
    return {
      q: qLabel,
      playedCount,
      pressTotal,
      defTotal,
      pressAvg: playedCount > 0 ? pressTotal / playedCount : 0,
      defAvg: playedCount > 0 ? defTotal / playedCount : 0,
    };
  });
  const hasQuarterBreakdown = qStats.some((q) => q.playedCount > 0);
  const maxQVal = Math.max(1, ...qStats.map((q) => (qMode === 'avg' ? q.defAvg : q.defTotal)));

  // Dual Hexagon SVG renderer
  const renderDualHex = () => {
    const W = 400, H = 265, cx = W / 2, cy = H / 2 + 4, R = 82;
    const angles = [-90, -30, 30, 90, 150, 210].map((a) => (a * Math.PI) / 180);
    const pt = (r: number, ang: number): [number, number] => [cx + r * Math.cos(ang), cy + r * Math.sin(ang)];
    const poly = (trs: HexTrait[]) =>
      trs.map((tr, i) => pt(R * Math.max(0.1, tr.pct / 100), angles[i]).map((n) => n.toFixed(1)).join(',')).join(' ');
    const labelPos = [
      { x: cx, y: cy - R - 14, align: 'middle' as const },
      { x: cx + R + 10, y: cy - R / 2, align: 'start' as const },
      { x: cx + R + 10, y: cy + R / 2 + 6, align: 'start' as const },
      { x: cx, y: cy + R + 20, align: 'middle' as const },
      { x: cx - R - 10, y: cy + R / 2 + 6, align: 'end' as const },
      { x: cx - R - 10, y: cy - R / 2, align: 'end' as const },
    ];
    const activeTraits = compareOverlay && proMatches.length >= 2 ? recentTraits : allTraits;

    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[390px] h-auto mx-auto block">
        {[1, 0.66, 0.33].map((scale, idx) => (
          <polygon
            key={scale}
            points={angles.map((a) => pt(R * scale, a).map((n) => n.toFixed(1)).join(',')).join(' ')}
            fill={idx === 0 ? '#181c28' : 'none'}
            stroke="rgba(148,163,184,0.22)"
            strokeWidth="1.2"
          />
        ))}
        {angles.map((a, i) => {
          const p = pt(R, a);
          return <line key={i} x1={cx} y1={cy} x2={p[0]} y2={p[1]} stroke="rgba(255,255,255,0.14)" strokeWidth="1" />;
        })}
        {compareOverlay && proMatches.length >= 2 && (
          <polygon
            points={poly(earlyTraits)}
            fill="#94a3b8"
            fillOpacity="0.18"
            stroke="#94a3b8"
            strokeDasharray="4,3"
            strokeWidth="2"
          />
        )}
        <polygon
          points={poly(activeTraits)}
          fill="#f43f5e"
          fillOpacity="0.38"
          stroke="#fb7185"
          strokeWidth="2.5"
        />
        {activeTraits.map((tr, i) => (
          <g key={tr.en}>
            <text x={labelPos[i].x} y={labelPos[i].y} fill="#f8fafc" fontSize="10.5" fontWeight="700" textAnchor={labelPos[i].align}>
              {language === 'zh' ? tr.zh : tr.en}
            </text>
            <text x={labelPos[i].x} y={labelPos[i].y + 12} fill="#94a3b8" fontSize="9.5" fontWeight="600" textAnchor={labelPos[i].align}>
              {tr.pct}% ({tr.sub})
            </text>
          </g>
        ))}
      </svg>
    );
  };

  return (
    <div className="bg-[#0f1420] text-slate-100 rounded-2xl p-4 shadow-lg border border-slate-800 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-amber-300 text-xs font-black uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            {language === 'zh' ? 'AI Pro 影片數據中心' : 'AI Pro Video Analytics Hub'}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {language === 'zh'
              ? `已核實 ${proMatches.length} 場比賽（共 ${totals.q} 節實戰影片統計）`
              : `${proMatches.length} verified matches (${totals.q} quarters audited)`}
          </p>
        </div>
        <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-black px-2.5 py-1 rounded-full shrink-0">
          {((totals.g + totals.a) / proMatches.length).toFixed(2)} G+A/M
        </span>
      </div>

      {/* FotMob Summary Strip */}
      <div className="grid grid-cols-4 gap-2 bg-[#14171f] rounded-xl p-3 text-center border border-slate-800">
        <div>
          <div className="text-lg font-black text-amber-300">{totals.g}</div>
          <div className="text-[10px] text-slate-400 font-bold">{language === 'zh' ? '核實入球' : 'Goals'}</div>
        </div>
        <div>
          <div className="text-lg font-black text-emerald-400">{totals.a}</div>
          <div className="text-[10px] text-slate-400 font-bold">{language === 'zh' ? '核實助攻' : 'Assists'}</div>
        </div>
        <div>
          <div className="text-lg font-black text-white">{totals.touches}</div>
          <div className="text-[10px] text-slate-400 font-bold">
            {language === 'zh' ? `觸球(${totals.box}禁)` : `Touch(${totals.box}B)`}
          </div>
        </div>
        <div>
          <div className="text-lg font-black text-sky-400">{shotPct}%</div>
          <div className="text-[10px] text-slate-400 font-bold">{language === 'zh' ? '中目標率' : 'Shot Acc'}</div>
        </div>
      </div>

      {/* Dual-Layer Hex Traits */}
      <div className="bg-[#14151a] rounded-xl p-3 border border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <div>
            <div className="text-xs font-black text-white">
              {language === 'zh' ? '6 維實戰能力進化圖' : '6-Trait Player Evolution'}
            </div>
            <div className="text-[10px] text-slate-400">
              {compareOverlay && proMatches.length >= 2
                ? (language === 'zh' ? `虛線：初期 ${half} 場 ｜ 紅線：近期 ${half} 場` : `Dashed: Early ${half} | Solid: Recent ${half}`)
                : (language === 'zh' ? '全季合併真實比率' : 'Combined verified ratios')}
            </div>
          </div>
          {proMatches.length >= 2 && (
            <button
              type="button"
              onClick={() => setCompareOverlay((v) => !v)}
              className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700"
            >
              {compareOverlay
                ? (language === 'zh' ? '切去：全季合併' : 'Show Combined')
                : (language === 'zh' ? '切去：初期 vs 近期' : 'Compare Early vs Recent')}
            </button>
          )}
        </div>
        {renderDualHex()}
      </div>

      {/* Q1-Q4 Defensive Engine with Per-Played-Quarter Average vs Total Toggle */}
      {hasQuarterBreakdown && (
        <div className="bg-[#141722] rounded-xl p-3 border border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-black text-white">
                {language === 'zh' ? '🔋 Q1–Q4 分節防守與逼搶強度' : '🔋 Q1–Q4 Defensive & Pressing Engine'}
              </div>
              <div className="text-[10px] text-slate-400">
                {qMode === 'avg'
                  ? (language === 'zh' ? '只計算實際出場節數之平均（避免後備拉低 Q1）' : 'Per played quarter (fair when starting on bench)')
                  : (language === 'zh' ? '累計總防守行動（逼搶＋搶斷＋回防）' : 'Total defensive actions (Press + Tkl + Rec)')}
              </div>
            </div>
            <div className="flex bg-slate-900 rounded-lg p-0.5 border border-slate-700">
              <button
                type="button"
                onClick={() => setQMode('avg')}
                className={`px-2 py-1 rounded text-[10px] font-bold transition-colors ${
                  qMode === 'avg' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {language === 'zh' ? '每出場節平均' : 'Avg / Q'}
              </button>
              <button
                type="button"
                onClick={() => setQMode('total')}
                className={`px-2 py-1 rounded text-[10px] font-bold transition-colors ${
                  qMode === 'total' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {language === 'zh' ? '總數' : 'Total'}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {qStats.map((qs) => {
              const val = qMode === 'avg' ? qs.defAvg : qs.defTotal;
              const pct = qs.playedCount > 0 ? Math.max(14, Math.round((val / maxQVal) * 100)) : 4;
              return (
                <div key={qs.q} className="bg-[#0b0e16] border border-slate-800 rounded-xl p-2 flex flex-col items-center gap-1">
                  <span className="text-xs font-black text-amber-300">
                    {qs.playedCount > 0 ? (qMode === 'avg' ? val.toFixed(1) : val) : '—'}
                  </span>
                  <div className="w-full h-14 bg-slate-900 rounded flex items-end overflow-hidden">
                    <div
                      className="w-full rounded-t bg-gradient-to-t from-emerald-500 to-lime-400 transition-all duration-300"
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-black text-slate-200">{qs.q}</span>
                  <span className="text-[9px] text-slate-500 font-bold">
                    {language === 'zh' ? `出戰 ${qs.playedCount} 場` : `${qs.playedCount} GP`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Match-by-Match Defense vs Attack Butterfly */}
      <div className="bg-[#121622] rounded-xl p-3 border border-slate-800">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-black text-white">
            {language === 'zh' ? '逐場攻守雙向對比（點擊跳轉該場）' : 'Defense vs Attack by Match (Tap to View)'}
          </span>
        </div>
        <ButterflySVG
          rows={proMatches.map((m) => {
            const p = m.proAnalysis!;
            const shortDate = m.date ? m.date.slice(5).replace('-', '/') : '';
            return {
              label: shortDate || m.opponent.slice(0, 6),
              left: p.press + p.tkl + p.rec,
              right: p.s + p.kp + p.dw + p.carry,
              onClick: onNavigateToMatch ? () => onNavigateToMatch(m.id) : undefined,
            };
          })}
        />
      </div>
    </div>
  );
};
