import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { User } from '@supabase/supabase-js';
import {
  isSupabaseConfigured,
  getCloudUser,
  onCloudAuthChange,
  signInWithGoogle,
  signOutCloud,
  pullAllCloudData,
  pushAllLocalDataToCloud,
  pushJournalsToCloud,
} from '../services/supabase';
import {
  getAllProfiles,
  getMatches,
  getAllJournalsByProfile,
  getCoachAvatars,
  saveAllProfiles,
  saveMatches,
  saveJournals,
  saveAllCoachReports,
  saveAllCoachAvatars,
} from '../services/storage';

interface AuthContextValue {
  user: User | null;
  authLoading: boolean;
  isCloudConfigured: boolean;
  syncing: boolean;
  lastSyncedAt: number | null;
  signIn: () => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  pullFromCloud: () => Promise<boolean>;
  pushLocalToCloud: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  authLoading: false,
  isCloudConfigured: false,
  syncing: false,
  lastSyncedAt: null,
  signIn: async () => ({}),
  signOut: async () => {},
  pullFromCloud: async () => false,
  pushLocalToCloud: async () => false,
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const configured = isSupabaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(configured);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const pullFromCloudForUser = useCallback(async (u: User): Promise<boolean> => {
    setSyncing(true);
    try {
      const snapshot = await pullAllCloudData(u.id);
      if (!snapshot) return false;

      // If cloud has data, hydrate localStorage cache cleanly
      if (snapshot.profiles.length > 0) {
        saveAllProfiles(snapshot.profiles);
      }
      if (snapshot.matches.length > 0) {
        saveMatches(snapshot.matches);
      }
      // Merge journals safely: rescue any local-only journals (e.g. from V1 phone localStorage!)
      // and auto-push them to Supabase so legacy journals are NEVER lost on upgrade!
      const localJournalsMap = getAllJournalsByProfile();
      const allProfileIds = new Set([
        ...Object.keys(snapshot.journalsByProfile),
        ...Object.keys(localJournalsMap),
      ]);
      for (const pid of allProfileIds) {
        const cloudList = snapshot.journalsByProfile[pid] || [];
        const localList = localJournalsMap[pid] || [];
        const mergedMap = new Map<string, typeof cloudList[number]>();
        localList.forEach((j) => mergedMap.set(j.id, j));
        cloudList.forEach((j) => mergedMap.set(j.id, j));
        const merged = Array.from(mergedMap.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        if (merged.length > 0) {
          saveJournals(pid, merged);
          // If local had journals missing from cloud, auto-upload them now!
          if (merged.length > cloudList.length) {
            pushJournalsToCloud(u.id, pid, merged).catch(console.error);
          }
        }
      }
      if (snapshot.coachReports.length > 0) {
        saveAllCoachReports(snapshot.coachReports);
      }
      if (Object.keys(snapshot.coachAvatars).length > 0) {
        saveAllCoachAvatars(snapshot.coachAvatars);
      }

      // If cloud is completely empty but device has local data, auto-push local data up!
      if (snapshot.profiles.length === 0 && getAllProfiles().length > 0) {
        const localProfiles = getAllProfiles();
        const localMatches = getMatches();
        const localJournals = getAllJournalsByProfile();
        const rawReports = localStorage.getItem('arthur_coach_reports_v1');
        const localReports = rawReports ? JSON.parse(rawReports) : [];
        const localAvatars = getCoachAvatars();

        const { profiles: cleanedProfiles } = await pushAllLocalDataToCloud(u.id, {
          profiles: localProfiles,
          matches: localMatches,
          journalsByProfile: localJournals,
          coachReports: localReports,
          coachAvatars: localAvatars,
        });
        saveAllProfiles(cleanedProfiles);
      }

      setLastSyncedAt(Date.now());
      window.dispatchEvent(new CustomEvent('pfmd-cloud-synced'));
      return true;
    } catch (err) {
      console.error('Cloud pull error:', err);
      return false;
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    if (!configured) {
      setAuthLoading(false);
      return;
    }
    let mounted = true;
    getCloudUser()
      .then((u) => {
        if (!mounted) return;
        setUser(u);
        setAuthLoading(false);
        if (u) pullFromCloudForUser(u);
      })
      .catch(() => {
        if (mounted) setAuthLoading(false);
      });

    const unsub = onCloudAuthChange((u) => {
      if (!mounted) return;
      setUser(u);
      if (u) pullFromCloudForUser(u);
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, [configured, pullFromCloudForUser]);

  const pullFromCloud = useCallback(async () => {
    if (!user) return false;
    return pullFromCloudForUser(user);
  }, [user, pullFromCloudForUser]);

  const pushLocalToCloud = useCallback(async () => {
    if (!user) return false;
    setSyncing(true);
    try {
      const localProfiles = getAllProfiles();
      const localMatches = getMatches();
      const localJournals = getAllJournalsByProfile();
      const rawReports = localStorage.getItem('arthur_coach_reports_v1');
      const localReports = rawReports ? JSON.parse(rawReports) : [];
      const localAvatars = getCoachAvatars();

      const { profiles: cleanedProfiles } = await pushAllLocalDataToCloud(user.id, {
        profiles: localProfiles,
        matches: localMatches,
        journalsByProfile: localJournals,
        coachReports: localReports,
        coachAvatars: localAvatars,
      });
      saveAllProfiles(cleanedProfiles);
      setLastSyncedAt(Date.now());
      window.dispatchEvent(new CustomEvent('pfmd-cloud-synced'));
      return true;
    } catch (err) {
      console.error('Cloud push error:', err);
      return false;
    } finally {
      setSyncing(false);
    }
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        isCloudConfigured: configured,
        syncing,
        lastSyncedAt,
        signIn: signInWithGoogle,
        signOut: signOutCloud,
        pullFromCloud,
        pushLocalToCloud,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
