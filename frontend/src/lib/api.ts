import { createClient } from './supabase/client';

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

// Cache token sesi singkat (30 detik) agar tidak memanggil getSession() berkali-kali secara bersamaan
let cachedToken: { token: string | null; expiresAt: number } | null = null;

async function getAccessToken(): Promise<string | null> {
  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now) {
    return cachedToken.token;
  }
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const token = session?.access_token ?? null;
  cachedToken = { token, expiresAt: now + 30_000 };
  return token;
}

// Cache data GET di memori browser agar pindah-pindah halaman langsung instan
const GET_CACHE = new Map<string, { data: unknown; expiresAt: number }>();
const INFLIGHT_GET = new Map<string, Promise<unknown>>();
const GET_TTL_MS = 45_000; // 45 detik

/** Panggil backend Express dengan access token Supabase milik user yang sedang login. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();

  // Jika mutasi data (POST/PUT/PATCH/DELETE), hapus cache GET agar data selalu sinkron setelah CRUD
  if (method !== 'GET') {
    GET_CACHE.clear();
  } else {
    const cached = GET_CACHE.get(path);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }
    const existingFlight = INFLIGHT_GET.get(path);
    if (existingFlight) {
      return existingFlight as Promise<T>;
    }
  }

  const runRequest = async (): Promise<T> => {
    const token = await getAccessToken();

    const headers = new Headers(init.headers);
    if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);

    let res: Response;
    try {
      res = await fetch(`${API_URL}${path}`, { ...init, headers });
    } catch {
      throw new ApiError(0, 'NETWORK_ERROR', 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
    }

    // Jika token kadaluarsa, bersihkan cache token
    if (res.status === 401) {
      cachedToken = null;
    }

    const json = await res.json().catch(() => null);
    if (!res.ok) {
      throw new ApiError(res.status, json?.error?.code ?? 'ERROR', json?.error?.message ?? 'Terjadi kesalahan');
    }

    if (method === 'GET') {
      GET_CACHE.set(path, { data: json.data, expiresAt: Date.now() + GET_TTL_MS });
    }

    return json.data as T;
  };

  if (method === 'GET') {
    const promise = runRequest().finally(() => INFLIGHT_GET.delete(path));
    INFLIGHT_GET.set(path, promise);
    return promise;
  }

  return runRequest();
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Terjadi kesalahan');