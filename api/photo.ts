// ── Vercel Serverless Function: /api/photo ───────────────────────────────────
// Securely uploads/deletes compressed WebP match photos to Cloudflare R2
// using native Node crypto (AWS SigV4) — zero extra npm packages required.
// Verifies the caller's Supabase Google Auth JWT before allowing any write.

import crypto from 'crypto';

const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID;
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME || 'profootball-media';
const R2_PUBLIC_URL = (process.env.R2_PUBLIC_URL || '').replace(/\/+$/, '');
const SUPABASE_URL = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function signR2Request(params: {
  method: 'PUT' | 'DELETE';
  objectKey: string;
  body: Buffer;
  contentType?: string;
}) {
  const host = `${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${R2_BUCKET_NAME}/${params.objectKey.split('/').map(encodeURIComponent).join('/')}`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'auto';
  const service = 's3';
  const payloadHash = sha256Hex(params.body);

  const headers: Record<string, string> = {
    host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (params.contentType) {
    headers['content-type'] = params.contentType;
  }

  const sortedKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k]}\n`).join('');
  const signedHeaders = sortedKeys.join(';');

  const canonicalRequest = [
    params.method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${R2_SECRET_ACCESS_KEY}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  const authHeader = `AWS4-HMAC-SHA256 Credential=${R2_ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    url: `https://${host}${canonicalUri}`,
    headers: {
      ...headers,
      Authorization: authHeader,
    },
  };
}

async function verifySupabaseUser(authHeader?: string): Promise<{ id: string; email?: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ') || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return null;
  }
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        Authorization: authHeader,
        apikey: SUPABASE_ANON_KEY,
      },
    });
    if (!res.ok) return null;
    const user = await res.json();
    return user?.id ? { id: user.id, email: user.email } : null;
  } catch {
    return null;
  }
}

export default async function handler(req: any, res: any) {
  // Check if R2 is configured; return 501 so frontend seamlessly falls back to Supabase Storage
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_PUBLIC_URL) {
    return res.status(501).json({ configured: false, error: 'Cloudflare R2 not configured yet' });
  }

  const user = await verifySupabaseUser(req.headers?.authorization);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized: please sign in with Google' });
  }

  try {
    if (req.method === 'POST') {
      const { path, base64, contentType = 'image/webp' } = req.body || {};
      if (!path || !base64) {
        return res.status(400).json({ error: 'Missing path or base64 payload' });
      }
      // Strictly scope uploads under the authenticated user's folder
      const cleanRel = String(path).replace(/^\/+/, '').replace(/\.\./g, '');
      const objectKey = cleanRel.startsWith(`${user.id}/`) ? cleanRel : `${user.id}/${cleanRel}`;
      const buffer = Buffer.from(String(base64), 'base64');

      // Safety cap: 2MB per compressed WebP photo
      if (buffer.length > 2 * 1024 * 1024) {
        return res.status(413).json({ error: 'Image too large after compression (max 2MB)' });
      }

      const signed = signR2Request({ method: 'PUT', objectKey, body: buffer, contentType });
      const putRes = await fetch(signed.url, {
        method: 'PUT',
        headers: signed.headers,
        body: buffer,
      });

      if (!putRes.ok) {
        const errTxt = await putRes.text();
        console.error('R2 PUT failed:', putRes.status, errTxt);
        return res.status(502).json({ error: 'R2 upload failed' });
      }

      return res.status(200).json({
        url: `${R2_PUBLIC_URL}/${objectKey}`,
        storagePath: `r2:${objectKey}`,
      });
    }

    if (req.method === 'DELETE') {
      const { storagePath } = req.body || {};
      if (!storagePath || !String(storagePath).startsWith('r2:')) {
        return res.status(400).json({ error: 'Invalid R2 storagePath' });
      }
      const objectKey = String(storagePath).slice(3);
      if (!objectKey.startsWith(`${user.id}/`)) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      const signed = signR2Request({ method: 'DELETE', objectKey, body: Buffer.alloc(0) });
      await fetch(signed.url, { method: 'DELETE', headers: signed.headers });
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err: any) {
    console.error('Photo API error:', err);
    return res.status(500).json({ error: err?.message || 'Internal server error' });
  }
}
