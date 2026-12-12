# Warung Mamah Zihan — E-Commerce Kebutuhan Harian

Website e-commerce **Warung Mamah Zihan** untuk belanja kebutuhan harian, sembako, makanan dan minuman, lauk pauk, serta BBM eceran. Aplikasi menyediakan katalog dan transaksi online untuk pelanggan, serta panel pengelolaan toko bagi admin.

> **Catatan kondisi database:** kode aplikasi saat ini memakai beberapa tabel, kolom, bucket Storage, dan argumen RPC yang belum tersedia di `database/schema.sql`. Karena itu, schema tersebut belum cukup untuk menyiapkan database baru agar semua fitur berjalan. Rincian ketidakselarasan dan objek yang dibutuhkan tercantum di bagian [Database Supabase](#database-supabase). README ini mendokumentasikan kondisi aktual tanpa mengubah file lain.

## Teknologi

| Area | Teknologi aktual |
|---|---|
| Frontend | Next.js `^16.5.1` (App Router), React/React DOM `^19.3.1`, TypeScript `^5.9.0` |
| UI dan tampilan | Tailwind CSS `^4.3.5` dengan `@tailwindcss/postcss`, Framer Motion `^12.43.0`, Lucide React, React Icons |
| Peta | Leaflet `^1.9.4` |
| Autentikasi dan akses database frontend | Supabase Auth dan PostgreSQL melalui `@supabase/ssr` `^0.12.7` serta `@supabase/supabase-js` `^2.120.0` |
| Backend API | Node.js (minimal 20), Express `^5.3.0`, TypeScript, Zod `^4.6.7` |
| Keamanan API | Helmet, CORS, `express-rate-limit`; JWT Supabase diverifikasi oleh middleware backend |
| Penyimpanan berkas | Supabase Storage (gambar produk, foto profil, bukti bayar, dan barcode QRIS) |
| Database | PostgreSQL di Supabase, termasuk RLS, trigger, dan fungsi RPC |
| Hosting/deployment | Vercel: frontend Next.js dan backend Express serverless adalah dua deployment terpisah |

Font Inter, Poppins, dan JetBrains Mono disediakan melalui `@fontsource`.

## Fitur

### Pelanggan

- **Akun dan sesi:** daftar dan masuk menggunakan email/password atau Google OAuth; dukungan callback autentikasi dan verifikasi email.
- **Beranda dan konten warung:** hero, keunggulan, produk pilihan/terlaris, statistik, promo, testimoni, galeri, informasi tentang warung, BBM eceran, lokasi, kontak, FAQ, serta tautan WhatsApp. Sebagian konten informasional diatur melalui JSON di `frontend/src/content/`.
- **Katalog produk:** daftar produk aktif dari Supabase, pencarian nama/deskripsi, pengurutan (terlaris, terbaru, harga), kartu dan detail produk. Filter kategori dibentuk dinamis dari kategori produk yang tersedia—tidak dibatasi pada daftar kategori statis.
- **Favorit:** menambah atau menghapus produk favorit dan melihat favorit pada pengalaman katalog.
- **Keranjang:** menambah produk, mengubah jumlah sesuai stok, menghapus item, dan melihat subtotal.
- **Promo/kupon:** melihat promo aktif, memasukkan atau memilih kode kupon, serta melihat potongan harga setelah validasi.
- **Checkout:** memilih **Diantar Kurir** atau **Ambil di Warung**; memilih slot pengantaran; menyimpan alamat, catatan, dan pin lokasi; menggunakan GPS atau memilih lokasi pada peta.
- **Estimasi ongkir:** server menghitung estimasi jarak jalan dari koordinat warung dan pelanggan (jarak Haversine dikalikan faktor koreksi 1,25), memeriksa batas pengantaran, tarif per kilometer, dan ketentuan gratis ongkir berdasarkan jarak serta subtotal. Tanpa pin peta, estimasi memakai jarak default 1 km. Pengambilan di warung tidak dikenai ongkir.
- **Metode pembayaran manual:** Transfer Bank melalui SeaBank/Bank Jago, QRIS melalui DANA/GoPay, atau COD. SeaBank/Jago dan QRIS menampilkan rekening/barcode yang dikonfigurasi admin; kode frontend meminta bukti bayar untuk metode non-COD, yang diunggah sebagai gambar maksimal 5 MB.
- **Pesanan:** melihat riwayat dan progres status secara real-time, mengunggah/mengganti bukti bayar ketika status masih menunggu, mengonfirmasi pesanan melalui WhatsApp, membatalkan pesanan yang masih menunggu, dan memasukkan ulang item pesanan lama ke keranjang (produk yang tidak tersedia dilewati).
- **Profil:** mengubah nama, nomor telepon, alamat utama dan foto avatar. Avatar menerima JPG/PNG/WebP hingga 10 MB sebelum kompresi; alamat profil digunakan sebagai isian awal checkout.
- **Preferensi dan aksesibilitas:** tema terang/gelap, halaman 404, sitemap dan robots untuk SEO, tombol WhatsApp, serta navigasi responsif.

Pembayaran **tidak menggunakan payment gateway**. Transfer, QRIS, dan COD dikelola secara manual oleh warung.

### Pengelola (Admin)

Panel admin berada di path rahasia yang dikonfigurasi melalui `NEXT_PUBLIC_ADMIN_SECRET_PATH`. Login dan role admin tetap diperiksa di server dan backend; path rahasia bukan pengganti otorisasi.

- **Dashboard:** pendapatan dari pesanan diproses/dikirim/selesai, jumlah pesanan hari ini, produk, pelanggan, peringatan stok rendah, dan pesanan terbaru.
- **Produk:** membuat, mengubah, mencari, memfilter kategori, mengaktifkan/nonaktifkan, menghapus produk, dan mengelola harga, stok, satuan, badge, serta gambar. Kategori admin juga memasukkan kategori khusus dari data produk.
- **Pesanan:** memfilter status, melihat data customer, alamat/titik peta, slot, metode dan bukti pembayaran, item serta ongkir; mengubah status dan membatalkan pesanan. Pembaruan pesanan menggunakan Supabase Realtime.
- **Pelanggan:** melihat daftar pelanggan, informasi kontak, jumlah pesanan, dan total belanja.
- **Promo dan kupon:** mengelola kode promo, jenis/durasi, diskon, minimum belanja, kuota, masa berlaku, serta status aktif.
- **Pengaturan warung dan pembayaran:** mengatur koordinat toko, tarif dan batas ongkir/gratis ongkir, ketentuan COD, jam pengantaran, rekening SeaBank/Bank Jago, dan gambar QRIS DANA/GoPay.

## Halaman dan struktur proyek

```text
.
├── database/
│   ├── schema.sql                 # Schema inti, trigger, RLS, RPC, Storage produk
│   └── seed.sql                   # Data contoh 12 produk (opsional)
├── backend/
│   ├── api/index.ts               # Entry Vercel Serverless
│   ├── src/
│   │   ├── app.ts, server.ts      # Express app dan server lokal
│   │   ├── config/env.ts          # Validasi environment backend
│   │   ├── lib/                   # Supabase admin, shipping, validasi, error
│   │   ├── middleware/            # Auth/admin, error handler
│   │   ├── routes/                # public.ts, customer.ts, admin.ts
│   │   └── types/                 # Deklarasi tipe Express
│   ├── package.json
│   └── vercel.json
└── frontend/
    ├── public/                    # Logo, favicon, foto warung
    ├── src/
    │   ├── app/
    │   │   ├── (site)/            # Beranda, produk, BBM, galeri, promo,
    │   │   │                      # lokasi, kontak, tentang, cart, orders, profile
    │   │   ├── [adminSlug]/       # Login dan panel admin; path dikonfigurasi env
    │   │   ├── auth/callback/     # Callback OAuth/verifikasi
    │   │   ├── login/             # Login dan pendaftaran pelanggan
    │   │   └── sitemap.ts, robots.ts, not-found.tsx
    │   ├── components/
    │   │   ├── admin/             # Dashboard dan manajemen admin
    │   │   ├── auth/              # Form autentikasi
    │   │   ├── home/              # Beranda, galeri, sorotan promo
    │   │   ├── layout/            # Navbar, footer, chrome
    │   │   ├── providers/         # Auth, cart, tema, notifikasi
    │   │   ├── shop/              # Katalog, cart, checkout, profil, pesanan
    │   │   └── ui/                # Komponen antarmuka bersama
    │   ├── content/               # Konten situs dalam JSON
    │   ├── hooks/                 # Hook UI
    │   └── lib/                   # API client, tipe, format, SEO, Supabase
    └── package.json
```

Rute pelanggan utama: `/`, `/produk`, `/bbm-eceran`, `/galeri`, `/promo`, `/lokasi`, `/kontak`, `/tentang`, `/cart`, `/orders`, `/profile`, dan `/login`. Rute panel admin berada di `/<NEXT_PUBLIC_ADMIN_SECRET_PATH>` beserta halaman dashboard, produk, pesanan, pelanggan, promo, dan pengaturan.

## Database Supabase

### Tabel inti yang benar-benar didefinisikan di `database/schema.sql`

| Tabel | Kolom/data utama |
|---|---|
| `profiles` | `id` (relasi ke `auth.users`), `full_name`, `email`, `phone`, `address`, `role` (`customer`/`admin`), `created_at` |
| `products` | `id`, `name`, `description`, `price`, `stock`, `category`, `unit`, `image_url`, `badge`, `is_new`, `is_active`, `created_at` |
| `cart_items` | `id`, `user_id`, `product_id`, `quantity`, `created_at`; unik per pasangan user/produk |
| `orders` | `id`, `user_id`, `total_amount`, `status`, `shipping_address`, `payment_method`, `notes`, `created_at` |
| `order_items` | `id`, `order_id`, `product_id`, snapshot `product_name`, `quantity`, `price_at_purchase` |

Schema juga mendefinisikan trigger pembuatan profil dan perlindungan perubahan role, validasi item keranjang, kebijakan RLS untuk tabel inti, serta RPC `process_checkout`, `set_order_status`, `admin_dashboard_stats`, dan `admin_customers`. Bucket `product-images` dibuat oleh schema dengan akses baca publik dan kebijakan upload admin. Tabel `orders` dimasukkan ke publikasi Supabase Realtime.

### Ketidakselarasan schema dengan kode aplikasi

Jangan menganggap menjalankan `database/schema.sql` saja sudah menyiapkan seluruh aplikasi. Implementasi saat ini juga memerlukan objek berikut, tetapi tidak didefinisikan di file tersebut:

- Tabel `store_settings` dengan konfigurasi lokasi toko, ongkir, COD, jam pengantaran, rekening, dan URL barcode QRIS.
- Tabel `promos` untuk fitur promo dan kupon.
- Tabel `favorites` untuk favorit pelanggan.
- Kolom tambahan `profiles.avatar_url` serta kolom order seperti `delivery_method`, `delivery_slot`, koordinat pelanggan, `distance_km`, `shipping_fee`, `payment_provider`, `payment_proof_url`, dan `payment_status`.
- Bucket Storage `avatars` dan `payment-proofs`, termasuk kebijakan akses yang sesuai.
- Backend memanggil `process_checkout` dengan argumen `p_promo_code`, sedangkan deklarasi RPC dalam `schema.sql` saat ini tidak menerima argumen tersebut.

Akibatnya, fitur yang bergantung pada objek-objek tersebut dapat gagal pada database baru yang hanya dibuat dari schema ini. Lengkapi dan selaraskan schema/migrasi serta kebijakan akses Supabase dengan pemanggilan aplikasi sebelum menguji alur penuh. Jangan membuka bucket atau memberi hak akses lebih luas dari kebutuhan; jangan menaruh `service_role` di frontend.

Tipe aplikasi utama berada di `frontend/src/lib/types.ts`, meliputi `Profile`, `Product`, `CartItem`, `Order`, `OrderStatus`, `PaymentMethod`, `DeliveryMethod`, `PaymentProvider`, `PromoCoupon`, dan `StoreSettings`.

## Environment variables

Buat file lokal dari template masing-masing. Isi nilai di komputer/deployment Anda; jangan masukkan kunci rahasia ke Git.

### Frontend — `frontend/.env.local`

| Variabel | Kegunaan |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Kunci anon/publishable Supabase; dipakai browser dan dilindungi kebijakan RLS |
| `NEXT_PUBLIC_API_URL` | URL backend API; default kode lokal `http://localhost:4000` |
| `NEXT_PUBLIC_ADMIN_SECRET_PATH` | Segmen path untuk halaman masuk admin; isi dengan nilai acak milik deployment |
| `NEXT_PUBLIC_SITE_URL` | URL publik website untuk canonical, sitemap, dan metadata; default `http://localhost:3000` |

### Backend — `backend/.env`

| Variabel | Wajib | Kegunaan |
|---|---:|---|
| `SUPABASE_URL` | Ya | URL project Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Ya | Kunci service role khusus backend; **rahasia dan tidak boleh dipublikasikan** |
| `FRONTEND_URL` | Ya | Origin frontend yang diizinkan oleh CORS; lebih dari satu origin dipisahkan koma |
| `PORT` | Tidak | Port server lokal; default `4000` |

Nama environment var frontend dan backend berbeda untuk URL Supabase. Variabel `NEXT_PUBLIC_*` dimasukkan ke build frontend dan bukan tempat menyimpan secret.

## Menjalankan secara lokal

### Prasyarat

- Node.js 20 atau lebih baru dan npm.
- Project Supabase dengan Auth, PostgreSQL, dan Storage aktif.
- Environment variables frontend/backend telah diisi.

### 1. Siapkan Supabase

1. Buat project Supabase.
2. Jalankan `database/schema.sql` di **SQL Editor** untuk membuat objek inti yang didefinisikannya. Jalankan `database/seed.sql` setelahnya bila ingin mengisi 12 produk contoh.
3. Perhatikan bagian [ketidakselarasan schema](#ketidakselarasan-schema-dengan-kode-aplikasi): sebelum alur penuh berfungsi, siapkan objek tambahan dan perbarui RPC yang belum tercakup.
4. Konfigurasikan URL callback/redirect Supabase Auth untuk alamat lokal frontend `http://localhost:3000/auth/callback`. Google OAuth bersifat opsional; aktifkan provider Google dan atur OAuth client/redirect URI di Supabase serta Google Cloud jika ingin menggunakannya.
5. Untuk memberikan role admin kepada akun yang sudah terdaftar, jalankan di SQL Editor:

   ```sql
   update public.profiles
   set role = 'admin'
   where email = 'email-admin-anda@example.com';
   ```

### 2. Konfigurasikan dan jalankan backend

Buat `backend/.env` berdasarkan `backend/.env.example`, lalu isi URL Supabase, service role key, dan origin frontend lokal:

```text
SUPABASE_URL=<URL-project-Supabase>
SUPABASE_SERVICE_ROLE_KEY=<service-role-secret>
FRONTEND_URL=http://localhost:3000
PORT=4000
```

Di terminal pertama:

```powershell
cd backend
npm install
npm run dev
```

API lokal berjalan pada `http://localhost:4000`; health check: `http://localhost:4000/api/health`.

### 3. Konfigurasikan dan jalankan frontend

Buat `frontend/.env.local` berdasarkan `frontend/.env.example`, lalu isi URL Supabase, anon key, URL API lokal, path admin acak, dan URL situs lokal. Di terminal kedua:

```powershell
cd frontend
npm install
npm run dev
```

Buka `http://localhost:3000`. Setelah perubahan environment variable frontend, mulai ulang server development. Untuk pengecekan tipe/build:

```powershell
# Jalankan dari frontend/
npm run typecheck
npm run build

# Jalankan dari backend/ untuk pengecekan tipe API
npm run typecheck
```

## Endpoint backend

Semua endpoint diawali `/api`.

| Endpoint | Akses | Kegunaan |
|---|---|---|
| `GET /health` | Publik | Health check |
| `GET /products` | Publik | Produk aktif; query opsional `search` dan `category` |
| `GET /promos`, `POST /promos/validate` | Publik | Daftar dan validasi promo |
| `GET /store-settings`, `POST /shipping/estimate` | Publik | Konfigurasi yang dipakai checkout dan estimasi ongkir |
| `GET /me` | Login | Profil sesi |
| `POST /checkout` | Login | Membuat pesanan |
| `GET /orders`, `GET /orders/:id` | Login | Riwayat dan detail pesanan sendiri |
| `POST /orders/:id/cancel`, `POST /orders/:id/reorder` | Login | Membatalkan atau membeli ulang |
| `GET /favorites`, `POST /favorites/:id` | Login | Daftar dan ubah favorit |
| `GET /admin/stats`, `/admin/settings`, `/admin/products`, `/admin/orders`, `/admin/customers`, `/admin/promos` | Admin | Dashboard dan daftar data |
| `POST /admin/products`, `/admin/promos` | Admin | Membuat produk/promo |
| `PUT`/`DELETE /admin/products/:id`, `PUT`/`DELETE /admin/promos/:id` | Admin | Mengubah atau menghapus produk/promo |
| `PUT /admin/settings`, `PATCH /admin/orders/:id/status` | Admin | Mengubah pengaturan atau status pesanan |

## Deployment

Frontend dan backend dikonfigurasi sebagai project Vercel terpisah dari repository yang sama:

1. Deploy backend dengan **Root Directory** `backend`. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, dan `FRONTEND_URL` ke origin frontend produksi. `PORT` biasanya tidak perlu diatur di Vercel.
2. Deploy frontend dengan **Root Directory** `frontend` dan framework Next.js. Set lima variabel frontend sesuai domain frontend dan URL backend produksi.
3. Atur URL redirect Supabase Auth dan Google OAuth (jika dipakai) untuk domain produksi.
4. Perbarui `FRONTEND_URL` backend dengan origin produksi yang benar. Beberapa origin dapat dipisahkan koma.
5. Redeploy frontend setelah mengubah nilai environment `NEXT_PUBLIC_*`, karena nilai tersebut dipakai pada build.

## Catatan keamanan dan operasional

- Jangan pernah menggunakan `SUPABASE_SERVICE_ROLE_KEY` pada frontend atau mengirimkannya ke browser.
- Terapkan RLS dan kebijakan Storage yang sesuai pada semua tabel/bucket yang benar-benar dipakai. Schema saat ini hanya mengatur tabel inti dan bucket produk.
- Backend menerapkan autentikasi bearer token, pemeriksaan role admin, validasi request, CORS, Helmet, dan rate limit.
- Checkout dan perubahan status pesanan menggunakan RPC backend; pembatalan mengembalikan stok pada implementasi RPC schema.
- Integrasi pembayaran bersifat manual; admin memeriksa bukti dan memperbarui status, bukan menerima konfirmasi gateway otomatis.
- Path admin rahasia hanya lapisan tambahan. Pengamanan yang menentukan tetap autentikasi dan pemeriksaan role pada server/backend.
- Konten profil warung, promo tampilan, galeri, testimoni, dan BBM tertentu juga tersedia sebagai JSON di `frontend/src/content/`; data katalog, transaksi, promo kupon, dan pengaturan admin dirancang memakai Supabase/API.
