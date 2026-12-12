import { MatchData } from '../types';

export type BadgeTier = 'locked' | 'bronze' | 'silver' | 'gold' | 'diamond' | 'elite' | 'master';
export type BadgeCategory = 'attack' | 'team' | 'fun';

export interface BadgeDefinition {
  id: string;
  emoji: string;
  icon: string;
  category: BadgeCategory;
  labelZh: string;
  labelEn: string;
  unitZh: string;
  unitEn: string;
  descZh: string;
  descEn: string;
  tiers: {
    bronze: number;
    silver: number;
    gold: number;
    diamond: number;
    elite: number;
    master: number;
  };
}

export interface BadgeState extends BadgeDefinition {
  currentTier: BadgeTier;
  nextTier: BadgeTier | null;
  currentValue: number;
  prevThreshold: number;
  nextThreshold: number;
  remaining: number;
  progressPercent: number;
  color: string;
  barColor: string;
  levelIndex: number; // 0=locked, 1=bronze..6=master
}

export const TIER_ORDER: Exclude<BadgeTier, 'locked'>[] = [
  'bronze',
  'silver',
  'gold',
  'diamond',
  'elite',
  'master',
];

export const TIER_META: Record<
  BadgeTier,
  { zh: string; en: string; emoji: string; cardCls: string; pillCls: string; barCls: string }
> = {
  locked: {
    zh: '未解鎖',
    en: 'Locked',
    emoji: '🔒',
    cardCls: 'bg-slate-50 border-slate-200 text-slate-400',
    pillCls: 'bg-slate-200 text-slate-500',
    barCls: 'bg-slate-400',
  },
  bronze: {
    zh: '銅牌',
    en: 'Bronze',
    emoji: '🥉',
    cardCls: 'bg-gradient-to-b from-orange-50 to-white border-orange-300 text-orange-800',
    pillCls: 'bg-orange-100 text-orange-700',
    barCls: 'bg-orange-500',
  },
  silver: {
    zh: '銀牌',
    en: 'Silver',
    emoji: '🥈',
    cardCls: 'bg-gradient-to-b from-slate-100 to-white border-slate-400 text-slate-800',
    pillCls: 'bg-slate-200 text-slate-700',
    barCls: 'bg-slate-500',
  },
  gold: {
    zh: '金牌',
    en: 'Gold',
    emoji: '🥇',
    cardCls: 'bg-gradient-to-b from-amber-50 to-white border-amber-400 text-amber-800',
    pillCls: 'bg-amber-100 text-amber-800',
    barCls: 'bg-amber-500',
  },
  diamond: {
    zh: '鑽石',
    en: 'Diamond',
    emoji: '💎',
    cardCls: 'bg-gradient-to-b from-cyan-50 to-white border-cyan-400 text-cyan-800',
    pillCls: 'bg-cyan-100 text-cyan-800',
    barCls: 'bg-cyan-500',
  },
  elite: {
    zh: '菁英',
    en: 'Elite',
    emoji: '🟣',
    cardCls: 'bg-gradient-to-b from-violet-50 to-white border-violet-400 text-violet-800',
    pillCls: 'bg-violet-100 text-violet-800',
    barCls: 'bg-violet-500',
  },
  master: {
    zh: '大師',
    en: 'Master',
    emoji: '👑',
    cardCls: 'bg-gradient-to-b from-rose-50 via-amber-50 to-white border-rose-400 text-rose-800',
    pillCls: 'bg-rose-100 text-rose-700',
    barCls: 'bg-gradient-to-r from-rose-500 to-amber-500',
  },
};

