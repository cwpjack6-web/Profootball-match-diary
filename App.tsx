
import React, { useState, useEffect, useMemo } from 'react';
import { MatchData, UserProfile, Team, JournalEntry } from './types';
import { 
  getMatches, 
  addMatchToStorage, 
  updateMatchInStorage,
  deleteMatchFromStorage,
  getAllProfiles,
  saveUserProfile,
  deleteUserProfile,
  isBackupNeeded,
  getJournals,
  saveJournals
} from './services/storage';
import { getTeamById, getTeamColorStyles } from './utils/colors';
import { extractYoutubeId } from './utils/youtube';
import { useLanguage } from './context/LanguageContext';
import { useToast } from './context/ToastContext';
import { useAuth } from './context/AuthContext';
import { sanitizeMatchData } from './utils/sanitize';
import {
  pushProfileToCloud,
  deleteProfileFromCloud,
  pushMatchToCloud,
  pushMatchesBatchToCloud,
  deleteMatchFromCloud,
  pushJournalsToCloud,
  deleteJournalFromCloud,
} from './services/supabase';
import ProImportModal from './components/ProImportModal';
import FamilyShareModal from './components/FamilyShareModal';
import TeamAgeFilter from './components/TeamAgeFilter';
import { filterMatchesByAgeAndTeams } from './utils/ageGroup';

const SESSION_KEY = 'pfmd_session_state_v1';
import MatchForm from './components/MatchForm';
import ProfileSetup from './components/ProfileSetup';
import AnalyticsDashboard from './components/AnalyticsDashboard';
import CoverPage from './components/CoverPage';
import SyncModal from './components/SyncModal';
import ShareCard from './components/ShareCard';
import TournamentEditModal from './components/TournamentEditModal';           // ← 換成統一組件
import OpponentStatsModal from './components/OpponentStatsModal';
import MatchTimeline from './components/MatchTimeline';
import VideoModal from './components/VideoModal';
import TeamManager from './components/TeamManager';
import CoachReport from './components/CoachReport';
import WhatsNewModal from './components/WhatsNewModal';
import QuickLogSheet from './components/QuickLogSheet';
import OnboardingModal from './components/OnboardingModal';
import JournalSheet from './components/JournalSheet';

type AppView = 'cover' | 'setup' | 'dashboard';
type Tab = 'matches' | 'stats' | 'teams' | 'journal' | 'coach';

const APP_VERSION = '2.0.0';

