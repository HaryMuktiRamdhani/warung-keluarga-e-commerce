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

/* ------------------------------- Suppliers ------------------------------- */

const supplierSchema = z.object({
  name: z.string().min(2, 'Nama supplier minimal 2 karakter').max(120),
  contact_person: z.string().max(100).nullable().optional(),
  phone: z.string().max(30).nullable().optional(),
  category: z.string().min(1).max(60),
  address: z.string().max(300).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
  is_active: z.boolean().optional(),
});

const supplierUpdateSchema = supplierSchema.partial();

adminRouter.get('/suppliers', async (_req, res) => {
  const suppliers = unwrap(
    await supabaseAdmin.from('suppliers').select('*').order('created_at', { ascending: false }),
  );
  const purchases = unwrap(await supabaseAdmin.from('stock_in').select('supplier_id, total_amount'));

  const statsMap = new Map<string, { count: number; total: number }>();
  for (const p of (purchases as { supplier_id: string | null; total_amount: number }[]) ?? []) {
    if (!p.supplier_id) continue;
    const prev = statsMap.get(p.supplier_id) ?? { count: 0, total: 0 };
    statsMap.set(p.supplier_id, { count: prev.count + 1, total: prev.total + Number(p.total_amount || 0) });
  }

  const enriched = ((suppliers as Record<string, unknown>[]) ?? []).map((s) => {
    const st = statsMap.get(String(s.id)) ?? { count: 0, total: 0 };
    return { ...s, purchase_count: st.count, total_purchased: st.total };
  });

  res.json({ data: enriched });
});

adminRouter.post('/suppliers', async (req, res) => {
  const body = supplierSchema.parse(req.body);
  const supplier = unwrap(await supabaseAdmin.from('suppliers').insert(body).select().single());
  res.status(201).json({ data: supplier });
});

adminRouter.put('/suppliers/:id', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  const body = supplierUpdateSchema.parse(req.body);
  const supplier = unwrap(
    await supabaseAdmin
      .from('suppliers')
      .update({ ...body, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single(),
  );
  res.json({ data: supplier });
});

adminRouter.delete('/suppliers/:id', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  const used = unwrap(await supabaseAdmin.from('stock_in').select('id').eq('supplier_id', id).limit(1));
  if (Array.isArray(used) && used.length > 0) {
    throw new HttpError(
      400,
      'SUPPLIER_IN_USE',
      'Supplier sudah memiliki riwayat transaksi Barang Masuk. Silakan nonaktifkan saja agar riwayat nota tetap utuh.',
    );
  }
  unwrap(await supabaseAdmin.from('suppliers').delete().eq('id', id));
  res.json({ data: { id } });
});

/* ------------------------------- Barang Masuk ------------------------------- */

const stockInPayloadSchema = z.object({
  invoice_number: z.string().min(1, 'Nomor nota wajib diisi').max(60),
  supplier_id: z.string().uuid().nullable().optional(),
  purchase_date: z.string().min(8),
  notes: z.string().max(500).nullable().optional(),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        quantity: z.number().int().min(1, 'Jumlah minimal 1'),
        buy_price: z.number().min(0, 'Harga beli tidak boleh negatif'),
      }),
    )
    .min(1, 'Pilih minimal 1 produk'),
});

adminRouter.get('/stock-in', async (_req, res) => {
  const rows = unwrap(
    await supabaseAdmin
      .from('stock_in')
      .select('*, suppliers(name, phone), stock_in_items(*)')
      .order('purchase_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(300),
  );
  res.json({ data: rows });
});

adminRouter.post('/stock-in', async (req, res) => {
  const body = stockInPayloadSchema.parse(req.body);
  const id = unwrap(
    await supabaseAdmin.rpc('save_stock_in', {
      p_id: null,
      p_invoice_number: body.invoice_number.trim(),
      p_supplier_id: body.supplier_id ?? null,
      p_purchase_date: body.purchase_date,
      p_notes: body.notes?.trim() || null,
      p_actor_id: req.auth!.id,
      p_items: body.items,
    }),
  );
  res.status(201).json({ data: { id } });
});

adminRouter.put('/stock-in/:id', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  const body = stockInPayloadSchema.parse(req.body);
  unwrap(
    await supabaseAdmin.rpc('save_stock_in', {
      p_id: id,
      p_invoice_number: body.invoice_number.trim(),
      p_supplier_id: body.supplier_id ?? null,
      p_purchase_date: body.purchase_date,
      p_notes: body.notes?.trim() || null,
      p_actor_id: req.auth!.id,
      p_items: body.items,
    }),
  );
  res.json({ data: { id } });
});

