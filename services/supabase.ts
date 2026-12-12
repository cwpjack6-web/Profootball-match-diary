import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { MatchData, UserProfile, JournalEntry, CoachReport, MatchPhoto } from '../types';
import { sanitizeMatchData } from '../utils/sanitize';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const MEDIA_BUCKET = 'match-media';

export const isSupabaseConfigured = (): boolean =>
  Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && SUPABASE_URL.startsWith('http'));

let client: SupabaseClient | null = null;

export const getSupabase = (): SupabaseClient | null => {
  if (!isSupabaseConfigured()) return null;
  if (!client) {
    client = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return client;
};

// ── Auth Helpers ─────────────────────────────────────────────────────────────

export async function signInWithGoogle(): Promise<{ error?: string }> {
  const sb = getSupabase();
  if (!sb) return { error: 'Supabase is not configured yet.' };
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
    },
  });
  return error ? { error: error.message } : {};
}

export async function signOutCloud(): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  await sb.auth.signOut();
}

export async function getCloudUser(): Promise<User | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data } = await sb.auth.getUser();
  return data.user ?? null;
}

export function onCloudAuthChange(cb: (user: User | null) => void): () => void {
  const sb = getSupabase();
  if (!sb) return () => {};
  const { data } = sb.auth.onAuthStateChange((_event, session) => {
    cb(session?.user ?? null);
  });
  return () => data.subscription.unsubscribe();
}

// ── Image Compression (WebP ~150KB) & Storage Upload ─────────────────────────

export async function compressImageToWebP(
  file: File | Blob,
  maxDimension = 1400,
  quality = 0.82
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        const scale = maxDimension / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas context unavailable'));
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('WebP compression failed'));
        },
        'image/webp',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image for compression'));
    };
    img.src = url;
  });
}

export async function uploadMatchPhoto(
  userId: string,
  matchId: string,
  file: File,
  caption?: string
): Promise<MatchPhoto> {
  const sb = getSupabase();
  if (!sb) throw new Error('Please configure Supabase and sign in with Google to upload photos.');

  const webpBlob = await compressImageToWebP(file, 1400, 0.82);
  const photoId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const storagePath = `${userId}/matches/${matchId}/${photoId}.webp`;

  const { error } = await sb.storage.from(MEDIA_BUCKET).upload(storagePath, webpBlob, {
    contentType: 'image/webp',
    upsert: true,
    cacheControl: '31536000',
  });
  if (error) throw new Error(error.message);

  const { data } = sb.storage.from(MEDIA_BUCKET).getPublicUrl(storagePath);
  return {
    id: photoId,
    url: data.publicUrl,
    storagePath,
    caption: caption || '',
    uploadedAt: Date.now(),
  };
}

export async function deleteMatchPhotoFromStorage(storagePath?: string): Promise<void> {
  if (!storagePath) return;
  const sb = getSupabase();
  if (!sb) return;
  await sb.storage.from(MEDIA_BUCKET).remove([storagePath]);
}

/** Offloads a large base64 data URL (e.g. player avatar) into Supabase Storage */
export async function offloadBase64Image(
  userId: string,
  folder: string,
  id: string,
  dataUrl: string | null | undefined
): Promise<string | null> {
  if (!dataUrl) return null;
  if (!dataUrl.startsWith('data:image/')) return dataUrl;
  const sb = getSupabase();
  if (!sb) return dataUrl;

  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const webp = await compressImageToWebP(blob, 512, 0.85);
    const path = `${userId}/${folder}/${id}.webp`;
    const { error } = await sb.storage.from(MEDIA_BUCKET).upload(path, webp, {
      contentType: 'image/webp',
      upsert: true,
      cacheControl: '31536000',
    });
    if (error) return dataUrl;
    const { data } = sb.storage.from(MEDIA_BUCKET).getPublicUrl(path);
    return `${data.publicUrl}?t=${Date.now()}`;
  } catch {
    return dataUrl;
  }
}

// ── Cloud Sync (Pull & Push) ─────────────────────────────────────────────────

export interface CloudSnapshot {
  profiles: UserProfile[];
  matches: MatchData[];
  journalsByProfile: Record<string, JournalEntry[]>;
  coachReports: CoachReport[];
  coachAvatars: Record<string, string>;
}

export async function pullAllCloudData(userId: string): Promise<CloudSnapshot | null> {
  const sb = getSupabase();
  if (!sb) return null;

  const [profRes, matchRes, jourRes, repRes, setRes] = await Promise.all([
    sb.from('profiles').select('data').eq('user_id', userId),
    sb.from('matches').select('data').eq('user_id', userId),
    sb.from('journals').select('profile_id, data').eq('user_id', userId),
    sb.from('coach_reports').select('data').eq('user_id', userId),
    sb.from('user_settings').select('coach_avatars').eq('user_id', userId).maybeSingle(),
  ]);

  if (profRes.error) throw new Error(profRes.error.message);
  if (matchRes.error) throw new Error(matchRes.error.message);

  const profiles = (profRes.data || []).map((r: any) => r.data as UserProfile);
  const matches = (matchRes.data || []).map((r: any) => sanitizeMatchData(r.data as MatchData).match);

  const journalsByProfile: Record<string, JournalEntry[]> = {};
  (jourRes.data || []).forEach((r: any) => {
    const pid = r.profile_id as string;
    if (!journalsByProfile[pid]) journalsByProfile[pid] = [];
    journalsByProfile[pid].push(r.data as JournalEntry);
  });

  const coachReports = (repRes.data || []).map((r: any) => r.data as CoachReport);
  const coachAvatars = (setRes.data?.coach_avatars as Record<string, string>) || {};

  return { profiles, matches, journalsByProfile, coachReports, coachAvatars };
}

