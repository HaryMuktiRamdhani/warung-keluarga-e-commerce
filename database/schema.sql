-- =====================================================================
--  WARUNG KELUARGA — schema.sql
--  Jalankan SELURUH file ini di Supabase Dashboard > SQL Editor > New query.
--  Aman dijalankan ulang (idempotent).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TABEL
-- ---------------------------------------------------------------------

create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  email       text,
  phone       text,
  address     text,
  role        text not null default 'customer' check (role in ('customer', 'admin')),
  created_at  timestamptz not null default now()
);

create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(trim(name)) > 0),
  description text,
  price       numeric(14,0) not null check (price >= 0),
  stock       integer not null default 0 check (stock >= 0),
  category    text not null default 'Lainnya',
  unit        text not null default 'pcs',          -- satuan: bungkus, kg, galon, dst.
  image_url   text,
  badge       text check (badge in ('best-seller', 'promo', 'baru')),  -- label di kartu produk
  is_new      boolean not null default false,                         -- dipakai untuk urutan "Produk Baru"
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- Jika tabel products sudah pernah dibuat dari versi sebelumnya:
alter table public.products add column if not exists badge text;
alter table public.products add column if not exists is_new boolean not null default false;

create table if not exists public.cart_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  product_id  uuid not null references public.products(id) on delete cascade,
  quantity    integer not null check (quantity > 0),
  created_at  timestamptz not null default now(),
  unique (user_id, product_id)
);

create table if not exists public.orders (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles(id) on delete cascade,
  total_amount     numeric(14,0) not null check (total_amount >= 0),
  status           text not null default 'pending'
                   check (status in ('pending', 'processing', 'shipped', 'completed', 'cancelled')),
  shipping_address text not null,
  payment_method   text not null check (payment_method in ('bank_transfer', 'qris', 'cod')),
  notes            text,
  created_at       timestamptz not null default now()
);

create table if not exists public.order_items (
  id                uuid primary key default gen_random_uuid(),
  order_id          uuid not null references public.orders(id) on delete cascade,
  product_id        uuid references public.products(id) on delete set null,
  product_name      text not null,                  -- snapshot nama produk saat dibeli
  quantity          integer not null check (quantity > 0),
  price_at_purchase numeric(14,0) not null check (price_at_purchase >= 0)
);

create index if not exists idx_products_active_category on public.products (is_active, category);
create index if not exists idx_cart_items_user          on public.cart_items (user_id);
create index if not exists idx_orders_user_created      on public.orders (user_id, created_at desc);
create index if not exists idx_orders_status_created    on public.orders (status, created_at desc);
create index if not exists idx_order_items_order        on public.order_items (order_id);

-- ---------------------------------------------------------------------
-- 2. FUNGSI BANTU & TRIGGER
-- ---------------------------------------------------------------------

-- Cek apakah user yang sedang login adalah admin (security definer agar
-- tidak terjadi rekursi RLS pada tabel profiles).
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