adminRouter.delete('/stock-in/:id', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  unwrap(await supabaseAdmin.rpc('delete_stock_in', { p_id: id }));
  res.json({ data: { id } });
});

/* ------------------------------- Barang Keluar ------------------------------- */

const stockOutSchema = z.object({
  product_id: z.string().uuid('Produk wajib dipilih'),
  quantity: z.number().int().min(1, 'Jumlah minimal 1'),
  reason: z.string().min(2, 'Alasan wajib dipilih').max(80),
  out_date: z.string().min(8),
  notes: z.string().max(500).nullable().optional(),
});

adminRouter.get('/stock-out', async (_req, res) => {
  const rows = unwrap(
    await supabaseAdmin
      .from('stock_out')
      .select('*')
      .order('out_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(300),
  );
  res.json({ data: rows });
});

adminRouter.post('/stock-out', async (req, res) => {
  const body = stockOutSchema.parse(req.body);
  const id = unwrap(
    await supabaseAdmin.rpc('save_stock_out', {
      p_id: null,
      p_product_id: body.product_id,
      p_quantity: body.quantity,
      p_reason: body.reason,
      p_out_date: body.out_date,
      p_notes: body.notes?.trim() || null,
      p_actor_id: req.auth!.id,
    }),
  );
  res.status(201).json({ data: { id } });
});

adminRouter.put('/stock-out/:id', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  const body = stockOutSchema.parse(req.body);
  unwrap(
    await supabaseAdmin.rpc('save_stock_out', {
      p_id: id,
      p_product_id: body.product_id,
      p_quantity: body.quantity,
      p_reason: body.reason,
      p_out_date: body.out_date,
      p_notes: body.notes?.trim() || null,
      p_actor_id: req.auth!.id,
    }),
  );
  res.json({ data: { id } });
});

adminRouter.delete('/stock-out/:id', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  unwrap(await supabaseAdmin.rpc('delete_stock_out', { p_id: id }));
  res.json({ data: { id } });
});

/* ------------------------------- Stok Opname ------------------------------- */

const stockOpnameSchema = z.object({
  opname_code: z.string().min(1).max(60),
  opname_date: z.string().min(8),
  notes: z.string().max(500).nullable().optional(),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        physical_stock: z.number().int().min(0, 'Stok fisik minimal 0'),
        reason: z.string().max(250).nullable().optional(),
      }),
    )
    .min(1, 'Daftar produk opname kosong'),
});

adminRouter.get('/stock-opname', async (_req, res) => {
  const rows = unwrap(
    await supabaseAdmin
      .from('stock_opname')
      .select('*, stock_opname_items(*)')
      .order('opname_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(100),
  );
  res.json({ data: rows });
});

adminRouter.post('/stock-opname', async (req, res) => {
  const body = stockOpnameSchema.parse(req.body);
  const id = unwrap(
    await supabaseAdmin.rpc('save_stock_opname', {
      p_opname_code: body.opname_code.trim(),
      p_opname_date: body.opname_date,
      p_notes: body.notes?.trim() || null,
      p_actor_id: req.auth!.id,
      p_items: body.items,
    }),
  );
  res.status(201).json({ data: { id } });
});

adminRouter.delete('/stock-opname/:id', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  unwrap(await supabaseAdmin.from('stock_opname').delete().eq('id', id));
  res.json({ data: { id } });
});