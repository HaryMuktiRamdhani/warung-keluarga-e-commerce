import { Router } from 'express';
import { z } from 'zod';
import { supabaseAdmin } from '../lib/supabase';
import { unwrap } from '../lib/errors';

export const publicRouter = Router();

publicRouter.get('/health', (_req, res) => {
  res.json({ data: { status: 'ok', service: 'warung-keluarga-api', time: new Date().toISOString() } });
});

const listQuery = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
});

/** Daftar produk aktif (publik). */
publicRouter.get('/products', async (req, res) => {
  const { search, category } = listQuery.parse(req.query);

  let query = supabaseAdmin
    .from('products')
    .select('id, name, description, price, stock, category, unit, image_url, badge, is_new, created_at')
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  if (category) query = query.eq('category', category);
  if (search) {
    const safe = search.replace(/[%,()]/g, ' ');
    query = query.ilike('name', `%${safe}%`);
  }

  res.json({ data: unwrap(await query) });
});