const BADGE_CONFIGS: BadgeDefinition[] = [
  // ── Attack Core (4) ──
  {
    id: 'goals',
    emoji: '⚽',
    icon: 'fa-futbol',
    category: 'attack',
    labelZh: '入球機器',
    labelEn: 'Goal Machine',
    unitZh: '球',
    unitEn: 'goals',
    descZh: '累計個人總入球數',
    descEn: 'Total career goals scored',
    tiers: { bronze: 3, silver: 10, gold: 25, diamond: 50, elite: 75, master: 100 },
  },
  {
    id: 'assists',
    emoji: '👟',
    icon: 'fa-shoe-prints',
    category: 'attack',
    labelZh: '助攻大師',
    labelEn: 'Playmaker',
    unitZh: '次',
    unitEn: 'assists',
    descZh: '累計個人總助攻數',
    descEn: 'Total career assists provided',
    tiers: { bronze: 3, silver: 10, gold: 25, diamond: 50, elite: 75, master: 100 },
  },
  {
    id: 'hattrick',
    emoji: '🎩',
    icon: 'fa-hat-wizard',
    category: 'attack',
    labelZh: '帽子戲法王',
    labelEn: 'Hat-Trick Hero',
    unitZh: '次',
    unitEn: 'times',
    descZh: '單場射入 3 球或以上次數',
    descEn: 'Matches with 3+ goals scored',
    tiers: { bronze: 1, silver: 2, gold: 3, diamond: 5, elite: 7, master: 10 },
  },
  {
    id: 'streak',
    emoji: '🔥',
    icon: 'fa-fire',
    category: 'attack',
    labelZh: '連場入波王',
    labelEn: 'Goal Streak',
    unitZh: '場',
    unitEn: 'games',
    descZh: '最長連續有入球嘅比賽場數',
    descEn: 'Longest consecutive scoring run',
    tiers: { bronze: 2, silver: 3, gold: 4, diamond: 5, elite: 7, master: 10 },
  },

  // ── Team & Resilience (4) ──
  {
    id: 'matches',
    emoji: '💪',
    icon: 'fa-dumbbell',
    category: 'team',
    labelZh: '鐵人出勤',
    labelEn: 'Iron Man',
    unitZh: '場',
    unitEn: 'matches',
    descZh: '累計完成出戰比賽場數',
    descEn: 'Total completed matches played',
    tiers: { bronze: 5, silver: 15, gold: 30, diamond: 60, elite: 90, master: 120 },
  },
  {
    id: 'motm',
    emoji: '🏆',
    icon: 'fa-trophy',
    category: 'team',
    labelZh: '全場最佳',
    labelEn: 'Star Player',
    unitZh: '次',
    unitEn: 'MOTM',
    descZh: '累計獲得全場最佳球員 (MOTM) 次數',
    descEn: 'Man of the Match awards won',
    tiers: { bronze: 1, silver: 3, gold: 5, diamond: 10, elite: 15, master: 20 },
  },
  {
    id: 'cleansheet',
    emoji: '🧱',
    icon: 'fa-shield-alt',
    category: 'team',
    labelZh: '銅牆鐵壁',
    labelEn: 'Clean Sheet',
    unitZh: '場',
    unitEn: 'CS',
    descZh: '球隊零封對手（失 0 球）場次',
    descEn: 'Team matches with 0 goals conceded',
    tiers: { bronze: 1, silver: 5, gold: 10, diamond: 20, elite: 30, master: 40 },
  },
  {
    id: 'consistent',
    emoji: '⭐',
    icon: 'fa-star',
    category: 'team',
    labelZh: '高分穩定王',
    labelEn: 'Mr. Consistent',
    unitZh: '場',
    unitEn: 'games',
    descZh: '個人評分達 7.5 分或以上之場次',
    descEn: 'Matches rated 7.5 or higher',
    tiers: { bronze: 3, silver: 8, gold: 15, diamond: 25, elite: 40, master: 60 },
  },

  // ── Fun & Pro Action (5) ──
  {
    id: 'wins',
    emoji: '🏅',
    icon: 'fa-medal',
    category: 'fun',
    labelZh: '勝仗收藏家',
    labelEn: 'Winner',
    unitZh: '勝',
    unitEn: 'wins',
    descZh: '累計球隊勝出比賽場數',
    descEn: 'Total team victories achieved',
    tiers: { bronze: 5, silver: 15, gold: 30, diamond: 50, elite: 75, master: 100 },
  },
  {
    id: 'rain',
    emoji: '🌧️',
    icon: 'fa-cloud-rain',
    category: 'fun',
    labelZh: '雨戰之王',
    labelEn: 'Rain Warrior',
    unitZh: '勝',
    unitEn: 'wins',
    descZh: '落雨天比賽勝出場次',
    descEn: 'Matches won in rainy weather',
    tiers: { bronze: 1, silver: 3, gold: 6, diamond: 10, elite: 15, master: 20 },
  },
  {
    id: 'away',
    emoji: '✈️',
    icon: 'fa-plane',
    category: 'fun',
    labelZh: '作客殺手',
    labelEn: 'Road Warrior',
    unitZh: '勝',
    unitEn: 'wins',
    descZh: '作客比賽勝出場次',
    descEn: 'Away matches won',
    tiers: { bronze: 2, silver: 5, gold: 10, diamond: 20, elite: 30, master: 45 },
  },
  {
    id: 'goalfest',
    emoji: '🏟️',
    icon: 'fa-bolt',
    category: 'fun',
    labelZh: '狂攻大勝',
    labelEn: 'Goal Fest',
    unitZh: '場',
    unitEn: 'games',
    descZh: '球隊單場射入 7 球或以上場次',
    descEn: 'Matches where team scored 7+ goals',
    tiers: { bronze: 1, silver: 3, gold: 6, diamond: 10, elite: 15, master: 20 },
  },
  {
    id: 'pressing',
    emoji: '⚡',
    icon: 'fa-tachometer-alt',
    category: 'fun',
    labelZh: '高位逼搶鐵肺',
    labelEn: 'Pressing Engine',
    unitZh: '次',
    unitEn: 'presses',
    descZh: 'AI Pro 影片核實累計高位逼搶次數',
    descEn: 'Verified high-pressing actions (AI Pro)',
    tiers: { bronze: 20, silver: 50, gold: 100, diamond: 200, elite: 350, master: 500 },
  },
];

