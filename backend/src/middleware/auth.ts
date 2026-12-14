import type { NextFunction, Request, Response } from 'express';
import { supabaseAdmin } from '../lib/supabase';
import { HttpError } from '../lib/errors';

interface CachedAuth {
  auth: NonNullable<Request['auth']>;
  expiresAt: number;
}

const AUTH_CACHE = new Map<string, CachedAuth>();
const CACHE_TTL_MS = 60_000; // Cache 60 detik di memori server

/**
 * Verifikasi JWT Supabase dari header `Authorization: Bearer <access_token>`.
 * Menggunakan in-memory cache singkat agar navigasi & operasi CRUD tidak berulang kali menembak Supabase Auth API.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) throw new HttpError(401, 'UNAUTHORIZED', 'Silakan login terlebih dahulu');

  const now = Date.now();
  const cached = AUTH_CACHE.get(token);
  if (cached && cached.expiresAt > now) {
    req.auth = cached.auth;
    return next();
  }

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) {
    AUTH_CACHE.delete(token);
    throw new HttpError(401, 'UNAUTHORIZED', 'Sesi tidak valid atau sudah berakhir');
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('role, full_name')
    .eq('id', data.user.id)
    .maybeSingle();

  if (profileError) {
    console.error('DETAIL PROFILE ERROR:', profileError);
    throw new HttpError(500, 'DATABASE_ERROR', `Gagal memuat profil: ${profileError.message}`);
  }
  if (!profile) throw new HttpError(401, 'UNAUTHORIZED', 'Profil tidak ditemukan');

  const authPayload: NonNullable<Request['auth']> = {
    id: data.user.id,
    email: data.user.email,
    role: profile.role === 'admin' ? 'admin' : 'customer',
    fullName: profile.full_name ?? '',
  };

  // Bersihkan cache jika terlalu besar
  if (AUTH_CACHE.size > 500) AUTH_CACHE.clear();
  AUTH_CACHE.set(token, { auth: authPayload, expiresAt: now + CACHE_TTL_MS });

  req.auth = authPayload;
  next();
}

/** Harus dipasang SETELAH requireAuth. */
export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (req.auth?.role !== 'admin') {
    throw new HttpError(403, 'FORBIDDEN', 'Anda tidak memiliki akses');
  }
  next();
}