const App: React.FC = () => {
  const { t, language, toggleLanguage } = useLanguage();
  const { showToast } = useToast();
  const { user, isCloudConfigured, syncing, signIn, signOut, pullFromCloud } = useAuth();
  const [loading, setLoading] = useState(true);
  
  // App State
  const [currentView, setCurrentView] = useState<AppView>('cover');
  const [allProfiles, setAllProfiles] = useState<UserProfile[]>([]);
  const [activeProfile, setActiveProfile] = useState<UserProfile | null>(null);
  
  // Dashboard Data
  const [matches, setMatches] = useState<MatchData[]>([]);
  const [journals, setJournals] = useState<JournalEntry[]>([]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isSyncOpen, setIsSyncOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [editingMatch, setEditingMatch] = useState<MatchData | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('matches');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [showBackupAlert, setShowBackupAlert] = useState(false);
  
  // Update Modal State
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const [showQuickLog, setShowQuickLog] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  // Filter & Search State (2-layer Age Group + Multi-Select Teams)
  const [selectedAge, setSelectedAge] = useState<string>('all');
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Selection Mode State
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedMatchIds, setSelectedMatchIds] = useState<Set<string>>(new Set());
  const [syncSubset, setSyncSubset] = useState<MatchData[] | null>(null);

  // UI State
  const [expandedMatchIds, setExpandedMatchIds] = useState<Set<string>>(new Set());
  const [scrollToMatchId, setScrollToMatchId] = useState<string | null>(null);
  const [shareMatch, setShareMatch] = useState<MatchData | null>(null);
  const [shareTournament, setShareTournament] = useState<{ name: string; matches: MatchData[] } | null>(null);
  const [editingTournament, setEditingTournament] = useState<{ name: string; matches: MatchData[] } | null>(null);
  const [selectedOpponent, setSelectedOpponent] = useState<string | null>(null);
  const [viewingVideoId, setViewingVideoId] = useState<string | null>(null);

  // ── 新增：賽季分享 & Antigravity Pro 匯入 state ──────────────────────────
  const [showSeasonShare, setShowSeasonShare] = useState(false);
  const [showProImport, setShowProImport] = useState(false);
  const [proImportTargetMatchId, setProImportTargetMatchId] = useState<string | null>(null);
  const [showFamilyShare, setShowFamilyShare] = useState(false);

  useEffect(() => {
    const profiles = getAllProfiles();
    setAllProfiles(profiles);

    // Restore last active session so page refresh NEVER kicks the user back to CoverPage
    let restored = false;
    try {
      const rawSession = localStorage.getItem(SESSION_KEY);
      if (rawSession) {
        const sess = JSON.parse(rawSession);
        if (sess?.activeProfileId) {
          const found = profiles.find(p => p.id === sess.activeProfileId);
          if (found) {
            setActiveProfile(found);
            setCurrentView('dashboard');
            if (sess.activeTab) setActiveTab(sess.activeTab);
            if (sess.selectedAge) setSelectedAge(sess.selectedAge);
            if (Array.isArray(sess.selectedTeamIds)) setSelectedTeamIds(sess.selectedTeamIds);
            if (sess.showQuickLog) setShowQuickLog(true);
            restored = true;
          }
        }
      }
    } catch { /* ignore corrupted session */ }

    if (!restored) {
      setCurrentView('cover');
    }
    setLoading(false);
    
    const lastVersion = localStorage.getItem('arthur_app_version');
    if (lastVersion !== APP_VERSION) {
        setShowWhatsNew(true);
    }

    // Show onboarding for first-time users (no profiles, never seen onboarding)
    const hasSeenOnboarding = localStorage.getItem('arthur_onboarding_done');
    if (!hasSeenOnboarding && profiles.length === 0) {
        setShowOnboarding(true);
    }

    // Refresh UI when cloud pull finishes
    const handleCloudSynced = () => {
      const refreshedProfiles = getAllProfiles();
      setAllProfiles(refreshedProfiles);
      setActiveProfile(prev => {
        if (!prev) return prev;
        const found = refreshedProfiles.find(p => p.id === prev.id) || prev;
        setMatches(getMatches(found.id));
        setJournals(getJournals(found.id));
        return found;
      });
    };
    window.addEventListener('pfmd-cloud-synced', handleCloudSynced);
    return () => window.removeEventListener('pfmd-cloud-synced', handleCloudSynced);
  }, []);

  // Persist current session state whenever view/profile/tab/filters change
  useEffect(() => {
    if (loading) return;
    try {
      if (currentView === 'dashboard' && activeProfile) {
        localStorage.setItem(SESSION_KEY, JSON.stringify({
          activeProfileId: activeProfile.id,
          activeTab,
          selectedAge,
          selectedTeamIds,
          showQuickLog,
        }));
      }
    } catch { /* ignore quota */ }
  }, [loading, currentView, activeProfile, activeTab, selectedAge, selectedTeamIds, showQuickLog]);
  
  const handleCloseWhatsNew = () => {
      localStorage.setItem('arthur_app_version', APP_VERSION);
      setShowWhatsNew(false);
  };

  const handleOnboardingComplete = () => {
      localStorage.setItem('arthur_onboarding_done', '1');
      setShowOnboarding(false);
  };

  useEffect(() => {
    if (activeProfile) {
        let userMatches = getMatches(activeProfile.id);
        
        // Auto-repair any legacy garbled mojibake icons (⚽, 👟, ⚡, 【節X】)
        userMatches = userMatches.map(match => {
          const { match: fixedMatch, changed } = sanitizeMatchData(match);
          if (changed) {
             updateMatchInStorage(fixedMatch);
             if (user) pushMatchToCloud(user.id, fixedMatch).catch(console.error);
             return fixedMatch;
          }
          return match;
        });

        const userJournals = getJournals(activeProfile.id);
        setMatches(userMatches);
        setJournals(userJournals);
        setIsSelectionMode(false);
        setSelectedMatchIds(new Set());
        setDeleteConfirmId(null);
        setExpandedMatchIds(new Set());
        setSearchQuery('');
        checkBackupStatus();
    }
  }, [activeProfile]);

  const checkBackupStatus = () => {
      setShowBackupAlert(isBackupNeeded());
  };

  const transitionView = (view: AppView) => {
    if ((document as any).startViewTransition) {
      (document as any).startViewTransition(() => { setCurrentView(view); });
    } else {
      setCurrentView(view);
    }
  };

  const transitionTab = (tab: Tab) => {
    if ((document as any).startViewTransition) {
      (document as any).startViewTransition(() => { setActiveTab(tab); });
    } else {
      setActiveTab(tab);
    }
  };

  const filteredMatches = useMemo(() => {
    let result = activeProfile
      ? filterMatchesByAgeAndTeams(matches, activeProfile.teams, selectedAge, selectedTeamIds, showArchived)
      : matches;

    if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        result = result.filter(m => 
            m.opponent.toLowerCase().includes(q) ||
            (m.location && m.location.toLowerCase().includes(q))
        );
    }

    return result;
  }, [matches, selectedAge, selectedTeamIds, searchQuery, showArchived, activeProfile]);

  const formGuide = useMemo(() => {
      if (!activeProfile || matches.length === 0) return null;
      
      let relevantMatches = filterMatchesByAgeAndTeams(matches, activeProfile.teams, selectedAge, selectedTeamIds, showArchived)
        .filter(m => m.status !== 'scheduled');
      
      relevantMatches.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      const last5 = relevantMatches.slice(0, 5).reverse();
      if (last5.length === 0) return null;

      return last5.map(m => {
          if (m.scoreMyTeam > m.scoreOpponent) return 'W';
          if (m.scoreMyTeam < m.scoreOpponent) return 'L';
          return 'D';
      });
  }, [matches, selectedAge, selectedTeamIds, showArchived, activeProfile]);

  // --- Handlers ---

  const handleSelectProfile = (profile: UserProfile) => {
    setActiveProfile(profile);
    setSelectedAge('all');
    setSelectedTeamIds([]);
    transitionView('dashboard');
    setActiveTab('matches');
  };

  const handleAddNewProfile = () => { setActiveProfile(null); transitionView('setup'); };
  const handleEditProfile = () => { transitionView('setup'); };
  const handleSwitchUser = () => {
    localStorage.removeItem(SESSION_KEY);
    setActiveProfile(null);
    transitionView('cover');
  };

  const handleSaveProfile = (newProfile: UserProfile) => {
    saveUserProfile(newProfile);
    const updatedProfiles = getAllProfiles();
    setAllProfiles(updatedProfiles);
    if (user) {
      pushProfileToCloud(user.id, newProfile).then(cleaned => {
        saveUserProfile(cleaned);
        setAllProfiles(getAllProfiles());
      }).catch(console.error);
    }
    if (activeProfile && activeProfile.id === newProfile.id) {
         setActiveProfile(newProfile);
         transitionView('dashboard');
    } else {
        transitionView('cover');
    }
    showToast(t.saveProfile + ' ' + t.done, 'success');
  };
  
  const handleDeleteProfile = (id: string) => {
      const updatedList = deleteUserProfile(id);
      setAllProfiles(updatedList);
      if (user) deleteProfileFromCloud(user.id, id).catch(console.error);
      showToast(t.deleteSuccess, 'success');
  };

  const handleSaveJournal = (entry: Omit<JournalEntry, 'id' | 'createdAt'>, id?: string) => {
    if (!activeProfile) return;
    let newJournals;
    if (id) {
      newJournals = journals.map(j => (j.id === id ? { ...j, ...entry } : j));
    } else {
      const newEntry: JournalEntry = {
        ...entry,
        id: Date.now().toString(36),
        createdAt: Date.now()
      };
      newJournals = [...journals, newEntry];
    }
    setJournals(newJournals);
    saveJournals(activeProfile.id, newJournals);
    if (user) pushJournalsToCloud(user.id, activeProfile.id, newJournals).catch(console.error);
    showToast(t.save + ' ' + t.done, 'success');
  };

  const handleDeleteJournal = (id: string) => {
    if (!activeProfile) return;
    const newJournals = journals.filter(j => j.id !== id);
    setJournals(newJournals);
    saveJournals(activeProfile.id, newJournals);
    if (user) deleteJournalFromCloud(user.id, id).catch(console.error);
    showToast(t.delete, 'success');
  };

  const handleUpdateProfileFromManager = (updated: UserProfile) => {
      saveUserProfile(updated);
      setAllProfiles(getAllProfiles());
      setActiveProfile(updated);
      if (user) pushProfileToCloud(user.id, updated).catch(console.error);
      showToast(t.save + ' ' + t.done, 'success');
  };

  const handleSyncComplete = () => {
      const profiles = getAllProfiles();
      setAllProfiles(profiles);
      if (activeProfile) {
          const userMatches = getMatches(activeProfile.id);
          setMatches(userMatches);
          const updatedProfile = profiles.find(p => p.id === activeProfile.id);
          if (updatedProfile) setActiveProfile(updatedProfile);
      }
      checkBackupStatus();
      showToast(t.syncSuccess, 'success');
  };

  const handleFormSubmit = (data: Omit<MatchData, 'id'>) => {
    if (!activeProfile) return;
    
    if (editingMatch && editingMatch.id) {
      const updatedMatch: MatchData = { ...data, id: editingMatch.id, profileId: activeProfile.id, updatedAt: Date.now() };
      const updatedList = updateMatchInStorage(updatedMatch);
      setMatches(updatedList);
      if (user && cloudOwnerId && !isReadOnly) pushMatchToCloud(cloudOwnerId, updatedMatch).catch(console.error);
      showToast(t.save + ' ' + t.done, 'success');
    } else {
      const createdMatch: MatchData = { ...data, id: Date.now().toString(), profileId: activeProfile.id, updatedAt: Date.now() };
      const updatedList = addMatchToStorage(createdMatch);
      setMatches(updatedList);
      if (user && cloudOwnerId && !isReadOnly) pushMatchToCloud(cloudOwnerId, createdMatch).catch(console.error);
      showToast(t.addFirstMatch + ' ' + t.done, 'success');
    }
    setIsFormOpen(false);
    setEditingMatch(null);
  };

  const handleDuplicateLast = () => {
    if (matches.length === 0) { setIsFormOpen(true); return; }
    const sorted = [...matches].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    setEditingMatch({ ...sorted[0], id: '', scoreMyTeam: 0, scoreOpponent: 0, scorers: [], arthurGoals: 0, arthurAssists: 0, dadComment: '', kidInterview: '', videos: [], rating: 8, isMotm: false });
    setIsFormOpen(true);
  };
  const openEditForm = (e: React.MouseEvent, match: MatchData) => { e.stopPropagation(); setEditingMatch(match); setIsFormOpen(true); };
  const handleShare = (e: React.MouseEvent, match: MatchData) => { e.stopPropagation(); setShareMatch(match); };
  const handleTournamentSave = (name: string, tMatches: MatchData[], updates: Partial<MatchData>) => {
    if (!activeProfile) return;
    let updatedList = [...matches];
    tMatches.forEach(m => {
      updatedList = updateMatchInStorage({ ...m, ...updates, id: m.id, profileId: activeProfile.id });
    });
    setMatches(updatedList);
    setEditingTournament(null);
    showToast(t.syncedCount.replace('{n}', tMatches.length.toString()), 'success');
  };
  const handleTrashClick = (e: React.MouseEvent, id: string) => { e.stopPropagation(); setDeleteConfirmId(id); };
  const handleConfirmDelete = (e: React.MouseEvent, id: string) => { e.stopPropagation(); if(activeProfile) { setMatches(deleteMatchFromStorage(id, activeProfile.id)); if (user) deleteMatchFromCloud(user.id, id).catch(console.error); } setDeleteConfirmId(null); showToast(t.deleteSuccess, 'info'); };
  const handleCancelDelete = (e: React.MouseEvent) => { e.stopPropagation(); setDeleteConfirmId(null); };
  const toggleMatchExpansion = (e: React.MouseEvent, id: string) => { e.stopPropagation(); setExpandedMatchIds(prev => { const n = new Set(prev); if(n.has(id)) n.delete(id); else n.add(id); return n; }); };
  const handleOpenVideo = (e: React.MouseEvent, url: string) => { e.stopPropagation(); const vid = extractYoutubeId(url); if(vid) setViewingVideoId(vid); else window.open(url, '_blank'); };
  const handleOpponentClick = (e: React.MouseEvent, op: string) => { e.stopPropagation(); if(!isSelectionMode) setSelectedOpponent(op); };
  const toggleSelectionMode = () => { setIsSelectionMode(!isSelectionMode); setSelectedMatchIds(new Set()); };
  const handleSelectMatch = (id: string) => { const n = new Set(selectedMatchIds); if(n.has(id)) n.delete(id); else n.add(id); setSelectedMatchIds(n); };
  
  const handleSelectAllFiltered = () => {
      const allIds = new Set(filteredMatches.map(m => m.id));
      setSelectedMatchIds(allIds);
  };

  const generateTextReport = (ids: Set<string>): string => {
    if (!activeProfile) return '';
    const selected = matches.filter(m => ids.has(m.id)).sort((a,b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    
    return selected.map(m => {
        const team = getTeamById(activeProfile.teams, m.teamId);
        const homeAway = m.isHome ? t.home : t.away;
        const matchType = m.matchType ? (m.matchType === 'league' ? t.typeLeague : m.matchType === 'cup' ? t.typeCup : t.typeFriendly) : '';
        const locationStr = m.location ? `@ ${m.location}` : '';
        const contextLine = [matchType, homeAway, locationStr].filter(Boolean).join(' | ');
        const isScheduled = m.status === 'scheduled';
        const resultSymbol = isScheduled ? '⏳' : (m.scoreMyTeam > m.scoreOpponent ? '✅' : m.scoreMyTeam < m.scoreOpponent ? '❌' : '🤝');
        
        let statsParts = [];
        if (!isScheduled) {
            if (m.arthurGoals > 0) statsParts.push(`\u26BD ${m.arthurGoals} ${t.goals}`);
            if (m.arthurAssists > 0) statsParts.push(`\uD83D\uDC5F ${m.arthurAssists} ${t.assists}`);
            if (m.rating) statsParts.push(`\u2B50 ${m.rating}/10`);
            if (m.isMotm) statsParts.push(`\uD83C\uDFC6 MOTM`);
        }
        const statsLine = statsParts.join('  ');

        let timeParts = [];
        if (m.matchTime) timeParts.push(`⏰ ${t.matchTime}: ${m.matchTime}`);
        if (m.assemblyTime) timeParts.push(`👥 ${t.assemblyTime}: ${m.assemblyTime}`);
        const timeLine = timeParts.join(' | ');

        let extraLine = '';
        const positions = Array.isArray(m.positionPlayed) ? m.positionPlayed.join(', ') : typeof m.positionPlayed === 'string' ? m.positionPlayed : '';
        if (m.pitchType || m.weather || positions) {
            extraLine = [m.pitchType, m.weather, positions].filter(Boolean).join(' • ');
        }

        let block = `📅 ${m.date} (${team.name})\n`;
        if (timeLine) block += `${timeLine}\n`;
        block += `${contextLine}\n`;
        block += `⚔️ VS ${m.opponent} \n`;
        
        if (!isScheduled) {
            block += `${resultSymbol} ${m.scoreMyTeam} - ${m.scoreOpponent}\n`;
            if (statsLine) block += `${statsLine}\n`;
        } else {
            block += `${resultSymbol} ${t.upcomingMatches}\n`;
        }
        
        if (extraLine) block += `📌 ${extraLine}\n`;
        
        if (!isScheduled) {
            if (m.dadComment) block += `💬 ${m.commenterIdentity || 'Dad'}: ${m.dadComment}\n`;
            if (m.kidInterview) block += `🎙️ ${activeProfile.name}: ${m.kidInterview}\n`;
        }

        return block;
    }).join('\n-----------------------\n');
  };

  const handleCopyReport = async () => {
      try {
        const text = generateTextReport(selectedMatchIds);
        await navigator.clipboard.writeText(text);
        showToast(t.reportCopied, 'success');
        setIsSelectionMode(false);
      } catch (err) {
        console.error('Copy failed', err);
        showToast('Copy failed', 'error');
      }
  };

  const handleAddTeammate = (teamId: string, name: string) => {
      if (!activeProfile) return;
      const updatedTeams = activeProfile.teams.map(team => team.id === teamId ? { ...team, roster: [...team.roster, { id: Date.now().toString(), name, number: '' }] } : team);
      const updated = { ...activeProfile, teams: updatedTeams };
      handleUpdateProfileFromManager(updated);
  };

  // Navigate from Analytics drill-down to a specific match in the matches tab
  const handleNavigateToMatch = (matchId: string) => {
    setScrollToMatchId(matchId);
    transitionTab('matches');
  };

  // Quick Log save handler
  const handleQuickLogSave = (matchId: string, update: Partial<MatchData>) => {
    if (!activeProfile) return;
    const existing = matches.find(m => m.id === matchId);
    if (!existing) return;
    const updatedMatch: MatchData = { ...existing, ...update, id: matchId, profileId: activeProfile.id, updatedAt: Date.now() };
    const updated = updateMatchInStorage(updatedMatch);
    setMatches(updated);
    if (user) pushMatchToCloud(user.id, updatedMatch).catch(console.error);
    showToast(t.savedTick, 'success');
  };

  // Apply Antigravity Pro Telemetry assignments (single or batch)
  const handleApplyProTelemetry = (assignments: { matchId: string; analysis: NonNullable<MatchData['proAnalysis']> }[]) => {
    if (!activeProfile || assignments.length === 0) return;
    const updatedMatchesToPush: MatchData[] = [];
    let latestList = matches;
    assignments.forEach(({ matchId, analysis }) => {
      const existing = matches.find(m => m.id === matchId);
      if (!existing) return;
      const updatedMatch: MatchData = {
        ...existing,
        proAnalysis: analysis,
        updatedAt: Date.now(),
      };
      latestList = updateMatchInStorage(updatedMatch);
      updatedMatchesToPush.push(updatedMatch);
    });
    setMatches(latestList);
    if (user && updatedMatchesToPush.length > 0) {
      pushMatchesBatchToCloud(user.id, updatedMatchesToPush).catch(console.error);
    }
    showToast(
      language === 'zh'
        ? `已套用 Pro 數據至 ${updatedMatchesToPush.length} 場比賽！`
        : `Applied Pro Telemetry to ${updatedMatchesToPush.length} match(es)!`,
      'success'
    );
  };

  const handleToggleProDrill = (matchId: string, drillId: string) => {
    if (!activeProfile) return;
    const existing = matches.find(m => m.id === matchId);
    if (!existing?.proAnalysis?.improvements) return;
    const updatedMatch: MatchData = {
      ...existing,
      proAnalysis: {
        ...existing.proAnalysis,
        improvements: existing.proAnalysis.improvements.map(d =>
          d.id === drillId ? { ...d, completed: !d.completed } : d
        ),
      },
      updatedAt: Date.now(),
    };
    setMatches(updateMatchInStorage(updatedMatch));
    if (user) pushMatchToCloud(user.id, updatedMatch).catch(console.error);
  };

  // Quick Log create new match handler — returns new match id
  const handleSaveMatchLabel = (matchId: string, label: string) => {
    if (!activeProfile) return;
    const existing = matches.find(m => m.id === matchId);
    if (!existing) return;
    const updated = updateMatchInStorage({ ...existing, matchLabel: label });
    setMatches(updated);
  };

  const handleQuickLogCreate = (opponent: string, teamId: string, extra?: { matchType?: string; tournamentName?: string; matchLabel?: string }): string => {
    if (!activeProfile) return '';
    const newId = Date.now().toString();
    const today = new Date().toISOString().split('T')[0];

    // Inherit format/structure/home-away from previous matches in the same tournament
    let inheritHome = true;
    let inheritFormat: any = '';
    let inheritStructure: any = '';
    
    if (extra?.tournamentName) {
      const tourneyMatches = matches.filter(m => m.profileId === activeProfile.id && m.tournamentName === extra.tournamentName);
      if (tourneyMatches.length > 0) {
         // get the MOST RECENTly created match in this tournament
         const lastMatch = tourneyMatches[tourneyMatches.length - 1];
         inheritHome = lastMatch.isHome;
         inheritFormat = lastMatch.matchFormat || '';
         inheritStructure = lastMatch.matchStructure || '';
      }
    }

    const updated = addMatchToStorage({
      profileId: activeProfile.id,
      teamId,
      opponent,
      date: today,
      isHome: inheritHome,
      matchType: (extra?.matchType as any) || 'friendly',
      tournamentName: extra?.tournamentName || '',
      matchLabel: extra?.matchLabel || '',
      matchFormat: inheritFormat,
      matchStructure: inheritStructure,
      scoreMyTeam: 0,
      scoreOpponent: 0,
      arthurGoals: 0,
      arthurAssists: 0,
      scorers: [],
      rating: 0,
      isMotm: false,
      dadComment: '',
      kidInterview: '',
      videos: [],
      status: 'completed',
      id: newId,
    });
    setMatches(updated);
    return newId;
  };

  const isReadOnly = activeProfile?._accessRole === 'viewer';
  const isOwnerProfile = !activeProfile?._accessRole || activeProfile._accessRole === 'owner';
  const cloudOwnerId = activeProfile?._ownerId || user?.id;

  const activeTeam = selectedTeamIds.length === 1
      ? getTeamById(activeProfile?.teams || [], selectedTeamIds[0])
      : activeProfile?.teams?.[0];

  const mainTheme = activeTeam ? getTeamColorStyles(activeTeam.themeColor) : getTeamColorStyles('blue');

  // ── 賽季分享 title ─────────────────────────────────────────────────────────
  const seasonShareTitle = useMemo(() => {
    if (!activeProfile) return '';
    const scopeLabel = selectedTeamIds.length === 1
      ? (getTeamById(activeProfile.teams, selectedTeamIds[0])?.name ?? '')
      : selectedAge !== 'all'
        ? `${activeProfile.name} ${selectedAge}`
        : (activeProfile.teams[0]?.name ?? '');
    const year = new Date().getFullYear();
    return scopeLabel ? `${scopeLabel} · ${year}` : `${year}`;
  }, [activeProfile, selectedAge, selectedTeamIds]);

  if (loading) return null;
  if (currentView === 'setup') return <ProfileSetup initialProfile={activeProfile} onSave={handleSaveProfile} onCancel={() => setCurrentView('cover')} />;
  if (currentView === 'cover' || !activeProfile) return <><CoverPage profiles={allProfiles} onSelectProfile={handleSelectProfile} onAddProfile={handleAddNewProfile} onImportData={() => { setSyncSubset(null); setIsSyncOpen(true); }} onDeleteProfile={handleDeleteProfile} /><SyncModal isOpen={isSyncOpen} onClose={() => setIsSyncOpen(false)} matches={[]} profile={null} onSyncComplete={handleSyncComplete} syncOnlyMatches={null} /></>;

  return (
    <div className="flex flex-col h-[100dvh] bg-slate-100 overflow-hidden">
      {/* HEADER */}
      <header className={`${mainTheme.headerBg} flex-none z-30 shadow-md transition-colors duration-300 safe-area-top`}>
        <div className="max-w-2xl mx-auto px-4 py-3">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-10 h-10 shrink-0 rounded-full bg-white border-2 border-white/30 overflow-hidden shadow-sm relative">
                {activeProfile.avatar ? <img src={activeProfile.avatar} alt="Profile" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center bg-slate-200 text-slate-400"><i className="fas fa-user"></i></div>}
              </div>

              {activeTab === 'matches' && !isSelectionMode ? (
                  <div className="flex-1 min-w-0 transition-all"><div className="relative"><i className="fas fa-search absolute left-2 top-1/2 -translate-y-1/2 text-white/50 text-xs"></i><input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder={t.searchPlaceholder} className="w-full bg-black/10 border border-white/20 rounded-full py-1.5 pl-8 pr-3 text-xs text-white placeholder-white/50 outline-none focus:bg-black/20" /></div></div>
              ) : (
                  <div><h1 className={`text-lg font-bold leading-tight ${mainTheme.headerText}`}>{activeProfile.name}{t.matchDiary}</h1></div>
              )}
            </div>
            <div className="flex items-center gap-2 pl-2">
                <button 
                    onClick={toggleLanguage}
                    className="w-9 h-9 rounded-full flex items-center justify-center bg-black/10 hover:bg-black/20 text-white text-xs font-bold transition-colors"
                >
                    {language === 'zh' ? 'EN' : '中'}
                </button>

                {activeTab === 'matches' && <button onClick={toggleSelectionMode} className={`${isSelectionMode ? 'bg-white text-slate-800' : 'bg-black/20 text-white hover:bg-black/30'} w-9 h-9 rounded-full flex items-center justify-center backdrop-blur-sm transition-colors`}><i className={`fas ${isSelectionMode ? 'fa-check-square' : 'fa-list-ul'} text-sm`}></i></button>}
                {!isSelectionMode && (
                    <div className="relative">
                        <button onClick={() => setIsSettingsOpen(true)} className="relative bg-black/20 hover:bg-black/30 text-white w-9 h-9 rounded-full flex items-center justify-center backdrop-blur-sm transition-colors">
                            <i className="fas fa-cog text-sm"></i>
                            {showBackupAlert && <span className="absolute top-0 right-0 w-3 h-3 bg-red-500 rounded-full border-2 border-white"></span>}
                        </button>
                    </div>
                )}
            </div>
          </div>
        </div>
      </header>

      {/* Read-Only Shared Family Banner */}
      {isReadOnly && (
        <div className="bg-blue-600 text-white text-[11px] font-bold px-4 py-1.5 text-center flex items-center justify-center gap-2 flex-none shadow-sm">
          <span>👀 {language === 'zh' ? '家庭共享（唯讀模式）— 可自由瀏覽戰報、相簿、數據及下載分享卡' : 'Family Shared (View Only) — Browse matches, photos, stats & share cards'}</span>
        </div>
      )}

      {/* CONTENT */}
      <main className="flex-1 overflow-y-auto pb-40 relative bg-slate-100 w-full min-h-0">
        <div className="max-w-2xl mx-auto min-h-full">
            {activeTab === 'stats' && <AnalyticsDashboard matches={matches} profile={activeProfile} onNavigateToMatch={handleNavigateToMatch} />}
            {activeTab === 'teams' && <TeamManager profile={activeProfile} onUpdateProfile={handleUpdateProfileFromManager} />}
            {activeTab === 'coach' && <CoachReport profile={activeProfile} matches={matches} />}
            
            {activeTab === 'matches' && (
            <div className="animate-fade-in relative">
                {activeProfile.teams.length > 0 && matches.length > 0 && (
                  <div className="sticky top-0 z-20 bg-slate-100/95 backdrop-blur-sm border-b border-slate-200/50 shadow-sm">
                      <div className="px-4 py-3">
                          <TeamAgeFilter
                            teams={activeProfile.teams}
                            selectedAge={selectedAge}
                            selectedTeamIds={selectedTeamIds}
                            showArchived={showArchived}
                            onSelectAge={(age) => { setSelectedAge(age); setSelectedTeamIds([]); }}
                            onToggleTeam={(tid) => setSelectedTeamIds(prev => prev.includes(tid) ? prev.filter(id => id !== tid) : [...prev, tid])}
                            onClearTeamsInAge={() => setSelectedTeamIds([])}
                            rightSlot={
                              <>
                                <button onClick={() => setShowArchived(!showArchived)} className={`flex-none w-8 h-8 rounded-full flex items-center justify-center border transition-all ${showArchived ? 'bg-orange-100 text-orange-600 border-orange-200' : 'bg-white text-slate-400 border-slate-200'}`} title="Toggle Archives"><i className="fas fa-archive text-xs"></i></button>
                                {filteredMatches.filter(m => m.status !== 'scheduled').length > 0 && (
                                  <button
                                    onClick={() => setShowSeasonShare(true)}
                                    className="flex-none w-8 h-8 rounded-full flex items-center justify-center border bg-white text-slate-400 border-slate-200 hover:text-yellow-500 hover:border-yellow-300 transition-all"
                                    title={t.shareSeason}
                                  >
                                    <i className="fas fa-trophy text-xs"></i>
                                  </button>
                                )}
                              </>
                            }
                          />
                      </div>
                      
                      {formGuide && (
                          <div className="px-4 pb-2 pt-0 flex justify-end items-center gap-2 text-[10px] animate-fade-in">
                              <span className="font-bold text-slate-400 uppercase">{t.last5}:</span>
                              <div className="flex gap-1">
                                  {formGuide.map((result, idx) => (
                                      <div 
                                        key={idx} 
                                        className={`w-5 h-5 rounded-full flex items-center justify-center text-white text-[9px] shadow-sm
                                            ${result === 'W' ? 'bg-emerald-500' : result === 'L' ? 'bg-rose-500' : 'bg-slate-400'}`}
                                      >
                                          {result === 'W' ? <i className="fas fa-check"></i> : result === 'L' ? <i className="fas fa-times"></i> : <i className="fas fa-minus"></i>}
                                      </div>
                                  ))}
                              </div>
                          </div>
                      )}
                  </div>
                )}
                <MatchTimeline matches={filteredMatches} profile={activeProfile} isSelectionMode={isSelectionMode} selectedMatchIds={selectedMatchIds} deleteConfirmId={deleteConfirmId} expandedMatchIds={expandedMatchIds} onSelectMatch={handleSelectMatch} onShare={handleShare} onShareTournament={(name, tMatches) => setShareTournament({ name, matches: tMatches })} onEditTournament={(name, tMatches) => setEditingTournament({ name, matches: tMatches })} onEdit={isReadOnly ? () => {} : openEditForm} onTrashClick={isReadOnly ? () => {} : handleTrashClick} onConfirmDelete={isReadOnly ? () => {} : handleConfirmDelete} onCancelDelete={handleCancelDelete} onToggleExpansion={toggleMatchExpansion} onOpenVideo={handleOpenVideo} onOpponentClick={handleOpponentClick} onSaveMatchLabel={isReadOnly ? undefined : handleSaveMatchLabel} scrollToMatchId={scrollToMatchId} onScrollToMatchDone={() => setScrollToMatchId(null)} isFiltered={!!(searchQuery.trim() || selectedAge !== 'all')} journals={journals} onImportProForMatch={isReadOnly ? undefined : (matchId) => { setProImportTargetMatchId(matchId); setShowProImport(true); }} onToggleProDrill={isReadOnly ? undefined : handleToggleProDrill} isReadOnly={isReadOnly} />
            </div>
            )}
            
             {activeTab === 'journal' && (
                <div className="h-full bg-slate-100 pb-16">
                    <JournalSheet 
                        entries={journals} 
                        matches={matches} 
                        onSave={handleSaveJournal} 
                        onDelete={handleDeleteJournal} 
                        teamHex={mainTheme.headerBg.replace('bg-', '')} 
                    />
                </div>
             )}

            {!isSelectionMode && !isReadOnly && activeTab === 'matches' && (
                <div className="fixed bottom-24 right-6 z-40 flex flex-col gap-3 items-end">
                    <button onClick={() => setShowQuickLog(true)}
                        className="bg-amber-400 hover:bg-amber-500 text-white font-black px-4 py-2.5 rounded-full shadow-lg flex items-center gap-2 text-xs transition-transform hover:scale-105 active:scale-95">
                        <i className="fas fa-bolt"></i>{t.quickLog || 'Quick Log'}
                    </button>
                    <button onClick={() => { setEditingMatch(null); setIsFormOpen(true); }} className={`w-14 h-14 ${mainTheme.button} rounded-full shadow-lg flex items-center justify-center text-xl transition-transform hover:scale-110 active:scale-95`}><i className="fas fa-plus"></i></button>
                </div>
            )}

            {isSelectionMode && (
                <div className="fixed bottom-24 left-4 right-4 bg-white rounded-2xl shadow-2xl border border-slate-200 p-2 z-50 flex items-center justify-between animate-fade-in flex-col gap-3">
                    <div className="flex items-center justify-between w-full px-2">
                        <button onClick={toggleSelectionMode} className="w-10 h-10 flex flex-col items-center justify-center text-slate-400 hover:text-slate-600"><i className="fas fa-times text-lg"></i></button>
                        <span className="font-bold text-slate-800">{selectedMatchIds.size} {t.selected}</span>
                        <button onClick={handleSelectAllFiltered} className="text-xs font-bold text-blue-600 hover:bg-blue-50 px-2 py-1 rounded">
                            {t.selectAll} ({filteredMatches.length})
                        </button>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3 w-full">
                         <button onClick={handleCopyReport} disabled={selectedMatchIds.size === 0} className="py-3 bg-slate-100 text-slate-600 rounded-xl font-bold flex flex-col items-center justify-center gap-1 hover:bg-slate-200 disabled:opacity-50">
                             <i className="fas fa-copy text-lg"></i><span className="text-[10px]">{t.copyText}</span>
                         </button>
                         <button onClick={() => { setSyncSubset(matches.filter(m => selectedMatchIds.has(m.id))); setIsSyncOpen(true); setIsSelectionMode(false); }} disabled={selectedMatchIds.size === 0} className="py-3 bg-blue-600 text-white rounded-xl font-bold flex flex-col items-center justify-center gap-1 hover:bg-blue-500 disabled:opacity-50">
                             <i className="fas fa-file-export text-lg"></i><span className="text-[10px]">{t.exportData}</span>
                         </button>
                    </div>
                </div>
            )}
        </div>
      </main>

      {/* NAVBAR */}
      <nav className="fixed bottom-0 w-full bg-white border-t border-slate-200 z-50 safe-area-bottom">
        <div className="max-w-2xl mx-auto grid grid-cols-5 h-16">
            <button onClick={() => transitionTab('matches')} className={`flex flex-col items-center justify-center space-y-1 ${activeTab === 'matches' ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}><i className={`fas fa-list-ul text-lg ${activeTab === 'matches' ? 'scale-110' : ''} transition-transform`}></i><span className="text-[10px] font-bold">{t.navMatches}</span></button>
            <button onClick={() => transitionTab('stats')} className={`flex flex-col items-center justify-center space-y-1 ${activeTab === 'stats' ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}><i className={`fas fa-chart-pie text-lg ${activeTab === 'stats' ? 'scale-110' : ''} transition-transform`}></i><span className="text-[10px] font-bold">{t.navStats}</span></button>
            <button onClick={() => transitionTab('journal')} className={`flex flex-col items-center justify-center space-y-1 ${activeTab === 'journal' ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}><i className={`fas fa-book text-lg ${activeTab === 'journal' ? 'scale-110' : ''} transition-transform`}></i><span className="text-[10px] font-bold">{t.navJournal}</span></button>
            <button onClick={() => transitionTab('coach')} className={`flex flex-col items-center justify-center space-y-1 ${activeTab === 'coach' ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}><i className={`fas fa-magic text-lg ${activeTab === 'coach' ? 'scale-110' : ''} transition-transform`}></i><span className="text-[10px] font-bold">{t.navCoach}</span></button>
            <button onClick={() => transitionTab('teams')} className={`flex flex-col items-center justify-center space-y-1 ${activeTab === 'teams' ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}><i className={`fas fa-users-cog text-lg ${activeTab === 'teams' ? 'scale-110' : ''} transition-transform`}></i><span className="text-[10px] font-bold">{t.manageTeams}</span></button>
        </div>
      </nav>

      {/* Settings Sidebar */}
      {isSettingsOpen && (
          <div className="fixed inset-0 z-[100] flex justify-end">
              <div 
                  className="absolute inset-0 bg-transparent transition-opacity" 
                  onClick={() => setIsSettingsOpen(false)}
              ></div>
              <div 
                  className="relative w-full max-w-sm h-full bg-slate-50 shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 overflow-y-auto border-l border-slate-200"
              >
                  <div className="flex-none p-4 flex justify-end">
                      <button 
                          onClick={() => setIsSettingsOpen(false)} 
                          className="w-8 h-8 flex items-center justify-center rounded-full bg-slate-200 text-slate-600 hover:bg-slate-300 transition-colors"
                      >
                          <i className="fas fa-times"></i>
                      </button>
                  </div>
                  
                  <div className="flex-1 p-4 flex flex-col space-y-4">
                      {/* Profile Card */}
                      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 text-center relative pointer-events-auto">
                          <div className="w-20 h-20 rounded-full bg-slate-100 mx-auto mb-4 overflow-hidden border-4 border-white shadow-md relative">
                              {activeProfile?.avatar ? <img src={activeProfile.avatar} className="w-full h-full object-cover"/> : <i className="fas fa-user text-3xl text-slate-300 mt-5"></i>}
                          </div>
                          <h2 className="text-xl font-bold text-slate-800 mb-6">{activeProfile?.name}</h2>
                          
                          {!isReadOnly && (
                            <button onClick={() => { setIsSettingsOpen(false); setProImportTargetMatchId(null); setShowProImport(true); }} className="w-full py-3 bg-slate-900 text-amber-300 font-bold mb-3 hover:bg-slate-800 transition-colors rounded-xl flex items-center justify-center gap-2 shadow-sm">
                                <i className="fas fa-bolt text-xs" />
                                {language === 'zh' ? '匯入 AI Pro 影片數據' : 'Import AI Pro Video Data'}
                            </button>
                          )}
                          {user && isOwnerProfile && (
                            <button onClick={() => { setIsSettingsOpen(false); setShowFamilyShare(true); }} className="w-full py-3 bg-blue-50 text-blue-700 border border-blue-200 font-bold mb-3 hover:bg-blue-100 transition-colors rounded-xl flex items-center justify-center gap-2">
                                <i className="fas fa-users text-xs" />
                                {language === 'zh' ? '👨‍👩‍👦 家庭共享與權限管理' : '👨‍👩‍👦 Family Sharing'}
                            </button>
                          )}
                          {!isReadOnly && (
                            <button onClick={() => { setIsSettingsOpen(false); handleEditProfile(); }} className="w-full py-3 text-blue-600 font-bold mb-3 hover:bg-blue-50 transition-colors rounded-xl">{t.editProfile || 'Edit Profile'}</button>
                          )}
                          <button onClick={() => { setIsSettingsOpen(false); handleSwitchUser(); }} className="w-full py-3 text-slate-600 font-bold mb-3 hover:bg-slate-50 transition-colors rounded-xl">{t.switchUser}</button>
                          <button onClick={() => { setIsSettingsOpen(false); setSyncSubset(null); setIsSyncOpen(true); }} className="w-full py-3 text-slate-600 font-bold hover:bg-slate-50 transition-colors rounded-xl relative">
                              {t.importExport || 'Import/Export'}
                              {showBackupAlert && <span className="absolute top-1/2 -translate-y-1/2 right-4 w-3 h-3 bg-red-500 rounded-full border-2 border-white"></span>}
                          </button>
                      </div>

                      {/* Cloud Account Card */}
                      <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 pointer-events-auto">
                          <div className="flex items-center justify-between mb-2">
                              <span className="text-xs font-black text-slate-500 uppercase flex items-center gap-1.5">
                                  <i className="fas fa-cloud text-blue-500" />
                                  {language === 'zh' ? 'Google 雲端帳戶' : 'Google Cloud Account'}
                              </span>
                              {user && (
                                  <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                                      {language === 'zh' ? '已連線' : 'Connected'}
                                  </span>
                              )}
                          </div>
                          {user ? (
                              <div className="space-y-2">
                                  <p className="text-xs text-slate-600 truncate font-semibold">{user.email}</p>
                                  <div className="grid grid-cols-2 gap-2">
                                      <button onClick={() => pullFromCloud()} disabled={syncing} className="py-2 bg-blue-50 text-blue-600 rounded-xl text-xs font-bold hover:bg-blue-100">
                                          <i className={`fas fa-sync-alt mr-1 ${syncing ? 'fa-spin' : ''}`} />
                                          {language === 'zh' ? '同步雲端' : 'Sync Now'}
                                      </button>
                                      <button onClick={() => signOut()} className="py-2 bg-slate-100 text-slate-600 rounded-xl text-xs font-bold hover:bg-rose-50 hover:text-rose-600">
                                          {language === 'zh' ? '登出' : 'Sign Out'}
                                      </button>
                                  </div>
                              </div>
                          ) : isCloudConfigured ? (
                              <button onClick={() => signIn()} className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-sm">
                                  <i className="fab fa-google" />
                                  {language === 'zh' ? '使用 Google 帳戶登入同步' : 'Sign in with Google'}
                              </button>
                          ) : (
                              <p className="text-[11px] text-slate-400">
                                  {language === 'zh'
                                    ? '尚未設定 Supabase 環境變數（目前為本地儲存模式）'
                                    : 'Supabase env vars not set (Local mode active)'}
                              </p>
                          )}
                      </div>

                      {/* Support Card */}
                      <div className="bg-[#FFF8EB] p-6 rounded-2xl shadow-sm border border-amber-100 text-center relative overflow-hidden pointer-events-auto">
                          <h3 className="text-lg font-bold text-slate-800 mb-2">{t.supportDevTitle}</h3>
                          <p className="text-xs text-slate-600 mb-4 leading-relaxed opacity-90">{t.supportDevDesc}</p>
                          <a 
                              href="https://buymeacoffee.com/jcfromhk" 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center w-full gap-2 bg-[#FFDD00] text-black font-black px-6 py-3 rounded-full shadow-md hover:shadow-lg hover:scale-[1.02] transition-all text-sm"
                          >
                              <span className="text-base">☕</span> {t.buyCoffeeBtn}
                          </a>
                      </div>
                  </div>
              </div>
          </div>
      )}

      {/* ── Modals ── */}
      <MatchForm isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} onSubmit={handleFormSubmit} profile={activeProfile} initialData={editingMatch} previousMatches={matches} onAddTeammate={handleAddTeammate} />
      <SyncModal isOpen={isSyncOpen} onClose={() => setIsSyncOpen(false)} matches={matches} profile={activeProfile} onSyncComplete={handleSyncComplete} syncOnlyMatches={syncSubset} />
      <ProImportModal isOpen={showProImport} onClose={() => { setShowProImport(false); setProImportTargetMatchId(null); }} matches={matches} defaultMatchId={proImportTargetMatchId} onApply={handleApplyProTelemetry} />
      <FamilyShareModal isOpen={showFamilyShare} onClose={() => setShowFamilyShare(false)} />
      <VideoModal isOpen={!!viewingVideoId} videoId={viewingVideoId} onClose={() => setViewingVideoId(null)} />
      
      {/* 單場分享 — mode="match" */}
      {shareMatch && (
        <ShareCard
          mode="match"
          isOpen={!!shareMatch}
          onClose={() => setShareMatch(null)}
          match={shareMatch}
          profile={activeProfile}
        />
      )}

      {/* 賽季分享 — mode="season" */}
      {showSeasonShare && (
        <ShareCard
          mode="season"
          isOpen={showSeasonShare}
          onClose={() => setShowSeasonShare(false)}
          matches={filteredMatches}
          profile={activeProfile}
          title={seasonShareTitle}
        />
      )}

      {/* 杯賽分享 — mode="tournament" */}
      {shareTournament && (
        <ShareCard
          mode="tournament"
          isOpen={!!shareTournament}
          onClose={() => setShareTournament(null)}
          matches={shareTournament.matches}
          profile={activeProfile}
          tournamentName={shareTournament.name}
        />
      )}

      {/* 杯賽編輯 — TournamentEditModal */}
      {editingTournament && (
        <TournamentEditModal
          isOpen={!!editingTournament}
          onClose={() => setEditingTournament(null)}
          tournamentName={editingTournament.name}
          matches={editingTournament.matches}
          onSave={updates => handleTournamentSave(editingTournament.name, editingTournament.matches, updates)}
        />
      )}

      {selectedOpponent && <OpponentStatsModal isOpen={!!selectedOpponent} onClose={() => setSelectedOpponent(null)} opponentName={selectedOpponent} allMatches={matches} profile={activeProfile} />}
      <OnboardingModal isOpen={showOnboarding} onComplete={handleOnboardingComplete} />
      <WhatsNewModal isOpen={showWhatsNew} onClose={handleCloseWhatsNew} />

      {activeProfile && (
        <QuickLogSheet
          isOpen={showQuickLog}
          onClose={() => setShowQuickLog(false)}
          matches={matches}
          profile={activeProfile}
          onSave={handleQuickLogSave}
          onCreateMatch={handleQuickLogCreate}
        />
      )}
    </div>
  );
};

export default App;
