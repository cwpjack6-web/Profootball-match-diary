import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { MatchData, UserProfile, JournalEntry, CoachReport, MatchPhoto, FamilyShare, AccessRole } from '../types';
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

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      const comma = res.indexOf(',');
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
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
  const relPath = `matches/${matchId}/${photoId}.webp`;

  // 1. Try Cloudflare R2 via /api/photo first (10GB free, zero egress!)
  try {
    const { data: sessData } = await sb.auth.getSession();
    const token = sessData.session?.access_token;
    if (token) {
      const base64 = await blobToBase64(webpBlob);
      const r2Res = await fetch('/api/photo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          path: relPath,
          base64,
          contentType: 'image/webp',
        }),
      });
      if (r2Res.ok) {
        const json = await r2Res.json();
        return {
          id: photoId,
          url: json.url,
          storagePath: json.storagePath,
          caption: caption || '',
          uploadedAt: Date.now(),
        };
      }
      // If 501 (R2 not configured yet), silently fall back to Supabase Storage below
      if (r2Res.status !== 501 && r2Res.status !== 404) {
        console.warn('R2 upload returned', r2Res.status, '— falling back to Supabase Storage');
      }
    }
  } catch {
    // Network / local dev fallback to Supabase Storage
  }

  // 2. Fallback: Supabase Storage bucket
  const storagePath = `${userId}/${relPath}`;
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

  if (storagePath.startsWith('r2:')) {
    try {
      const { data: sessData } = await sb.auth.getSession();
      const token = sessData.session?.access_token;
      if (token) {
        await fetch('/api/photo', {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ storagePath }),
        });
      }
    } catch { /* ignore */ }
    return;
  }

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

  // Notice: no `.eq('user_id', userId)` filter on profiles/matches/journals/coach_reports
  // because Supabase RLS automatically returns BOTH owned rows AND rows shared via `family_shares`!
  const [profRes, matchRes, jourRes, repRes, setRes, shareRes] = await Promise.all([
    sb.from('profiles').select('user_id, data'),
    sb.from('matches').select('user_id, data'),
    sb.from('journals').select('user_id, profile_id, data'),
    sb.from('coach_reports').select('user_id, data'),
    sb.from('user_settings').select('coach_avatars').eq('user_id', userId).maybeSingle(),
    sb.from('family_shares').select('*'),
  ]);

  if (profRes.error) throw new Error(profRes.error.message);
  if (matchRes.error) throw new Error(matchRes.error.message);

  // Build lookup of shared owner_id -> { role, owner_email }
  const shareByOwner = new Map<string, { role: 'viewer' | 'editor'; owner_email: string }>();
  if (!shareRes.error && Array.isArray(shareRes.data)) {
    (shareRes.data as FamilyShare[]).forEach((fs) => {
      if (fs.owner_id !== userId) {
        shareByOwner.set(fs.owner_id, { role: fs.role, owner_email: fs.owner_email });
      }
    });
  }

  const profiles = (profRes.data || []).map((r: any) => {
    const raw = r.data as UserProfile;
    const ownerId = r.user_id as string;
    const isOwner = ownerId === userId;
    const shareInfo = shareByOwner.get(ownerId);
    const accessRole: AccessRole = isOwner ? 'owner' : (shareInfo?.role || 'viewer');
    return {
      ...raw,
      _ownerId: ownerId,
      _ownerEmail: shareInfo?.owner_email,
      _accessRole: accessRole,
    };
  });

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

// ── Family Sharing Management (Owner invites Wife / Grandparents / Coach) ───

export async function getMyFamilyShares(ownerId: string): Promise<FamilyShare[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from('family_shares')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false });
  if (error) {
    console.warn('family_shares table not migrated yet:', error.message);
    return [];
  }
  return (data || []) as FamilyShare[];
}

export async function inviteFamilyMember(
  ownerId: string,
  ownerEmail: string,
  memberEmail: string,
  role: 'viewer' | 'editor'
): Promise<{ data?: FamilyShare; error?: string }> {
  const sb = getSupabase();
  if (!sb) return { error: 'Supabase not configured' };
  const cleanEmail = memberEmail.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { error: 'Please enter a valid Gmail address' };
  }
  const { data, error } = await sb
    .from('family_shares')
    .upsert(
      {
        owner_id: ownerId,
        owner_email: ownerEmail.trim().toLowerCase(),
        member_email: cleanEmail,
        role,
      },
      { onConflict: 'owner_id,member_email' }
    )
    .select()
    .single();
  if (error) return { error: error.message };
  return { data: data as FamilyShare };
}

export async function updateFamilyMemberRole(
  shareId: string,
  role: 'viewer' | 'editor'
): Promise<{ error?: string }> {
  const sb = getSupabase();
  if (!sb) return { error: 'Supabase not configured' };
  const { error } = await sb.from('family_shares').update({ role }).eq('id', shareId);
  return error ? { error: error.message } : {};
}

export async function removeFamilyMember(shareId: string): Promise<{ error?: string }> {
  const sb = getSupabase();
  if (!sb) return { error: 'Supabase not configured' };
  const { error } = await sb.from('family_shares').delete().eq('id', shareId);
  return error ? { error: error.message } : {};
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
