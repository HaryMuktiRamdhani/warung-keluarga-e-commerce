import { Router } from 'express';
import { z } from 'zod';
import { supabaseAdmin } from '../lib/supabase';
import { HttpError, unwrap } from '../lib/errors';
import { requireAdmin, requireAuth } from '../middleware/auth';
import {
  orderStatusSchema,
  productSchema,
  productUpdateSchema,
  storeSettingsUpdateSchema,
  uuidParam,
  ORDER_STATUSES,
} from '../lib/validation';

const promoSchema = z.object({}).passthrough();
const promoUpdateSchema = z.object({}).partial().passthrough();

export const adminRouter = Router();

// Semua endpoint admin: wajib login + role admin.
adminRouter.use(requireAuth, requireAdmin);

/* ------------------------------- Statistik ------------------------------- */

adminRouter.get('/stats', async (_req, res) => {
  res.json({ data: unwrap(await supabaseAdmin.rpc('admin_dashboard_stats')) });
});

/* ------------------------------- Pengaturan Warung ------------------------------- */

adminRouter.get('/settings', async (_req, res) => {
  const settings = unwrap(await supabaseAdmin.from('store_settings').select('*').eq('id', 1).single());
  res.json({ data: settings });
});

adminRouter.put('/settings', async (req, res) => {
  const body = storeSettingsUpdateSchema.parse(req.body);
  const settings = unwrap(
    await supabaseAdmin
      .from('store_settings')
      .update({ ...body, updated_at: new Date().toISOString() })
      .eq('id', 1)
      .select()
      .single(),
  );
  res.json({ data: settings });
});

/* ------------------------------- Produk ------------------------------- */

adminRouter.get('/products', async (_req, res) => {
  const products = unwrap(await supabaseAdmin.from('products').select('*').order('created_at', { ascending: false }));
  res.json({ data: products });
});

adminRouter.post('/products', async (req, res) => {
  const body = productSchema.parse(req.body);
  const product = unwrap(await supabaseAdmin.from('products').insert(body).select().single());
  res.status(201).json({ data: product });
});

adminRouter.put('/products/:id', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  const body = productUpdateSchema.parse(req.body);
  const product = unwrap(await supabaseAdmin.from('products').update(body).eq('id', id).select().single());
  res.json({ data: product });
});

adminRouter.delete('/products/:id', async (req, res) => {
  const { id } = uuidParam.parse(req.params);

  const existing = unwrap(await supabaseAdmin.from('products').select('id, image_url').eq('id', id).single()) as {
    id: string;
    image_url: string | null;
  } | null;
  if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Produk tidak ditemukan');
  unwrap(await supabaseAdmin.from('products').delete().eq('id', id).select('id'));

  const match = existing.image_url ? /\/storage\/v1\/object\/public\/product-images\/(.+)$/.exec(existing.image_url) : null;
  if (match) {
    await supabaseAdmin.storage.from('product-images').remove([decodeURIComponent(match[1])]).catch(() => undefined);
  }

  res.json({ data: { id } });
});

/* ------------------------------- Pesanan ------------------------------- */

const ADMIN_ORDER_SELECT =
  '*, profiles(full_name, email, phone), order_items(id, product_id, product_name, quantity, price_at_purchase)';

const orderListQuery = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
});

adminRouter.get('/orders', async (req, res) => {
  const { status } = orderListQuery.parse(req.query);
  let query = supabaseAdmin
    .from('orders')
    .select(ADMIN_ORDER_SELECT)
    .order('created_at', { ascending: false })
    .limit(300);
  if (status) query = query.eq('status', status);
  res.json({ data: unwrap(await query) });
});

/** Ubah status. Status "cancelled" otomatis mengembalikan stok (atomik di database). */
adminRouter.patch('/orders/:id/status', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  const { status } = orderStatusSchema.parse(req.body);

  unwrap(
    await supabaseAdmin.rpc('set_order_status', {
      p_order_id: id,
      p_new_status: status,
      p_actor_id: req.auth!.id,
      p_is_admin: true,
    }),
  );

  // Jika pesanan selesai atau diproses, otomatis tandai payment_status sebagai 'paid'
  if (status === 'processing' || status === 'completed') {
    await supabaseAdmin.from('orders').update({ payment_status: 'paid' }).eq('id', id);
  }

  const order = unwrap(await supabaseAdmin.from('orders').select(ADMIN_ORDER_SELECT).eq('id', id).single());
  if (!order) throw new HttpError(404, 'NOT_FOUND', 'Pesanan tidak ditemukan');
  res.json({ data: order });
});

/* ------------------------------- Customer ------------------------------- */

adminRouter.get('/customers', async (_req, res) => {
  res.json({ data: unwrap(await supabaseAdmin.rpc('admin_customers')) });
});

/* ------------------------------- Promo & Kupon ------------------------------- */

adminRouter.get('/promos', async (_req, res) => {
  const promos = unwrap(await supabaseAdmin.from('promos').select('*').order('created_at', { ascending: false }));
  res.json({ data: promos });
});

adminRouter.post('/promos', async (req, res) => {
  const body = promoSchema.parse(req.body);
  const promo = unwrap(await supabaseAdmin.from('promos').insert(body).select().single());
  res.status(201).json({ data: promo });
});

adminRouter.put('/promos/:id', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  const body = promoUpdateSchema.parse(req.body);
  const promo = unwrap(await supabaseAdmin.from('promos').update(body).eq('id', id).select().single());
  res.json({ data: promo });
});

adminRouter.delete('/promos/:id', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  unwrap(await supabaseAdmin.from('promos').delete().eq('id', id));
  res.json({ data: { id } });
});

/* ------------------------------- Galeri Warung ------------------------------- */

const gallerySchema = z.object({
  title: z.string().min(1, 'Judul foto wajib diisi').max(120),
  category: z.string().min(1).max(60),
  description: z.string().max(300).nullable().optional(),
  image_url: z.string().url('URL gambar tidak valid'),
  is_featured: z.boolean().optional(),
  is_active: z.boolean().optional(),
  sort_order: z.number().int().optional(),
});

const galleryUpdateSchema = gallerySchema.partial();

adminRouter.get('/gallery', async (_req, res) => {
  const items = unwrap(
    await supabaseAdmin
      .from('gallery_items')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false }),
  );
  res.json({ data: items });
});

adminRouter.post('/gallery', async (req, res) => {
  const body = gallerySchema.parse(req.body);
  const item = unwrap(await supabaseAdmin.from('gallery_items').insert(body).select().single());
  res.status(201).json({ data: item });
});

adminRouter.put('/gallery/:id', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  const body = galleryUpdateSchema.parse(req.body);
  const item = unwrap(await supabaseAdmin.from('gallery_items').update(body).eq('id', id).select().single());
  res.json({ data: item });
});

adminRouter.delete('/gallery/:id', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  const existing = unwrap(await supabaseAdmin.from('gallery_items').select('id, image_url').eq('id', id).single()) as {
    id: string;
    image_url: string | null;
  } | null;
  if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Foto galeri tidak ditemukan');

  unwrap(await supabaseAdmin.from('gallery_items').delete().eq('id', id));

  const match = existing.image_url ? /\/storage\/v1\/object\/public\/product-images\/(.+)$/.exec(existing.image_url) : null;
  if (match) {
    await supabaseAdmin.storage.from('product-images').remove([decodeURIComponent(match[1])]).catch(() => undefined);
  }

  res.json({ data: { id } });
});