export interface Teammate {
  id: string;
  name: string;
  number?: string;
}

export type TeamPattern = 'solid' | 'vertical' | 'horizontal';

export interface Team {
  id: string;
  name: string;
  ageGroup?: string;
  jerseyNumber: string;
  themeColor: string;
  secondaryColor?: string;
  themePattern?: TeamPattern;
  logo?: string | null;
  defaultMatchFormat?: MatchFormat;
  defaultMatchStructure?: MatchStructure;
  roster: Teammate[];
  isArchived?: boolean;
}

export type AccessRole = 'owner' | 'editor' | 'viewer';

export interface FamilyShare {
  id: string;
  owner_id: string;
  owner_email: string;
  member_email: string;
  role: 'viewer' | 'editor';
  created_at: string;
}

export interface UserProfile {
  id: string;
  name: string;
  avatar: string | null;
  teams: Team[];
  // Cloud Family Sharing metadata (populated when synced from Supabase)
  _ownerId?: string;
  _ownerEmail?: string;
  _accessRole?: AccessRole;
  // Legacy fields
  teamName?: string;
  jerseyNumber?: string;
  themeColor?: string;
}

export interface VideoLink {
  id: string;
  url: string;
  tag: 'highlight' | 'goal' | 'assist' | 'full' | 'other';
  note: string;
}

export interface MatchPhoto {
  id: string;
  url: string;
  storagePath?: string;
  caption?: string;
  uploadedAt: number;
}

export interface ProQuarterStats {
  q: string;
  seq: number;
  touches: number;
  box: number;
  g: number;
  s: number;
  sot: number;
  a: number;
  kp: number;
  pc: number;
  pa: number;
  dw: number;
  da: number;
  carry: number;
  press: number;
  tkl: number;
  rec: number;
}

export interface ProGoalAssistEvent {
  q: string;
  time: string;
  type: 'GOAL' | 'ASSIST';
  en: string;
  zh: string;
}

export interface ProDrillItem {
  id: string;
  area: string;
  drill: string;
  completed?: boolean;
}

export interface ProMatchAnalysis {
  source: 'antigravity_html' | 'antigravity_json' | 'antigravity_md';
  importedAt: number;
  quartersLabel?: string;
  qCount: number;
  kitNoteEn?: string;
  kitNoteZh?: string;
  noteEn?: string;
  noteZh?: string;
  seq: number;
  touches: number;
  box: number;
  g: number;
  s: number;
  sot: number;
  a: number;
  preAssists?: number;
  kp: number;
  pc: number;
  pa: number;
  dw: number;
  da: number;
  carry: number;
  press: number;
  tkl: number;
  rec: number;
  qData: ProQuarterStats[];
  ga: ProGoalAssistEvent[];
  strengths?: string[];
  improvements?: ProDrillItem[];
  rawReportMd?: string;
}

// 'cup' renamed to 'tournament'
export type MatchType = 'league' | 'tournament' | 'friendly';
export type PitchType = 'turf' | 'artificial' | 'hard' | 'indoor' | 'other';
export type WeatherType = 'sunny' | 'rain' | 'cloudy' | 'night' | 'hot' | 'windy';
export type MatchFormat = '5v5' | '6v6' | '7v7' | '8v8' | '9v9' | '11v11' | 'other';
export type MatchStructure = 'halves' | 'quarters';

export interface MatchQuarter {
  scoreMyTeam: number;
  scoreOpponent: number;
  arthurGoals: number;
  arthurAssists: number;
  comment: string;
}

export interface MatchData {
  id: string;
  profileId: string;
  date: string;
  assemblyTime?: string;
  matchTime?: string;
  matchEndTime?: string;
  tournamentStartTime?: string;
  tournamentEndTime?: string;
  teamId: string;
  location: string;
  isHome: boolean;
  matchType: MatchType;
  tournamentName?: string;
  matchLabel?: string;
  pitchType?: PitchType;
  weather?: WeatherType;
  matchFormat?: MatchFormat;
  matchStructure?: MatchStructure;
  periodsPlayed?: number;
  positionPlayed?: string[];
  opponent: string;
  scoreMyTeam: number;
  scoreOpponent: number;
  scorers: { teammateId: string; count: number }[];
  arthurGoals: number;
  arthurAssists: number;
  rating: number;
  isMotm?: boolean;
  dadComment: string;
  commenterIdentity?: 'Dad' | 'Coach' | 'Mom' | 'Other';
  kidInterview: string;
  videos: VideoLink[];
  photos?: MatchPhoto[];
  proAnalysis?: ProMatchAnalysis;
  status?: 'scheduled' | 'completed';
  updatedAt?: number;
  // New: quarter-level breakdown
  quarters?: MatchQuarter[];
  useQuarters?: boolean;
}

export interface JournalEntry {
  id: string;
  date: string;          // YYYY-MM-DD
  category: 'match' | 'training' | 'growth' | 'other';
  content: string;
  linkedMatchId?: string;   // optional — links to a match or tournament
  linkedMatchName?: string; // display name e.g. "Leicester City Tournament"
  createdAt: number;        // timestamp
}

// Migration helper: call on app load to convert legacy 'cup' → 'tournament'
export function migrateMatchType(match: MatchData): MatchData {
  if ((match.matchType as string) === 'cup') {
    return { ...match, matchType: 'tournament' };
  }
  return match;
}

export type CoachPersona = 'motivator' | 'tactician' | 'wisdom' | 'custom';

export interface CoachReport {
  id: string;
  profileId: string;
  monthKey: string;
  coachPersona: CoachPersona;
  customCoachName?: string;
  content: string;
  generatedAt: number;
}

export interface MatchFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: Omit<MatchData, 'id'>) => void;
  profile: UserProfile;
  initialData?: MatchData | null;
  previousMatches: MatchData[];
  onAddTeammate?: (teamId: string, name: string, number?: string) => void;
}

export interface VideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  videoId: string | null;
}

export interface ProfileSetupProps {
  initialProfile: UserProfile | null;
  onSave: (profile: UserProfile) => void;
  onCancel?: () => void;
}

export interface TeamManagerProps {
  profile: UserProfile;
  onUpdateProfile: (updatedProfile: UserProfile) => void;
}

export interface AnalyticsProps {
  matches: MatchData[];
  profile: UserProfile;
}

export interface CoverPageProps {
  profiles: UserProfile[];
  onSelectProfile: (profile: UserProfile) => void;
  onAddProfile: () => void;
  onImportData: () => void;
  onDeleteProfile: (id: string) => void;
}