-- Otomatis buat profil saat user mendaftar (email/password maupun Google).
-- Role SELALU 'customer' — metadata dari client diabaikan.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
      nullif(trim(new.raw_user_meta_data->>'name'), ''),
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    nullif(trim(new.raw_user_meta_data->>'phone'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill: buat profil untuk user lama yang belum punya profil.
insert into public.profiles (id, email, full_name)
select u.id, u.email, coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'), ''), split_part(coalesce(u.email, ''), '@', 1))
from auth.users u
on conflict (id) do nothing;

-- Cegah user biasa menaikkan role-nya sendiri (lapis pertahanan tambahan).
-- Mengubah role hanya bisa lewat SQL Editor / service_role.
create or replace function public.prevent_role_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role and auth.role() in ('anon', 'authenticated') then
    raise exception 'Perubahan role tidak diizinkan';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_role_change on public.profiles;
create trigger trg_prevent_role_change
  before update on public.profiles
  for each row execute function public.prevent_role_change();

-- Validasi keranjang: produk harus aktif & jumlah tidak boleh melebihi stok.
create or replace function public.validate_cart_item()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stock  integer;
  v_active boolean;
begin
  select stock, is_active into v_stock, v_active from public.products where id = new.product_id;
  if not found or v_active is not true then
    raise exception 'Produk tidak tersedia';
  end if;
  if new.quantity > v_stock then
    raise exception 'Jumlah melebihi stok (tersisa %)', v_stock;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_cart_item on public.cart_items;
create trigger trg_validate_cart_item
  before insert or update of quantity, product_id on public.cart_items
  for each row execute function public.validate_cart_item();

-- ---------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------

alter table public.profiles    enable row level security;
alter table public.products    enable row level security;
alter table public.cart_items  enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;

-- anon (belum login) hanya boleh membaca produk.
revoke all on public.profiles, public.cart_items, public.orders, public.order_items from anon;

-- Customer tidak boleh membuat/menghapus profil & tidak boleh mengubah kolom selain ini.
revoke insert, delete on public.profiles from authenticated;
revoke update on public.profiles from authenticated;
grant  update (full_name, phone, address) on public.profiles to authenticated;

-- ----- profiles -----
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ----- products -----
drop policy if exists "products_select_active_or_admin" on public.products;
create policy "products_select_active_or_admin" on public.products
  for select to anon, authenticated
  using (is_active = true or public.is_admin());

drop policy if exists "products_admin_insert" on public.products;
create policy "products_admin_insert" on public.products
  for insert to authenticated with check (public.is_admin());

drop policy if exists "products_admin_update" on public.products;
create policy "products_admin_update" on public.products
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "products_admin_delete" on public.products;
create policy "products_admin_delete" on public.products
  for delete to authenticated using (public.is_admin());

-- ----- cart_items -----
drop policy if exists "cart_select_own" on public.cart_items;
create policy "cart_select_own" on public.cart_items
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists "cart_insert_own" on public.cart_items;
create policy "cart_insert_own" on public.cart_items
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "cart_update_own" on public.cart_items;
create policy "cart_update_own" on public.cart_items
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "cart_delete_own" on public.cart_items;
create policy "cart_delete_own" on public.cart_items
  for delete to authenticated using (user_id = auth.uid() or public.is_admin());

-- ----- orders -----
-- Customer hanya bisa MEMBACA pesanannya. Pembuatan pesanan lewat RPC process_checkout
-- dan pembatalan lewat set_order_status (keduanya hanya bisa dipanggil backend).
drop policy if exists "orders_select_own_or_admin" on public.orders;
create policy "orders_select_own_or_admin" on public.orders
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists "orders_admin_insert" on public.orders;
create policy "orders_admin_insert" on public.orders
  for insert to authenticated with check (public.is_admin());

drop policy if exists "orders_admin_update" on public.orders;
create policy "orders_admin_update" on public.orders
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "orders_admin_delete" on public.orders;
create policy "orders_admin_delete" on public.orders
  for delete to authenticated using (public.is_admin());

-- ----- order_items -----
drop policy if exists "order_items_select_own_or_admin" on public.order_items;
create policy "order_items_select_own_or_admin" on public.order_items
  for select to authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.orders o where o.id = order_items.order_id and o.user_id = auth.uid())
  );

drop policy if exists "order_items_admin_insert" on public.order_items;
create policy "order_items_admin_insert" on public.order_items
  for insert to authenticated with check (public.is_admin());

drop policy if exists "order_items_admin_update" on public.order_items;
create policy "order_items_admin_update" on public.order_items
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "order_items_admin_delete" on public.order_items;
create policy "order_items_admin_delete" on public.order_items
  for delete to authenticated using (public.is_admin());

-- Fungsi is_admin dipakai di policy untuk anon & authenticated.
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;

