import React, { useState, useMemo } from 'react';
import { AnalyticsProps, MatchData } from '../types';
import { getTeamById } from '../utils/colors';
import { filterMatchesByAgeAndTeams } from '../utils/ageGroup';
import { useLanguage } from '../context/LanguageContext';
import TeamAgeFilter from './TeamAgeFilter';
import { ProSeasonOverview } from './ProTelemetryPanel';
import ShareCard from './ShareCard';
import {
  calculateBadges,
  BadgeState,
  TIER_META,
  TIER_ORDER,
  getMasteryRank,
} from '../utils/badges';

type StatsTab = 'growth' | 'pro' | 'squad' | 'fun';

interface DrillDownData {
  title: string;
  matches: MatchData[];
}

interface ExtendedAnalyticsProps extends AnalyticsProps {
  onNavigateToMatch?: (matchId: string) => void;
}

const AnalyticsDashboard: React.FC<ExtendedAnalyticsProps> = ({
  matches,
  profile,
  onNavigateToMatch,
}) => {
  const { t, language } = useLanguage();

  const [selectedAge, setSelectedAge] = useState<string>('all');
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [matchTypeFilter, setMatchTypeFilter] = useState<'all' | 'league' | 'tournament' | 'friendly'>('all');
  const [activeTab, setActiveTab] = useState<StatsTab>('growth');
  const [trendRange, setTrendRange] = useState<'15' | '30' | 'all'>('15');
  const [selectedTrendMatch, setSelectedTrendMatch] = useState<MatchData | null>(null);
  const [badgeScope, setBadgeScope] = useState<'career' | 'filtered'>('career');
  const [selectedBadge, setSelectedBadge] = useState<BadgeState | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [drillDown, setDrillDown] = useState<DrillDownData | null>(null);

  const completedMatches = useMemo(
    () =>
      matches
        .filter((m) => m.status !== 'scheduled')
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
    [matches]
  );

  const filteredMatches = useMemo(() => {
    let list = filterMatchesByAgeAndTeams(
      completedMatches,
      profile.teams,
      selectedAge,
      selectedTeamIds,
      true
    );
    if (matchTypeFilter !== 'all') {
      list = list.filter((m) => {
        const mt = (m.matchType as string) === 'cup' ? 'tournament' : m.matchType || 'league';
        return mt === matchTypeFilter;
      });
    }
    return list;
  }, [completedMatches, profile.teams, selectedAge, selectedTeamIds, matchTypeFilter]);

  const getRes = (m: MatchData) =>
    m.scoreMyTeam > m.scoreOpponent ? 'W' : m.scoreMyTeam < m.scoreOpponent ? 'L' : 'D';

  const stats = useMemo(() => {
    const n = filteredMatches.length;
    const wins = filteredMatches.filter((m) => getRes(m) === 'W').length;
    const draws = filteredMatches.filter((m) => getRes(m) === 'D').length;
    const losses = n - wins - draws;
    const totalGoals = filteredMatches.reduce((s, m) => s + (m.arthurGoals || 0), 0);
    const totalAssists = filteredMatches.reduce((s, m) => s + (m.arthurAssists || 0), 0);
    const rated = filteredMatches.filter((m) => m.rating > 0);
    const avgRating = rated.length ? rated.reduce((s, m) => s + m.rating, 0) / rated.length : 0;
    const motmCount = filteredMatches.filter((m) => m.isMotm).length;
    const hatTricks = filteredMatches.filter((m) => (m.arthurGoals || 0) >= 3).length;
    const proCount = filteredMatches.filter((m) => Boolean(m.proAnalysis)).length;
    const maxTouch = Math.max(0, ...filteredMatches.map((m) => m.proAnalysis?.touches || 0));

    // Stage comparison: early half vs recent half
    const half = Math.max(1, Math.floor(n / 2));
    const early = filteredMatches.slice(0, half);
    const recent = filteredMatches.slice(n - half);
    const avgOf = (arr: MatchData[], fn: (m: MatchData) => number) =>
      arr.length ? arr.reduce((s, x) => s + fn(x), 0) / arr.length : 0;

    const eGA = avgOf(early, (m) => (m.arthurGoals || 0) + (m.arthurAssists || 0));
    const rGA = avgOf(recent, (m) => (m.arthurGoals || 0) + (m.arthurAssists || 0));
    const eRat = avgOf(early.filter((m) => m.rating > 0), (m) => m.rating);
    const rRat = avgOf(recent.filter((m) => m.rating > 0), (m) => m.rating);
    const eWin = early.length ? (early.filter((m) => getRes(m) === 'W').length / early.length) * 100 : 0;
    const rWin = recent.length ? (recent.filter((m) => getRes(m) === 'W').length / recent.length) * 100 : 0;

    return {
      n, wins, draws, losses, winPct: n ? Math.round((wins / n) * 100) : 0,
      totalGoals, totalAssists, avgRating, motmCount, hatTricks, proCount, maxTouch,
      earlyCount: early.length, recentCount: recent.length,
      eGA, rGA, eRat, rRat, eWin, rWin,
    };
  }, [filteredMatches]);

  // ── Team Top Scorers Leaderboard (Arthur + Teammates) ──────────────────────
  const scorerLeaderboard = useMemo(() => {
    const map: Record<string, { name: string; goals: number; isPlayer: boolean; matchIds: Set<string> }> = {};
    const playerKey = `__player__`;
    map[playerKey] = { name: profile.name, goals: 0, isPlayer: true, matchIds: new Set() };
    let teamTotal = 0;

    filteredMatches.forEach((m) => {
      teamTotal += m.scoreMyTeam || 0;
      if ((m.arthurGoals || 0) > 0) {
        map[playerKey].goals += m.arthurGoals;
        map[playerKey].matchIds.add(m.id);
      }
      const team = getTeamById(profile.teams, m.teamId);
      (m.scorers || []).forEach((s: any) => {
        if (s.type === 'own_goal_for' || s.type === 'own_goal_against' || s.type === 'assist') return;
        if (s.playerId === 'arthur') return;
        let name = '';
        if (s.teammateId) {
          const tm = team?.roster?.find((r) => r.id === s.teammateId);
          name = tm?.name || '';
        } else if (s.playerId) {
          const tm = team?.roster?.find((r) => r.id === s.playerId);
          name = tm?.name || s.name || '';
        }
        if (!name) return;
        const key = name.trim().toLowerCase();
        if (!map[key]) map[key] = { name: name.trim(), goals: 0, isPlayer: false, matchIds: new Set() };
        map[key].goals += s.count || 1;
        map[key].matchIds.add(m.id);
      });
    });

    const rows = Object.values(map)
      .filter((r) => r.goals > 0)
      .sort((a, b) => b.goals - a.goals);
    return { rows, teamTotal };
  }, [filteredMatches, profile]);

  // ── Position & Format Splits ───────────────────────────────────────────────
  const positionSplits = useMemo(() => {
    const map: Record<string, { pos: string; matches: MatchData[]; ga: number; ratingSum: number; ratingN: number }> = {};
    filteredMatches.forEach((m) => {
      const positions = Array.isArray(m.positionPlayed)
        ? m.positionPlayed
        : typeof m.positionPlayed === 'string' && m.positionPlayed
          ? [m.positionPlayed]
          : [];
      positions.forEach((pos) => {
        if (!map[pos]) map[pos] = { pos, matches: [], ga: 0, ratingSum: 0, ratingN: 0 };
        map[pos].matches.push(m);
        map[pos].ga += (m.arthurGoals || 0) + (m.arthurAssists || 0);
        if (m.rating > 0) { map[pos].ratingSum += m.rating; map[pos].ratingN++; }
      });
    });
    return Object.values(map).sort((a, b) => b.matches.length - a.matches.length);
  }, [filteredMatches]);

  const formatSplits = useMemo(() => {
    const map: Record<string, { fmt: string; matches: MatchData[]; wins: number; ga: number }> = {};
    filteredMatches.forEach((m) => {
      if (!m.matchFormat) return;
      const fmt = m.matchFormat;
      if (!map[fmt]) map[fmt] = { fmt, matches: [], wins: 0, ga: 0 };
      map[fmt].matches.push(m);
      if (getRes(m) === 'W') map[fmt].wins++;
      map[fmt].ga += (m.arthurGoals || 0) + (m.arthurAssists || 0);
    });
    return Object.values(map).sort((a, b) => b.matches.length - a.matches.length);
  }, [filteredMatches]);

  // ── Fun Splits: Weather, Pitch, Home/Away, Opponents ───────────────────────
  const weatherSplits = useMemo(() => {
    const labels: Record<string, { zh: string; en: string }> = {
      sunny: { zh: '☀️ 晴天', en: '☀️ Sunny' },
      rain: { zh: '🌧️ 雨戰', en: '🌧️ Rain' },
      cloudy: { zh: '☁️ 多雲', en: '☁️ Cloudy' },
      windy: { zh: '💨 大風', en: '💨 Windy' },
      hot: { zh: '🔥 炎熱', en: '🔥 Hot' },
      night: { zh: '🌙 晚間', en: '🌙 Night' },
    };
    const map: Record<string, { key: string; label: string; matches: MatchData[]; wins: number; ga: number }> = {};
    filteredMatches.forEach((m) => {
      if (!m.weather) return;
      const k = m.weather;
      if (!map[k]) map[k] = { key: k, label: labels[k]?.[language] || k, matches: [], wins: 0, ga: 0 };
      map[k].matches.push(m);
      if (getRes(m) === 'W') map[k].wins++;
      map[k].ga += (m.arthurGoals || 0) + (m.arthurAssists || 0);
    });
    return Object.values(map).sort((a, b) => b.matches.length - a.matches.length);
  }, [filteredMatches, language]);

  const pitchSplits = useMemo(() => {
    const labels: Record<string, { zh: string; en: string }> = {
      artificial: { zh: '🟩 仿真草 (3G/4G)', en: '🟩 Artificial' },
      turf: { zh: '🌿 天然草地', en: '🌿 Natural Turf' },
      indoor: { zh: '🏢 室內場', en: '🏢 Indoor' },
      hard: { zh: '🧱 硬地場', en: '🧱 Hard Court' },
      other: { zh: '🏟️ 其他場地', en: '🏟️ Other' },
    };
    const map: Record<string, { key: string; label: string; matches: MatchData[]; wins: number; ga: number }> = {};
    filteredMatches.forEach((m) => {
      if (!m.pitchType) return;
      const k = m.pitchType;
      if (!map[k]) map[k] = { key: k, label: labels[k]?.[language] || k, matches: [], wins: 0, ga: 0 };
      map[k].matches.push(m);
      if (getRes(m) === 'W') map[k].wins++;
      map[k].ga += (m.arthurGoals || 0) + (m.arthurAssists || 0);
    });
    return Object.values(map).sort((a, b) => b.matches.length - a.matches.length);
  }, [filteredMatches, language]);

  const opponentSplits = useMemo(() => {
    const map: Record<string, { opp: string; matches: MatchData[]; w: number; d: number; l: number; ga: number }> = {};
    filteredMatches.forEach((m) => {
      const opp = m.opponent?.trim();
      if (!opp) return;
      const k = opp.toLowerCase();
      if (!map[k]) map[k] = { opp, matches: [], w: 0, d: 0, l: 0, ga: 0 };
      map[k].matches.push(m);
      const r = getRes(m);
      if (r === 'W') map[k].w++;
      else if (r === 'L') map[k].l++;
      else map[k].d++;
      map[k].ga += (m.arthurGoals || 0) + (m.arthurAssists || 0);
    });
    return Object.values(map).sort((a, b) => b.matches.length - a.matches.length).slice(0, 8);
  }, [filteredMatches]);

  const homeMatches = useMemo(() => filteredMatches.filter((m) => m.isHome), [filteredMatches]);
  const awayMatches = useMemo(() => filteredMatches.filter((m) => !m.isHome), [filteredMatches]);

  // ── 13 Six-Tier Achievement Badges (Career Total vs Current Filter) ────────
  const badgeSummary = useMemo(
    () => calculateBadges(badgeScope === 'career' ? completedMatches : filteredMatches),
    [badgeScope, completedMatches, filteredMatches]
  );

  const deltaPill = (earlyVal: number, recentVal: number, suffix = '') => {
    const diff = recentVal - earlyVal;
    const up = diff >= 0;
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-black ${
          up ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
        }`}
      >
        {up ? '↑ +' : '↓ '}
        {Math.abs(diff).toFixed(1)}
        {suffix}
      </span>
    );
  };

  // ── Rolling 5-Match Rating Trend SVG (clean windowing + zero overlapping labels) ──
  const renderTrendChart = () => {
    const allRated = filteredMatches.filter((m) => m.rating > 0);
    if (allRated.length < 2) return null;

    const rated =
      trendRange === '15'
        ? allRated.slice(-15)
        : trendRange === '30'
          ? allRated.slice(-30)
          : allRated;

    const W = 520, H = 180, padL = 32, padR = 18, padT = 16, padB = 26;
    const pw = W - padL - padR, ph = H - padT - padB;
    const xAt = (i: number) => (rated.length === 1 ? padL + pw / 2 : padL + (i / (rated.length - 1)) * pw);
    const yAt = (r: number) => padT + ((10 - Math.max(5, Math.min(10, r))) / 5) * ph;

    // Compute moving average using the full history so the left edge is still accurate
    const startOffset = allRated.length - rated.length;
    const rollCoords = rated.map((_, i) => {
      const globalIdx = startOffset + i;
      const sl = allRated.slice(Math.max(0, globalIdx - 4), globalIdx + 1);
      const avg = sl.reduce((s, x) => s + x.rating, 0) / sl.length;
      return [xAt(i), yAt(avg)];
    });
    const rollLine = rollCoords.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    const areaPath =
      `M ${rollCoords[0][0].toFixed(1)},${H - padB} ` +
      rollCoords.map((p) => `L ${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') +
      ` L ${rollCoords[rollCoords.length - 1][0].toFixed(1)},${H - padB} Z`;

    // Pick at most 5 evenly spaced X-axis tick indices with guaranteed non-overlapping distance
    const tickIndices: number[] = [];
    const maxTicks = Math.min(5, rated.length);
    for (let k = 0; k < maxTicks; k++) {
      const idx = Math.round((k / Math.max(1, maxTicks - 1)) * (rated.length - 1));
      if (!tickIndices.includes(idx)) tickIndices.push(idx);
    }

    const dense = rated.length > 35;

    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block">
        <defs>
          <linearGradient id="pfmdTrendGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[5, 7, 8, 9, 10].map((v) => (
          <g key={v}>
            <line x1={padL} y1={yAt(v)} x2={W - padR} y2={yAt(v)} stroke="#e2e8f0" strokeDasharray="3,3" />
            <text x={padL - 7} y={yAt(v) + 4} fill="#94a3b8" fontSize="11" textAnchor="end" fontWeight="700">
              {v}
            </text>
          </g>
        ))}
        <path d={areaPath} fill="url(#pfmdTrendGrad)" />
        <polyline fill="none" stroke="#3b82f6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={rollLine} />
        {rated.map((m, i) => {
          const isHat = (m.arthurGoals || 0) >= 3;
          // In dense (>35 matches) view, only render hat-trick highlights to keep chart crisp & readable
          if (dense && !isHat) return null;
          const cx = xAt(i), cy = yAt(m.rating);
          const col = isHat ? '#f59e0b' : (m.arthurGoals || 0) > 0 ? '#10b981' : '#64748b';
          const isSelected = selectedTrendMatch?.id === m.id;
          return (
            <g
              key={m.id}
              className="cursor-pointer"
              onClick={() => setSelectedTrendMatch((prev) => (prev?.id === m.id ? null : m))}
            >
              {/* Larger invisible tap target for mobile thumbs */}
              <circle cx={cx} cy={cy} r={14} fill="transparent" />
              {isSelected && (
                <circle cx={cx} cy={cy} r={9} fill={col} fillOpacity="0.25" stroke={col} strokeWidth="1.5" />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={isSelected ? 6.5 : isHat ? 5.5 : dense ? 3 : 4}
                fill={col}
                stroke="#ffffff"
                strokeWidth="1.5"
              >
                <title>{`${m.date} vs ${m.opponent}: ★${m.rating} (${m.arthurGoals}G ${m.arthurAssists}A)`}</title>
              </circle>
            </g>
          );
        })}
        {tickIndices.map((idx, ti) => (
          <text
            key={idx}
            x={xAt(idx)}
            y={H - 5}
            fill="#94a3b8"
            fontSize="10.5"
            textAnchor={ti === 0 ? 'start' : ti === tickIndices.length - 1 ? 'end' : 'middle'}
            fontWeight="700"
          >
            {rated[idx].date.slice(5)}
          </text>
        ))}
      </svg>
    );
  };

  const seasonTitle = useMemo(() => {
    const scope =
      selectedTeamIds.length === 1
        ? getTeamById(profile.teams, selectedTeamIds[0])?.name || ''
        : selectedAge !== 'all'
          ? `${profile.name} ${selectedAge}`
          : profile.name;
    return `${scope} · ${new Date().getFullYear()}`;
  }, [profile, selectedAge, selectedTeamIds]);

  const bestWeather = useMemo(() => {
    if (weatherSplits.length === 0) return null;
    return [...weatherSplits].sort((a, b) => b.ga / b.matches.length - a.ga / a.matches.length)[0];
  }, [weatherSplits]);

  return (
    <div className="pb-24 animate-fade-in">
      {/* Sticky Filter & 4-Tab Header */}
      <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 py-3 space-y-2.5 shadow-sm">
        <TeamAgeFilter
          teams={profile.teams}
          selectedAge={selectedAge}
          selectedTeamIds={selectedTeamIds}
          showArchived={true}
          onSelectAge={(age) => { setSelectedAge(age); setSelectedTeamIds([]); }}
          onToggleTeam={(tid) => setSelectedTeamIds((prev) => prev.includes(tid) ? prev.filter((id) => id !== tid) : [...prev, tid])}
          onClearTeamsInAge={() => setSelectedTeamIds([])}
          rightSlot={
            filteredMatches.length > 0 ? (
              <button
                type="button"
                onClick={() => setShowShareModal(true)}
                className="flex-none px-2.5 py-1.5 rounded-full bg-slate-900 text-amber-300 text-[11px] font-bold flex items-center gap-1 shadow-sm"
              >
                <i className="fas fa-share-alt text-[10px]" />
                {language === 'zh' ? '分享' : 'Share'}
              </button>
            ) : undefined
          }
        />

        {/* Match Type Quick Pills */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {([
              { k: 'all', zh: '全部賽事', en: 'All' },
              { k: 'league', zh: '聯賽', en: 'League' },
              { k: 'tournament', zh: '錦標賽', en: 'Tournament' },
              { k: 'friendly', zh: '友誼賽', en: 'Friendly' },
            ] as const).map((item) => (
              <button
                key={item.k}
                type="button"
                onClick={() => setMatchTypeFilter(item.k)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                  matchTypeFilter === item.k
                    ? 'bg-blue-50 text-blue-600 border-blue-200'
                    : 'bg-slate-50 text-slate-500 border-slate-200'
                }`}
              >
                {language === 'zh' ? item.zh : item.en}
              </button>
            ))}
          </div>
          <span className="text-[11px] font-black text-slate-400 shrink-0">
            {filteredMatches.length} {language === 'zh' ? '場' : 'M'}
          </span>
        </div>

        {/* 4-Tab Bar */}
        <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
          {([
            { id: 'growth', zh: '📈 成長', en: '📈 Growth' },
            { id: 'pro', zh: '⚡ Pro', en: '⚡ Pro' },
            { id: 'squad', zh: '⚽ 隊友', en: '⚽ Squad' },
            { id: 'fun', zh: '🌦️ 趣味', en: '🌦️ Fun' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`py-2 px-1 rounded-lg text-xs font-extrabold transition-all ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-amber-300 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {language === 'zh' ? tab.zh : tab.en}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-4 space-y-4">
        {filteredMatches.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
            <i className="fas fa-chart-pie text-3xl text-slate-300" />
            <p className="text-sm font-black text-slate-600">{t.emptyStatsTitle}</p>
            <p className="text-xs text-slate-400">{t.emptyStatsDesc}</p>
          </div>
        ) : (
          <>
            {/* ── TAB 1: GROWTH & OVERVIEW ── */}
            {activeTab === 'growth' && (
              <>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-2xl p-3.5 bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-md">
                    <div className="text-[11px] font-bold text-slate-300">{language === 'zh' ? '戰績勝率' : 'Win Rate'}</div>
                    <div className="text-2xl font-black mt-1 leading-none">{stats.winPct}%</div>
                    <div className="text-[11px] font-bold text-emerald-400 mt-1.5">
                      {stats.wins}W · {stats.draws}D · {stats.losses}L
                    </div>
                  </div>
                  <div className="rounded-2xl p-3.5 bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-md">
                    <div className="text-[11px] font-bold text-emerald-100">{profile.name} {t.goals}</div>
                    <div className="text-2xl font-black mt-1 leading-none">{stats.totalGoals}</div>
                    <div className="text-[11px] font-bold text-emerald-100 mt-1.5">
                      {(stats.totalGoals / stats.n).toFixed(2)} / {language === 'zh' ? '場' : 'M'}
                    </div>
                  </div>
                  <div className="rounded-2xl p-3.5 bg-gradient-to-br from-indigo-500 to-violet-700 text-white shadow-md">
                    <div className="text-[11px] font-bold text-indigo-100">{language === 'zh' ? '助攻 / 評分' : 'Ast / Rat'}</div>
                    <div className="text-2xl font-black mt-1 leading-none">
                      {stats.totalAssists}{' '}
                      {stats.avgRating > 0 && <span className="text-xs font-bold text-amber-300">★{stats.avgRating.toFixed(1)}</span>}
                    </div>
                    <div className="text-[11px] font-bold text-indigo-100 mt-1.5">
                      {stats.motmCount} MOTM
                    </div>
                  </div>
                </div>

                {/* Stage Comparison */}
                {stats.n >= 2 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
                    <h3 className="text-xs font-black text-slate-800 uppercase tracking-wide">
                      {language === 'zh'
                        ? `📈 階段進步對比（前期 ${stats.earlyCount} 場 → 近期 ${stats.recentCount} 場）`
                        : `📈 Stage Progress (Early ${stats.earlyCount} → Recent ${stats.recentCount})`}
                    </h3>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="bg-slate-50 border border-slate-100 rounded-xl p-2.5">
                        <div className="text-[10px] font-bold text-slate-400">{language === 'zh' ? '場均 G+A' : 'G+A / M'}</div>
                        <div className="text-lg font-black text-slate-800 mt-0.5">{stats.rGA.toFixed(2)}</div>
                        <div className="mt-1">{deltaPill(stats.eGA, stats.rGA)}</div>
                      </div>
                      <div className="bg-slate-50 border border-slate-100 rounded-xl p-2.5">
                        <div className="text-[10px] font-bold text-slate-400">{language === 'zh' ? '場均評分' : 'Avg Rating'}</div>
                        <div className="text-lg font-black text-slate-800 mt-0.5">{stats.rRat ? stats.rRat.toFixed(2) : '—'}</div>
                        <div className="mt-1">{stats.rRat && stats.eRat ? deltaPill(stats.eRat, stats.rRat) : null}</div>
                      </div>
                      <div className="bg-slate-50 border border-slate-100 rounded-xl p-2.5">
                        <div className="text-[10px] font-bold text-slate-400">{language === 'zh' ? '球隊勝率' : 'Win Rate'}</div>
                        <div className="text-lg font-black text-slate-800 mt-0.5">{Math.round(stats.rWin)}%</div>
                        <div className="mt-1">{deltaPill(stats.eWin, stats.rWin, '%')}</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Rolling 5-Match Trend */}
                {renderTrendChart() && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-black text-slate-800">
                        {language === 'zh' ? '🌟 表現走勢 ＋ 近 5 場平均線' : '🌟 Rating Trend + 5-Match Avg'}
                      </h3>
                      <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                        {([
                          { k: '15', zh: '近15場', en: 'Last 15' },
                          { k: '30', zh: '近30場', en: 'Last 30' },
                          { k: 'all', zh: '全部', en: 'All' },
                        ] as const).map((opt) => (
                          <button
                            key={opt.k}
                            type="button"
                            onClick={() => setTrendRange(opt.k)}
                            className={`px-2 py-0.5 rounded text-[10px] font-extrabold transition-colors ${
                              trendRange === opt.k ? 'bg-slate-900 text-amber-300' : 'text-slate-500'
                            }`}
                          >
                            {language === 'zh' ? opt.zh : opt.en}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex gap-3 text-[10px] font-bold text-slate-400">
                      <span><i className="fas fa-circle text-amber-500 mr-1 text-[8px]" />{language === 'zh' ? '帽子戲法 (3+球)' : 'Hat-Trick (3+G)'}</span>
                      <span><i className="fas fa-circle text-emerald-500 mr-1 text-[8px]" />{language === 'zh' ? '有入球' : 'Scored'}</span>
                    </div>
                    {renderTrendChart()}
                    {selectedTrendMatch ? (
                      <div className="mt-2 bg-slate-900 text-white rounded-xl px-3 py-2.5 flex items-center justify-between gap-2 animate-fade-in">
                        <div className="min-w-0">
                          <div className="text-xs font-black truncate">
                            {selectedTrendMatch.date} · vs {selectedTrendMatch.opponent} ({selectedTrendMatch.scoreMyTeam}-{selectedTrendMatch.scoreOpponent})
                          </div>
                          <div className="text-[11px] font-bold text-slate-300 mt-0.5 flex items-center gap-2">
                            <span className="text-amber-300">★ {selectedTrendMatch.rating}</span>
                            <span className="text-emerald-400">⚽ {selectedTrendMatch.arthurGoals}</span>
                            <span className="text-indigo-300">👟 {selectedTrendMatch.arthurAssists}</span>
                            {selectedTrendMatch.isMotm && <span className="text-yellow-300">🏆 MOTM</span>}
                          </div>
                        </div>
                        {onNavigateToMatch && (
                          <button
                            type="button"
                            onClick={() => onNavigateToMatch(selectedTrendMatch.id)}
                            className="shrink-0 px-2.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-[10px] font-black"
                          >
                            {language === 'zh' ? '睇戰報 →' : 'View →'}
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="text-[10px] text-slate-400 text-center font-semibold">
                        {language === 'zh' ? '點擊圖上任何圓點可查看該場數據' : 'Tap any dot to inspect match details'}
                      </p>
                    )}
                  </div>
                )}

                {/* 13 Six-Tier Progression Trophy Wall (Career vs Filtered + Tap for 6-Tier Ladder) */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3.5">
                  {/* Top Header + Career/Filter Scope Toggle */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                        <span>🏅 {language === 'zh' ? '成長成就晉級牆' : 'Tiered Achievement Wall'}</span>
                      </h3>
                      <p className="text-[10px] text-slate-400 font-bold mt-0.5">
                        {language === 'zh' ? '點擊任何徽章查看 6 級晉級階梯' : 'Tap any badge to view its 6-tier ladder'}
                      </p>
                    </div>
                    <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setBadgeScope('career')}
                        className={`px-2 py-1 rounded text-[10px] font-extrabold transition-colors ${
                          badgeScope === 'career' ? 'bg-slate-900 text-amber-300' : 'text-slate-500'
                        }`}
                      >
                        {language === 'zh' ? '生涯總計' : 'Career'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBadgeScope('filtered')}
                        className={`px-2 py-1 rounded text-[10px] font-extrabold transition-colors ${
                          badgeScope === 'filtered' ? 'bg-slate-900 text-amber-300' : 'text-slate-500'
                        }`}
                      >
                        {language === 'zh' ? '當前篩選' : 'Filtered'}
                      </button>
                    </div>
                  </div>

                  {/* Overall Mastery Level Progress Bar */}
                  <div className="bg-slate-900 text-white rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-amber-300">
                        {getMasteryRank(badgeSummary.totalLevel, badgeSummary.maxLevel, language)}
                      </span>
                      <span className="text-xs font-black text-white">
                        Lv. {badgeSummary.totalLevel} <span className="text-slate-400 font-bold">/ {badgeSummary.maxLevel}</span>
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-400 via-emerald-400 to-cyan-400 transition-all duration-300"
                        style={{
                          width: `${Math.max(4, Math.round((badgeSummary.totalLevel / Math.max(1, badgeSummary.maxLevel)) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Grouped by Category (Attack / Team / Fun & Pro) */}
                  {([
                    { cat: 'attack', zh: '⚔️ 進攻核心', en: '⚔️ Attacking Core' },
                    { cat: 'team', zh: '🛡️ 團隊與堅韌', en: '🛡️ Team & Resilience' },
                    { cat: 'fun', zh: '🌦️ 趣味與實戰', en: '🌦️ Fun & Pressing' },
                  ] as const).map((group) => {
                    const groupBadges = badgeSummary.badges.filter((b) => b.category === group.cat);
                    return (
                      <div key={group.cat} className="space-y-2">
                        <div className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                          {language === 'zh' ? group.zh : group.en}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {groupBadges.map((b) => {
                            const tMeta = TIER_META[b.currentTier];
                            const nextMeta = b.nextTier ? TIER_META[b.nextTier] : null;
                            const isLocked = b.currentTier === 'locked';
                            return (
                              <button
                                key={b.id}
                                type="button"
                                onClick={() => setSelectedBadge(b)}
                                className={`text-left rounded-xl p-2.5 border transition-all hover:scale-[1.01] active:scale-[0.99] ${b.color} ${
                                  isLocked ? 'opacity-70' : 'shadow-sm'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-1">
                                  <span className={`text-lg leading-none ${isLocked ? 'grayscale opacity-50' : ''}`}>
                                    {b.emoji}
                                  </span>
                                  <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-full ${tMeta.pillCls}`}>
                                    {tMeta.emoji} {language === 'zh' ? tMeta.zh : tMeta.en}
                                  </span>
                                </div>
                                <div className="text-xs font-black mt-1.5 truncate text-slate-800">
                                  {language === 'zh' ? b.labelZh : b.labelEn}
                                </div>
                                {/* Stars (1-6) */}
                                <div className="text-[9px] tracking-tighter mt-0.5 text-amber-500">
                                  {'★'.repeat(b.levelIndex)}
                                  <span className="text-slate-300">{'★'.repeat(6 - b.levelIndex)}</span>
                                </div>
                                {/* Progress bar to next tier */}
                                <div className="mt-1.5 space-y-1">
                                  <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${b.barColor}`}
                                      style={{ width: `${Math.max(isLocked && b.currentValue === 0 ? 0 : 8, b.progressPercent)}%` }}
                                    />
                                  </div>
                                  <div className="text-[9px] font-bold text-slate-500 flex justify-between">
                                    <span>{b.currentValue} / {b.nextThreshold}</span>
                                    {nextMeta ? (
                                      <span className="truncate ml-1">
                                        {language === 'zh' ? `差${b.remaining}升${nextMeta.zh}` : `${b.remaining} to ${nextMeta.en}`}
                                      </span>
                                    ) : (
                                      <span className="text-rose-600 font-black">MAX!</span>
                                    )}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* ── TAB 2: PRO ANALYTICS ── */}
            {activeTab === 'pro' && (
              stats.proCount > 0 ? (
                <ProSeasonOverview matches={filteredMatches} onNavigateToMatch={onNavigateToMatch} />
              ) : (
                <div className="bg-[#0f1420] text-slate-200 rounded-2xl p-6 text-center space-y-2 border border-slate-800">
                  <div className="text-sm font-black text-amber-300">
                    ⚡ {language === 'zh' ? '此篩選範圍暫未匯入 AI Pro 影片數據' : 'No AI Pro Video Telemetry in this filter'}
                  </div>
                  <p className="text-xs text-slate-400">
                    {language === 'zh'
                      ? '可按右上角齒輪 →「匯入 AI Pro 影片數據」，或切換去已有 Pro 數據嘅年齡段/球隊。'
                      : 'Tap Settings → Import AI Pro Video Data, or switch to a team with Pro telemetry.'}
                  </p>
                </div>
              )
            )}

            {/* ── TAB 3: SQUAD TOP SCORERS + POSITION/FORMAT ── */}
            {activeTab === 'squad' && (
              <>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
                  <div>
                    <h3 className="text-xs font-black text-slate-800">
                      {language === 'zh' ? '⚽ 球隊神射手榜（含隊友入球）' : '⚽ Team Top Scorers'}
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {language === 'zh'
                        ? `球隊總入球 ${scorerLeaderboard.teamTotal} 球 · 點擊球員可檢視入球賽事`
                        : `Team total: ${scorerLeaderboard.teamTotal} goals · Tap any player to view matches`}
                    </p>
                  </div>
                  {scorerLeaderboard.rows.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-4">
                      {language === 'zh' ? '暫無入球紀錄' : 'No goal records yet'}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {scorerLeaderboard.rows.map((row, idx) => {
                        const topG = scorerLeaderboard.rows[0]?.goals || 1;
                        const share = Math.round((row.goals / Math.max(1, scorerLeaderboard.teamTotal)) * 100);
                        const barW = Math.max(10, Math.round((row.goals / topG) * 100));
                        const medals = ['🥇', '🥈', '🥉'];
                        return (
                          <button
                            key={row.name}
                            type="button"
                            onClick={() =>
                              setDrillDown({
                                title: `${row.name} (${row.goals} ${t.goals})`,
                                matches: filteredMatches.filter((m) => row.matchIds.has(m.id)),
                              })
                            }
                            className={`w-full text-left p-2.5 rounded-xl border transition-all ${
                              row.isPlayer
                                ? 'bg-amber-50 border-amber-300'
                                : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs font-extrabold mb-1.5">
                              <span className="flex items-center gap-1.5">
                                <span>{medals[idx] || `#${idx + 1}`}</span>
                                <span className={row.isPlayer ? 'text-amber-700' : 'text-slate-700'}>{row.name}</span>
                              </span>
                              <span className="text-slate-800">
                                {row.goals} <span className="text-[10px] text-slate-400 font-bold">({share}%)</span>
                              </span>
                            </div>
                            <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-slate-200">
                              <div
                                className={`h-full rounded-full ${
                                  row.isPlayer
                                    ? 'bg-gradient-to-r from-amber-500 to-yellow-400'
                                    : 'bg-gradient-to-r from-emerald-500 to-teal-400'
                                }`}
                                style={{ width: `${barW}%` }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Position & Format Splits */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {positionSplits.length > 0 && (
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2">
                      <h3 className="text-xs font-black text-slate-800">
                        {language === 'zh' ? '📍 位置表現對比' : '📍 Performance by Position'}
                      </h3>
                      {positionSplits.map((p) => (
                        <button
                          key={p.pos}
                          type="button"
                          onClick={() => setDrillDown({ title: `${p.pos}`, matches: p.matches })}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between hover:border-blue-300"
                        >
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-blue-600 text-white text-[11px] font-black">{p.pos}</span>
                            <span className="text-xs text-slate-500 font-bold">
                              {p.matches.length}{language === 'zh' ? '場' : 'M'}
                              {p.ratingN > 0 ? ` · ★${(p.ratingSum / p.ratingN).toFixed(1)}` : ''}
                            </span>
                          </div>
                          <span className="text-xs font-black text-emerald-600">
                            {(p.ga / p.matches.length).toFixed(2)} G+A
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {formatSplits.length > 0 && (
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2">
                      <h3 className="text-xs font-black text-slate-800">
                        {language === 'zh' ? '🏟️ 陣式對比（5v5 / 7v7...）' : '🏟️ Format Comparison'}
                      </h3>
                      {formatSplits.map((f) => (
                        <button
                          key={f.fmt}
                          type="button"
                          onClick={() => setDrillDown({ title: f.fmt, matches: f.matches })}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between hover:border-emerald-300"
                        >
                          <span className="text-xs font-black text-slate-700">
                            {f.fmt} <span className="text-slate-400 font-bold">({f.matches.length})</span>
                          </span>
                          <span className="text-xs font-bold text-slate-600">
                            <strong className="text-emerald-600">{Math.round((f.wins / f.matches.length) * 100)}% W</strong>
                            {' · '}
                            <strong>{(f.ga / f.matches.length).toFixed(2)} G+A</strong>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* ── TAB 4: FUN SPLITS (WEATHER, PITCH, HOME/AWAY, H2H) ── */}
            {activeTab === 'fun' && (
              <>
                {weatherSplits.length > 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-black text-slate-800">
                        {language === 'zh' ? '🌦️ 天氣戰績對比' : '🌦️ Weather Performance Splits'}
                      </h3>
                      {bestWeather && (
                        <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-700">
                          {bestWeather.label} {language === 'zh' ? '火力最猛！' : 'Top Form!'}
                        </span>
                      )}
                    </div>
                    {weatherSplits.map((w) => {
                      const wp = Math.round((w.wins / w.matches.length) * 100);
                      return (
                        <button
                          key={w.key}
                          type="button"
                          onClick={() => setDrillDown({ title: w.label, matches: w.matches })}
                          className="w-full text-left bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 hover:border-sky-300"
                        >
                          <div className="flex items-center justify-between text-xs font-extrabold">
                            <span className="text-slate-800">
                              {w.label} <span className="text-slate-400 font-semibold">({w.matches.length})</span>
                            </span>
                            <span>
                              <strong className="text-emerald-600">{wp}% W</strong> ·{' '}
                              <strong className="text-amber-600">{(w.ga / w.matches.length).toFixed(2)} G+A</strong>
                            </span>
                          </div>
                          <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-slate-200">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500"
                              style={{ width: `${Math.max(8, wp)}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {pitchSplits.length > 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
                    <h3 className="text-xs font-black text-slate-800">
                      {language === 'zh' ? '🌿 場地表現對比（草地 vs 仿真草）' : '🌿 Pitch Surface Splits'}
                    </h3>
                    {pitchSplits.map((p) => {
                      const wp = Math.round((p.wins / p.matches.length) * 100);
                      return (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => setDrillDown({ title: p.label, matches: p.matches })}
                          className="w-full text-left bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 hover:border-emerald-300"
                        >
                          <div className="flex items-center justify-between text-xs font-extrabold">
                            <span className="text-slate-800">
                              {p.label} <span className="text-slate-400 font-semibold">({p.matches.length})</span>
                            </span>
                            <span>
                              <strong className="text-emerald-600">{wp}% W</strong> ·{' '}
                              <strong className="text-amber-600">{(p.ga / p.matches.length).toFixed(2)} G+A</strong>
                            </span>
                          </div>
                          <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-slate-200">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-lime-500"
                              style={{ width: `${Math.max(8, wp)}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Home vs Away */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
                  <h3 className="text-xs font-black text-slate-800">
                    {language === 'zh' ? '🏠 主場 vs ✈️ 作客對比' : '🏠 Home vs ✈️ Away'}
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      { label: language === 'zh' ? '🏠 主場' : '🏠 Home', list: homeMatches, cls: 'bg-emerald-50 border-emerald-200 text-emerald-700' },
                      { label: language === 'zh' ? '✈️ 作客' : '✈️ Away', list: awayMatches, cls: 'bg-indigo-50 border-indigo-200 text-indigo-700' },
                    ].map((side) => {
                      const wp = side.list.length ? Math.round((side.list.filter((m) => getRes(m) === 'W').length / side.list.length) * 100) : 0;
                      const g = side.list.reduce((s, m) => s + (m.arthurGoals || 0), 0);
                      const a = side.list.reduce((s, m) => s + (m.arthurAssists || 0), 0);
                      return (
                        <button
                          key={side.label}
                          type="button"
                          onClick={() => setDrillDown({ title: side.label, matches: side.list })}
                          className={`text-left rounded-xl p-3 border ${side.cls}`}
                        >
                          <div className="text-xs font-black">{side.label} ({side.list.length})</div>
                          <div className="text-2xl font-black text-slate-900 mt-1">{wp}%</div>
                          <div className="text-[11px] font-bold text-slate-500 mt-0.5">
                            ⚽ {g} · 👟 {a}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Head-to-Head Top Opponents */}
                {opponentSplits.length > 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2">
                    <h3 className="text-xs font-black text-slate-800">
                      {language === 'zh' ? '⚔️ 常見對手交鋒榜 (Head-to-Head)' : '⚔️ Head-to-Head Opponents'}
                    </h3>
                    {opponentSplits.map((o) => (
                      <button
                        key={o.opp}
                        type="button"
                        onClick={() => setDrillDown({ title: `vs ${o.opp}`, matches: o.matches })}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between hover:border-slate-300"
                      >
                        <span className="text-xs font-extrabold text-slate-800 truncate">{o.opp}</span>
                        <div className="flex items-center gap-2 shrink-0 text-[11px] font-bold">
                          <span className="text-emerald-600">{o.w}W</span>
                          <span className="text-slate-400">{o.d}D</span>
                          <span className="text-rose-500">{o.l}L</span>
                          <span className="bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">{o.ga} G+A</span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      {/* Drill-down Match Sheet */}
      {drillDown && (
        <div className="fixed inset-0 z-[90] flex flex-col justify-end bg-black/50 backdrop-blur-sm" onClick={() => setDrillDown(null)}>
          <div className="bg-white rounded-t-2xl shadow-2xl max-h-[75vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="px-4 py-3 flex items-center justify-between border-b border-slate-100">
              <span className="font-black text-slate-800 text-sm">
                {drillDown.title} ({drillDown.matches.length})
              </span>
              <button onClick={() => setDrillDown(null)} className="w-7 h-7 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
                <i className="fas fa-times text-xs" />
              </button>
            </div>
            <div className="overflow-y-auto divide-y divide-slate-100">
              {[...drillDown.matches]
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                .map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      if (onNavigateToMatch) onNavigateToMatch(m.id);
                      setDrillDown(null);
                    }}
                    className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50"
                  >
                    <div>
                      <div className="text-xs font-black text-slate-800">
                        {m.date} · vs {m.opponent}
                      </div>
                      <div className="text-[11px] text-slate-500 font-semibold mt-0.5">
                        ⚽ {m.arthurGoals} · 👟 {m.arthurAssists} {m.rating ? `· ★${m.rating}` : ''}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-black px-2 py-1 rounded-lg ${
                        getRes(m) === 'W'
                          ? 'bg-emerald-100 text-emerald-700'
                          : getRes(m) === 'L'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {m.scoreMyTeam}-{m.scoreOpponent}
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Badge 6-Tier Ladder Detail Modal */}
      {selectedBadge && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in"
          onClick={() => setSelectedBadge(null)}
        >
          <div
            className="bg-white w-full max-w-sm rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-900 p-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">{selectedBadge.emoji}</span>
                <div>
                  <div className="text-sm font-black">
                    {language === 'zh' ? selectedBadge.labelZh : selectedBadge.labelEn}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {language === 'zh' ? selectedBadge.descZh : selectedBadge.descEn}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedBadge(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <i className="fas fa-times text-xs" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                <span className="text-xs font-bold text-slate-500">
                  {badgeScope === 'career'
                    ? (language === 'zh' ? '生涯累計進度' : 'Career Progress')
                    : (language === 'zh' ? '當前篩選進度' : 'Filtered Progress')}
                </span>
                <span className="text-base font-black text-slate-900">
                  {selectedBadge.currentValue} {language === 'zh' ? selectedBadge.unitZh : selectedBadge.unitEn}
                </span>
              </div>

              <div className="space-y-1.5">
                {TIER_ORDER.map((tKey, idx) => {
                  const meta = TIER_META[tKey];
                  const threshold = selectedBadge.tiers[tKey];
                  const reached = selectedBadge.currentValue >= threshold;
                  return (
                    <div
                      key={tKey}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-bold ${
                        reached ? meta.cardCls : 'bg-slate-50 border-slate-200 text-slate-400 opacity-65'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span>{meta.emoji}</span>
                        <span>{language === 'zh' ? meta.zh : meta.en}</span>
                        <span className="text-[10px] text-amber-500">{'★'.repeat(idx + 1)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span>
                          {threshold} {language === 'zh' ? selectedBadge.unitZh : selectedBadge.unitEn}
                        </span>
                        {reached ? (
                          <span className="w-4 h-4 rounded-full bg-emerald-500 text-white text-[9px] flex items-center justify-center">
                            ✓
                          </span>
                        ) : (
                          <i className="fas fa-lock text-[10px] text-slate-300" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Season Share Modal */}
      {showShareModal && (
        <ShareCard
          mode="season"
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          matches={filteredMatches}
          profile={profile}
          title={seasonTitle}
        />
      )}
    </div>
  );
};

export default AnalyticsDashboard;