export const getTierLabelKey = (tier: BadgeTier) => {
  const map: Record<BadgeTier, string> = {
    locked: 'locked',
    bronze: 'levelBronze',
    silver: 'levelSilver',
    gold: 'levelGold',
    diamond: 'levelDiamond',
    elite: 'levelElite',
    master: 'levelMaster',
  };
  return map[tier];
};

export const getMasteryRank = (totalLevel: number, maxLevel: number, lang: 'zh' | 'en') => {
  const ratio = maxLevel > 0 ? totalLevel / maxLevel : 0;
  if (ratio >= 0.85) return lang === 'zh' ? '👑 傳奇青訓大師' : '👑 Academy Legend';
  if (ratio >= 0.65) return lang === 'zh' ? '🟣 菁英核心球員' : '🟣 Elite Star';
  if (ratio >= 0.45) return lang === 'zh' ? '💎 鑽石級主力' : '💎 Diamond Key Player';
  if (ratio >= 0.28) return lang === 'zh' ? '🥇 黃金青訓球員' : '🥇 Gold Prospect';
  if (ratio >= 0.14) return lang === 'zh' ? '🥈 銀牌潛力新星' : '🥈 Silver Rising Star';
  if (totalLevel > 0) return lang === 'zh' ? '🥉 銅牌起步新秀' : '🥉 Bronze Rookie';
  return lang === 'zh' ? '⚽ 蓄勢待發' : '⚽ Ready to Kick Off';
};

export const calculateBadges = (
  matches: MatchData[]
): { badges: BadgeState[]; totalLevel: number; maxLevel: number } => {
  const done = [...matches]
    .filter((m) => m.status !== 'scheduled')
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const totalGoals = done.reduce((acc, m) => acc + (m.arthurGoals || 0), 0);
  const totalAssists = done.reduce((acc, m) => acc + (m.arthurAssists || 0), 0);
  const totalMatches = done.length;
  const totalMotm = done.filter((m) => m.isMotm).length;
  const totalCleanSheets = done.filter((m) => m.scoreOpponent === 0).length;
  const totalHattricks = done.filter((m) => (m.arthurGoals || 0) >= 3).length;
  const consistentMatches = done.filter((m) => (m.rating || 0) >= 7.5).length;
  const totalWins = done.filter((m) => m.scoreMyTeam > m.scoreOpponent).length;
  const rainWins = done.filter((m) => m.weather === 'rain' && m.scoreMyTeam > m.scoreOpponent).length;
  const awayWins = done.filter((m) => !m.isHome && m.scoreMyTeam > m.scoreOpponent).length;
  const goalFest = done.filter((m) => (m.scoreMyTeam || 0) >= 7).length;
  const totalPressing = done.reduce((acc, m) => acc + (m.proAnalysis?.press || 0), 0);

  let curStreak = 0;
  let bestStreak = 0;
  done.forEach((m) => {
    if ((m.arthurGoals || 0) > 0) {
      curStreak++;
      if (curStreak > bestStreak) bestStreak = curStreak;
    } else {
      curStreak = 0;
    }
  });

  const valueMap: Record<string, number> = {
    goals: totalGoals,
    assists: totalAssists,
    hattrick: totalHattricks,
    streak: bestStreak,
    matches: totalMatches,
    motm: totalMotm,
    cleansheet: totalCleanSheets,
    consistent: consistentMatches,
    wins: totalWins,
    rain: rainWins,
    away: awayWins,
    goalfest: goalFest,
    pressing: totalPressing,
  };

  const badges: BadgeState[] = BADGE_CONFIGS.map((config) => {
    const currentValue = valueMap[config.id] ?? 0;
    let currentTier: BadgeTier = 'locked';
    let nextTier: BadgeTier | null = 'bronze';
    let prevThreshold = 0;
    let nextThreshold = config.tiers.bronze;
    let levelIndex = 0;

    for (let i = 0; i < TIER_ORDER.length; i++) {
      const tKey = TIER_ORDER[i];
      if (currentValue >= config.tiers[tKey]) {
        currentTier = tKey;
        levelIndex = i + 1;
        prevThreshold = config.tiers[tKey];
        if (i + 1 < TIER_ORDER.length) {
          nextTier = TIER_ORDER[i + 1];
          nextThreshold = config.tiers[nextTier];
        } else {
          nextTier = null;
          nextThreshold = config.tiers.master;
        }
      }
    }

    const remaining = nextTier ? Math.max(0, nextThreshold - currentValue) : 0;
    const progressPercent =
      currentTier === 'master'
        ? 100
        : Math.min(
            100,
            Math.max(
              0,
              Math.round(((currentValue - prevThreshold) / Math.max(1, nextThreshold - prevThreshold)) * 100)
            )
          );

    const meta = TIER_META[currentTier];
    return {
      ...config,
      currentTier,
      nextTier,
      currentValue,
      prevThreshold,
      nextThreshold,
      remaining,
      progressPercent,
      color: meta.cardCls,
      barColor: meta.barCls,
      levelIndex,
    };
  });

  const totalLevel = badges.reduce((acc, b) => acc + b.levelIndex, 0);
  const maxLevel = badges.length * 6;
  return { badges, totalLevel, maxLevel };
};