-- Fungsi trigger tidak perlu bisa dipanggil langsung.
revoke all on function public.handle_new_user()    from public, anon, authenticated;
revoke all on function public.prevent_role_change() from public, anon, authenticated;
revoke all on function public.validate_cart_item()  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. RPC: process_checkout  (atomik, hanya bisa dipanggil service_role/backend)
--    Validasi stok -> buat order -> pindahkan cart ke order_items
--    -> kurangi stok -> kosongkan keranjang, semua dalam SATU transaksi.
--    Baris produk dikunci (FOR UPDATE) sehingga dua checkout bersamaan
--    tidak bisa membeli stok yang sama.
--    Pesan error berformat 'KODE|Pesan' agar mudah dipetakan oleh backend.
-- ---------------------------------------------------------------------
create or replace function public.process_checkout(
  p_user_id          uuid,
  p_shipping_address text,
  p_payment_method   text,
  p_notes            text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_total    numeric(14,0) := 0;
  v_count    integer := 0;
  r          record;
begin
  if p_user_id is null or not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'UNAUTHORIZED|User tidak valid';
  end if;

  if p_shipping_address is null or char_length(trim(p_shipping_address)) < 5 then
    raise exception 'INVALID_ADDRESS|Alamat pengiriman wajib diisi';
  end if;

  if p_payment_method is null or p_payment_method not in ('bank_transfer', 'qris', 'cod') then
    raise exception 'INVALID_PAYMENT|Metode pembayaran tidak valid';
  end if;

  -- Kunci baris produk (urut berdasarkan id agar tidak deadlock) lalu validasi.
  for r in
    select ci.quantity, p.id, p.name, p.price, p.stock, p.is_active
    from public.cart_items ci
    join public.products p on p.id = ci.product_id
    where ci.user_id = p_user_id
    order by p.id
    for update of p
  loop
    if r.is_active is not true then
      raise exception 'PRODUCT_INACTIVE|Produk "%" sudah tidak dijual', r.name;
    end if;
    if r.stock < r.quantity then
      raise exception 'INSUFFICIENT_STOCK|Stok "%" tidak cukup (tersisa %, diminta %)', r.name, r.stock, r.quantity;
    end if;
    v_total := v_total + (r.price * r.quantity);
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'CART_EMPTY|Keranjang belanja kosong';
  end if;

  insert into public.orders (user_id, total_amount, status, shipping_address, payment_method, notes)
  values (p_user_id, v_total, 'pending', trim(p_shipping_address), p_payment_method, nullif(trim(coalesce(p_notes, '')), ''))
  returning id into v_order_id;

  insert into public.order_items (order_id, product_id, product_name, quantity, price_at_purchase)
  select v_order_id, p.id, p.name, ci.quantity, p.price
  from public.cart_items ci
  join public.products p on p.id = ci.product_id
  where ci.user_id = p_user_id;

  update public.products p
     set stock = p.stock - ci.quantity
    from public.cart_items ci
   where ci.product_id = p.id
     and ci.user_id = p_user_id;

  delete from public.cart_items where user_id = p_user_id;

  return v_order_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. RPC: set_order_status  (ubah status / batalkan + kembalikan stok, atomik)
--    - Admin: boleh mengubah ke status apa pun, kecuali pesanan yang sudah
--      dibatalkan, dan pesanan selesai tidak bisa dibatalkan.
--    - Customer: hanya boleh membatalkan pesanan miliknya yang masih 'pending'.
-- ---------------------------------------------------------------------
create or replace function public.set_order_status(
  p_order_id   uuid,
  p_new_status text,
  p_actor_id   uuid,
  p_is_admin   boolean
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
begin
  if p_new_status is null or p_new_status not in ('pending', 'processing', 'shipped', 'completed', 'cancelled') then
    raise exception 'INVALID_STATUS|Status tidak valid';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'ORDER_NOT_FOUND|Pesanan tidak ditemukan';
  end if;

  if not coalesce(p_is_admin, false) then
    if v_order.user_id is distinct from p_actor_id then
      raise exception 'ORDER_NOT_FOUND|Pesanan tidak ditemukan';
    end if;
    if p_new_status <> 'cancelled' or v_order.status <> 'pending' then
      raise exception 'FORBIDDEN|Pesanan hanya dapat dibatalkan selama masih Menunggu Konfirmasi';
    end if;
  end if;

  if v_order.status = p_new_status then
    return v_order;
  end if;

  if v_order.status = 'cancelled' then
    raise exception 'ORDER_CLOSED|Pesanan yang sudah dibatalkan tidak dapat diubah';
  end if;

  if v_order.status = 'completed' and p_new_status = 'cancelled' then
    raise exception 'ORDER_CLOSED|Pesanan yang sudah selesai tidak dapat dibatalkan';
  end if;

  if p_new_status = 'cancelled' then
    update public.products p
       set stock = p.stock + oi.quantity
      from public.order_items oi
     where oi.order_id = p_order_id
       and oi.product_id = p.id;
  end if;

  update public.orders set status = p_new_status where id = p_order_id returning * into v_order;
  return v_order;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. RPC untuk dashboard admin
--    "Pendapatan" & "transaksi" = pesanan berstatus Diproses / Dikirim / Selesai.
-- ---------------------------------------------------------------------
create or replace function public.admin_dashboard_stats()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'total_revenue',   coalesce((select sum(total_amount) from public.orders where status in ('processing', 'shipped', 'completed')), 0),
    'orders_today',    (select count(*) from public.orders
                         where created_at >= (date_trunc('day', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta')),
    'pending_orders',  (select count(*) from public.orders where status = 'pending'),
    'total_products',  (select count(*) from public.products),
    'active_products', (select count(*) from public.products where is_active),
    'total_customers', (select count(*) from public.profiles where role = 'customer'),
    'low_stock', coalesce((
        select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'stock', stock, 'unit', unit) order by stock, name)
        from public.products where is_active and stock < 5
    ), '[]'::jsonb),
    'recent_orders', coalesce((
        select jsonb_agg(x order by x.created_at desc) from (
          select o.id, o.total_amount, o.status, o.created_at, p.full_name as customer_name
          from public.orders o join public.profiles p on p.id = o.user_id
          order by o.created_at desc limit 5
        ) x
    ), '[]'::jsonb)
  );
$$;

create or replace function public.admin_customers()
returns table (
  id          uuid,
  full_name   text,
  email       text,
  phone       text,
  address     text,
  created_at  timestamptz,
  order_count bigint,
  total_spent numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.full_name, p.email, p.phone, p.address, p.created_at,
         count(o.id) filter (where o.status in ('processing', 'shipped', 'completed')),
         coalesce(sum(o.total_amount) filter (where o.status in ('processing', 'shipped', 'completed')), 0)
  from public.profiles p
  left join public.orders o on o.user_id = p.id
  where p.role = 'customer'
  group by p.id
  order by 8 desc, p.created_at desc;
$$;

-- RPC sensitif: HANYA service_role (backend). Browser tidak bisa memanggilnya.
revoke all on function public.process_checkout(uuid, text, text, text)    from public, anon, authenticated;
revoke all on function public.set_order_status(uuid, text, uuid, boolean) from public, anon, authenticated;
revoke all on function public.admin_dashboard_stats()                     from public, anon, authenticated;
revoke all on function public.admin_customers()                           from public, anon, authenticated;

grant execute on function public.process_checkout(uuid, text, text, text)    to service_role;
grant execute on function public.set_order_status(uuid, text, uuid, boolean) to service_role;
grant execute on function public.admin_dashboard_stats()                     to service_role;
grant execute on function public.admin_customers()                           to service_role;

-- ---------------------------------------------------------------------
-- 7. STORAGE: bucket product-images (publik dibaca, hanya admin yang upload)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 3145728,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "product_images_public_read" on storage.objects;
create policy "product_images_public_read" on storage.objects
  for select using (bucket_id = 'product-images');

drop policy if exists "product_images_admin_insert" on storage.objects;
create policy "product_images_admin_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "product_images_admin_update" on storage.objects;
create policy "product_images_admin_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "product_images_admin_delete" on storage.objects;
create policy "product_images_admin_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'product-images' and public.is_admin());

-- ---------------------------------------------------------------------
-- 8. REALTIME: status pesanan ter-update otomatis di browser
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end;
$$;

-- =====================================================================
-- SELESAI.
-- Menjadikan akun sebagai admin (setelah akun tersebut terdaftar):
--   update public.profiles set role = 'admin' where email = 'emailanda@contoh.com';
-- =====================================================================
