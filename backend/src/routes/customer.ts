import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { supabaseAdmin } from '../lib/supabase';
import { unwrap } from '../lib/errors';
import { requireAuth } from '../middleware/auth';
import { checkoutSchema, uuidParam } from '../lib/validation';

export const customerRouter = Router();

// Hanya path milik customer yang diwajibkan login (path lain tetap 404).
customerRouter.use(['/me', '/checkout', '/orders'], requireAuth);

const checkoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Terlalu banyak percobaan checkout, coba lagi nanti' } },
});

const ORDER_SELECT = '*, order_items(id, product_id, product_name, quantity, price_at_purchase)';

/** Profil user yang sedang login. */
customerRouter.get('/me', (req, res) => {
  res.json({ data: req.auth });
});

/**
 * Checkout atomik: seluruh proses ada di RPC `process_checkout` (satu transaksi database).
 */
customerRouter.post('/checkout', checkoutLimiter, async (req, res) => {
  const body = checkoutSchema.parse(req.body);
  const userId = req.auth!.id;

  const orderId = unwrap(
    await supabaseAdmin.rpc('process_checkout', {
      p_user_id: userId,
      p_shipping_address: body.shipping_address,
      p_payment_method: body.payment_method,
      p_notes: body.notes,
      p_promo_code: body.promo_code,
    }),
  ) as string;

  // Simpan alamat sebagai default bila profil belum punya alamat (best-effort).
  await supabaseAdmin
    .from('profiles')
    .update({ address: body.shipping_address })
    .eq('id', userId)
    .is('address', null);

  const order = unwrap(await supabaseAdmin.from('orders').select(ORDER_SELECT).eq('id', orderId).single());
  res.status(201).json({ data: order });
});

customerRouter.get('/orders', async (req, res) => {
  const orders = unwrap(
    await supabaseAdmin
      .from('orders')
      .select(ORDER_SELECT)
      .eq('user_id', req.auth!.id)
      .order('created_at', { ascending: false })
      .limit(100),
  );
  res.json({ data: orders });
});

customerRouter.get('/orders/:id', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  const order = unwrap(
    await supabaseAdmin.from('orders').select(ORDER_SELECT).eq('id', id).eq('user_id', req.auth!.id).single(),
  );
  res.json({ data: order });
});

/** Customer hanya boleh membatalkan pesanan miliknya yang masih "pending"; stok dikembalikan otomatis. */
customerRouter.post('/orders/:id/cancel', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  const order = unwrap(
    await supabaseAdmin.rpc('set_order_status', {
      p_order_id: id,
      p_new_status: 'cancelled',
      p_actor_id: req.auth!.id,
      p_is_admin: false,
    }),
  );
  res.json({ data: order });
});
