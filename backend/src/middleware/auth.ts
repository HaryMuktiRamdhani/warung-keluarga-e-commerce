import type { NextFunction, Request, Response } from 'express';
import { supabaseAdmin } from '../lib/supabase';
import { HttpError } from '../lib/errors';

/**
 * Verifikasi JWT Supabase dari header `Authorization: Bearer <access_token>`.
 * Token divalidasi langsung oleh Supabase Auth (getUser), lalu role dibaca dari tabel profiles.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) throw new HttpError(401, 'UNAUTHORIZED', 'Silakan login terlebih dahulu');

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'UNAUTHORIZED', 'Sesi tidak valid atau sudah berakhir');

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

  req.auth = {
    id: data.user.id,
    email: data.user.email,
    role: profile.role === 'admin' ? 'admin' : 'customer',
    fullName: profile.full_name ?? '',
  };
  next();
}

/** Harus dipasang SETELAH requireAuth. */
export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (req.auth?.role !== 'admin') {
    throw new HttpError(403, 'FORBIDDEN', 'Anda tidak memiliki akses');
  }
  next();
}