export async function pushProfileToCloud(userId: string, profile: UserProfile): Promise<UserProfile> {
  const sb = getSupabase();
  if (!sb) return profile;

  const cleanAvatar = await offloadBase64Image(userId, 'avatars', profile.id, profile.avatar);
  const cleanTeams = await Promise.all(
    (profile.teams || []).map(async (team) => ({
      ...team,
      logo: await offloadBase64Image(userId, 'team_logos', team.id, team.logo),
    }))
  );
  const cleanedProfile: UserProfile = { ...profile, avatar: cleanAvatar, teams: cleanTeams };

  await sb.from('profiles').upsert(
    {
      user_id: userId,
      id: cleanedProfile.id,
      data: cleanedProfile,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,id' }
  );
  return cleanedProfile;
}

export async function deleteProfileFromCloud(userId: string, profileId: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  await Promise.all([
    sb.from('profiles').delete().eq('user_id', userId).eq('id', profileId),
    sb.from('matches').delete().eq('user_id', userId).eq('profile_id', profileId),
    sb.from('journals').delete().eq('user_id', userId).eq('profile_id', profileId),
    sb.from('coach_reports').delete().eq('user_id', userId).eq('profile_id', profileId),
  ]);
}

export async function pushMatchToCloud(userId: string, match: MatchData): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const { match: clean } = sanitizeMatchData(match);
  await sb.from('matches').upsert(
    {
      user_id: userId,
      id: clean.id,
      profile_id: clean.profileId,
      match_date: clean.date || null,
      opponent: clean.opponent || null,
      team_id: clean.teamId || null,
      has_pro_analysis: Boolean(clean.proAnalysis),
      data: clean,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,id' }
  );
}

export async function pushMatchesBatchToCloud(userId: string, matches: MatchData[]): Promise<void> {
  const sb = getSupabase();
  if (!sb || matches.length === 0) return;
  const rows = matches.map((m) => {
    const { match: clean } = sanitizeMatchData(m);
    return {
      user_id: userId,
      id: clean.id,
      profile_id: clean.profileId,
      match_date: clean.date || null,
      opponent: clean.opponent || null,
      team_id: clean.teamId || null,
      has_pro_analysis: Boolean(clean.proAnalysis),
      data: clean,
      updated_at: new Date().toISOString(),
    };
  });
  // Chunk in batches of 100
  for (let i = 0; i < rows.length; i += 100) {
    const { error } = await sb
      .from('matches')
      .upsert(rows.slice(i, i + 100), { onConflict: 'user_id,id' });
    if (error) throw new Error(error.message);
  }
}

export async function deleteMatchFromCloud(userId: string, matchId: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  await sb.from('matches').delete().eq('user_id', userId).eq('id', matchId);
}

export async function pushJournalsToCloud(
  userId: string,
  profileId: string,
  journals: JournalEntry[]
): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  // Upsert current journals
  if (journals.length > 0) {
    const rows = journals.map((j) => ({
      user_id: userId,
      id: j.id,
      profile_id: profileId,
      entry_date: j.date || null,
      data: j,
      updated_at: new Date().toISOString(),
    }));
    await sb.from('journals').upsert(rows, { onConflict: 'user_id,id' });
  }
}

export async function deleteJournalFromCloud(userId: string, journalId: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  await sb.from('journals').delete().eq('user_id', userId).eq('id', journalId);
}

export async function pushCoachReportToCloud(userId: string, report: CoachReport): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  await sb.from('coach_reports').upsert(
    {
      user_id: userId,
      id: report.id,
      profile_id: report.profileId,
      month_key: report.monthKey || null,
      data: report,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,id' }
  );
}

export async function pushAllLocalDataToCloud(
  userId: string,
  payload: {
    profiles: UserProfile[];
    matches: MatchData[];
    journalsByProfile: Record<string, JournalEntry[]>;
    coachReports: CoachReport[];
    coachAvatars: Record<string, string>;
  }
): Promise<{ profiles: UserProfile[] }> {
  const sb = getSupabase();
  if (!sb) return { profiles: payload.profiles };

  const cleanedProfiles: UserProfile[] = [];
  for (const p of payload.profiles) {
    cleanedProfiles.push(await pushProfileToCloud(userId, p));
  }
  await pushMatchesBatchToCloud(userId, payload.matches);

  for (const [pid, list] of Object.entries(payload.journalsByProfile)) {
    await pushJournalsToCloud(userId, pid, list);
  }

  for (const r of payload.coachReports) {
    await pushCoachReportToCloud(userId, r);
  }

  if (Object.keys(payload.coachAvatars || {}).length > 0) {
    await sb.from('user_settings').upsert(
      {
        user_id: userId,
        coach_avatars: payload.coachAvatars,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
  }

  return { profiles: cleanedProfiles };
}
