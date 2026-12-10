import type { PostgrestError } from '@supabase/supabase-js';

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const RPC_STATUS: Record<string, number> = {
  UNAUTHORIZED: 401,
  CART_EMPTY: 400,
  INVALID_ADDRESS: 400,
  INVALID_PAYMENT: 400,
  INVALID_STATUS: 400,
  INSUFFICIENT_STOCK: 409,
  PRODUCT_INACTIVE: 409,
  ORDER_CLOSED: 409,
  ORDER_NOT_FOUND: 404,
  FORBIDDEN: 403,
};

/** Ubah error PostgREST (termasuk RAISE EXCEPTION 'KODE|Pesan') menjadi HttpError. */
export function fromSupabaseError(error: PostgrestError): HttpError {
  const match = /^([A-Z_]+)\|(.+)$/s.exec(error.message ?? '');
  if (match && RPC_STATUS[match[1]]) {
    return new HttpError(RPC_STATUS[match[1]], match[1], match[2]);
  }
  if (error.code === 'PGRST116') {
    return new HttpError(404, 'NOT_FOUND', 'Data tidak ditemukan');
  }
  if (error.code === '23503') {
    return new HttpError(409, 'CONFLICT', 'Data masih terhubung dengan data lain');
  }
  console.error('[supabase]', error);
  return new HttpError(500, 'DATABASE_ERROR', 'Terjadi kesalahan pada database');
}

/** Lempar HttpError jika ada error, kembalikan data jika tidak. */
export function unwrap<T>(result: { data: T | null; error: PostgrestError | null }): T {
  if (result.error) throw fromSupabaseError(result.error);
  return result.data as T;
}
