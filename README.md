# Warung Keluarga — E-Commerce Full-Stack

Upgrade website Warung Keluarga menjadi toko online lengkap:

| Bagian | Teknologi |
|---|---|
| `frontend/` | Next.js (App Router) · Tailwind CSS · Lucide Icons · `@supabase/ssr` |
| `backend/` | Node.js · Express · TypeScript · Supabase Admin SDK (`service_role`) · Vercel Serverless |
| `database/` | PostgreSQL di Supabase: tabel, trigger, RLS, Storage, RPC `process_checkout` |

## Struktur Folder

```
warung-keluarga-ecommerce/
├── database/
│   ├── schema.sql              ← jalankan di Supabase SQL Editor (WAJIB)
│   └── seed.sql                ← 12 produk contoh dari website lama (opsional)
├── backend/
│   ├── api/index.ts            ← entry Vercel Serverless Function
│   ├── src/
│   │   ├── app.ts / server.ts  ← Express app / server lokal
│   │   ├── config/env.ts       ← validasi environment variable
│   │   ├── lib/                ← supabase admin client, error helper, validasi zod
│   │   ├── middleware/         ← requireAuth (verifikasi JWT), requireAdmin, error handler
│   │   └── routes/             ← public.ts, customer.ts, admin.ts
│   ├── vercel.json
│   └── .env.example
└── frontend/
    ├── public/                 ← logo, favicon, foto warung
    ├── src/
    │   ├── proxy.ts            ← proteksi route (login wajib, area admin, refresh session)
    │   ├── content/                      ← konten website lama (JSON): site, promo, galeri, testimoni, BBM
    │   ├── app/
    │   │   ├── (site)/                   ← halaman customer (navbar, footer, WhatsApp melayang)
    │   │   │   ├── page.tsx              ← beranda + katalog belanja
    │   │   │   ├── produk/ tentang/ bbm-eceran/ galeri/ promo/ lokasi/ kontak/
    │   │   │   └── cart/ orders/         ← keranjang & pesanan saya
    │   │   ├── login/                    ← Masuk / Daftar / Google
    │   │   ├── auth/callback/route.ts    ← callback OAuth & verifikasi email
    │   │   ├── sitemap.ts robots.ts      ← SEO
    │   │   └── [adminSlug]/              ← area admin (hanya hidup di path rahasia)
    │   ├── components/                   ← providers, layout, shop, admin, ui
    │   └── lib/                          ← supabase client/server, api, format, types
    └── .env.example
```

## Fitur Website Lama yang Ikut Dibawa

Semua yang ada di website Vite/React sebelumnya sudah ada di versi Next.js ini:

| Dari website lama | Sekarang |
|---|---|
| Home: hero, keunggulan, produk terlaris, statistik (count-up), promo, testimoni (carousel otomatis), CTA | `/` — ditambah katalog belanja dengan pencarian & filter kategori |
| Produk: cari, filter kategori, urut (Terlaris/Baru/Harga), detail produk (modal), tanya via WhatsApp | `/produk` + tombol **Tambah ke Keranjang** di kartu & modal |
| Tentang (sejarah, visi, misi, nilai pelayanan) | `/tentang` |
| BBM Eceran (harga, status, jam, keselamatan, FAQ accordion) | `/bbm-eceran` |
| Galeri (filter kategori, lightbox, navigasi panah/Esc) | `/galeri` |
| Promo (harian/mingguan/bulanan, hitung mundur) | `/promo` |
| Lokasi (Google Maps embed, alamat, jam) | `/lokasi` |
| Kontak (WhatsApp, telepon, email, QR WhatsApp, form kirim via WhatsApp/Email) | `/kontak` |
| Dark mode (tersimpan, mengikuti sistem) | Tombol matahari/bulan di navbar |
| Splash screen, WhatsApp melayang, tombol kembali ke atas, skip-link, efek struk & label harga | Ikut dibawa |
| SEO per halaman (title, description, Open Graph, Twitter, canonical), sitemap, robots | `generateMetadata`, `sitemap.xml`, `robots.txt` |
| Halaman 404 | Ikut dibawa |

**Cara mengubah konten:**
- **Produk** (nama, harga, stok, gambar, label *Terlaris/Promo/Baru*): lewat dashboard admin.
- **Promo, BBM, galeri, testimoni, profil warung** (alamat, jam, kontak, statistik, visi/misi): sama seperti sebelumnya, edit file JSON di `frontend/src/content/` lalu push ke GitHub (Vercel otomatis deploy ulang).
  > Tanggal `expiresAt` di `promos.json` masih tanggal lama (Agustus 2026), jadi semua promo tampil "Promo telah berakhir". Ganti ke tanggal baru agar hitung mundur berjalan.

## 1. Setup Supabase

1. Buka <https://supabase.com> → **New project** (catat password database, pilih region terdekat, mis. Singapore).
2. Buka **SQL Editor → New query**, tempel seluruh isi `database/schema.sql`, klik **Run**.
   Aman dijalankan ulang. Ini membuat tabel, trigger pendaftaran, RLS, bucket `product-images`, RPC checkout, dan mengaktifkan Realtime untuk tabel `orders`.
3. (Opsional) Jalankan `database/seed.sql` untuk mengisi 12 produk contoh. Stok di file itu hanya contoh.
4. Ambil kunci API di **Project Settings → API**:
   - `Project URL` → `SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` (atau *publishable*) key → `NEXT_PUBLIC_SUPABASE_ANON_KEY` (aman di browser)
   - `service_role` (atau *secret*) key → `SUPABASE_SERVICE_ROLE_KEY` (**RAHASIA**, hanya di backend)
5. **Authentication → Sign In / Providers → Email**: untuk kemudahan awal, matikan *Confirm email*.
   Jika dibiarkan aktif, user baru harus klik link verifikasi di email dulu (aplikasi sudah menangani alurnya).

### Google OAuth

1. <https://console.cloud.google.com> → buat project → **APIs & Services → OAuth consent screen** (External, isi nama aplikasi & email).
2. **Credentials → Create Credentials → OAuth client ID → Web application**:
   - *Authorized JavaScript origins*: `http://localhost:3000` dan URL frontend produksi (mis. `https://warung-keluarga.vercel.app`)
   - *Authorized redirect URIs*: `https://<PROJECT-REF>.supabase.co/auth/v1/callback`
     (alamat persisnya tertera di Supabase pada halaman provider Google)
3. Salin **Client ID** dan **Client Secret**.
4. Supabase → **Authentication → Sign In / Providers → Google** → aktifkan, tempel Client ID & Secret, simpan.
5. Supabase → **Authentication → URL Configuration**:
   - *Site URL*: URL frontend produksi
   - *Redirect URLs*: tambahkan `http://localhost:3000/**` dan `https://<frontend-anda>.vercel.app/**`

### Membuat akun Admin

1. Daftar akun biasa lewat halaman `/login` (atau **Authentication → Users → Add user** di Supabase).
2. Di **SQL Editor** jalankan:
   ```sql
   update public.profiles set role = 'admin' where email = 'emailanda@contoh.com';
   ```
3. Role **tidak bisa** diubah dari browser/aplikasi; hanya lewat SQL Editor atau `service_role`.

## 2. Jalankan di Komputer / Termux

```bash
# Backend
cd backend
cp .env.example .env        # isi SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, FRONTEND_URL
npm install
npm run dev                 # http://localhost:4000  (cek: /api/health)

# Frontend (terminal lain)
cd frontend
cp .env.example .env.local  # isi semua variabel
npm install
npm run dev                 # http://localhost:3000
```

Halaman login admin: `http://localhost:3000/<NEXT_PUBLIC_ADMIN_SECRET_PATH>`
(contoh bawaan: `/admin-portal-rahasia-wk` — **ganti** dengan teks acak milik Anda).

## 3. Deploy ke Vercel

Push seluruh folder ini ke satu repository GitHub. Buat **dua project** Vercel dari repository yang sama:

### a. Backend (deploy lebih dulu)
- **Add New → Project** → pilih repo → **Root Directory: `backend`** → Framework Preset: *Other*.
- Environment Variables:
  | Nama | Nilai |
  |---|---|
  | `SUPABASE_URL` | Project URL Supabase |
  | `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret key |
  | `FRONTEND_URL` | sementara isi `http://localhost:3000` (diperbarui di langkah d) |
- Deploy, lalu cek `https://<backend>.vercel.app/api/health` harus mengembalikan `status: ok`.

### b. Frontend
- **Add New → Project** → repo yang sama → **Root Directory: `frontend`** → Framework: *Next.js* (otomatis).
- Environment Variables:
  | Nama | Nilai |
  |---|---|
  | `NEXT_PUBLIC_SUPABASE_URL` | Project URL Supabase |
  | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon / publishable key |
  | `NEXT_PUBLIC_API_URL` | `https://<backend>.vercel.app` (tanpa `/` di akhir) |
  | `NEXT_PUBLIC_ADMIN_SECRET_PATH` | teks acak rahasia, mis. `portal-x7k2q9-wk` |
  | `NEXT_PUBLIC_SITE_URL` | URL frontend produksi, mis. `https://warung-keluarga.vercel.app` (untuk canonical, sitemap, Open Graph) |
- Deploy.

### c. Perbarui Google OAuth & Supabase
Tambahkan URL frontend produksi ke *Authorized JavaScript origins* (Google) dan *Site URL / Redirect URLs* (Supabase) — lihat bagian Google OAuth.

### d. Perbarui CORS backend
Di project Vercel backend, ubah `FRONTEND_URL` menjadi URL frontend produksi
(boleh beberapa, pisahkan koma: `https://warung.vercel.app,https://www.warungku.com`), lalu **Redeploy**.

> Setiap mengubah environment variable `NEXT_PUBLIC_*` di frontend, lakukan **Redeploy** agar nilainya ikut ter-build.

## 4. Ringkasan Keamanan

- **RLS aktif di semua tabel.** Customer hanya membaca produk aktif, dan hanya mengelola keranjang & membaca pesanan miliknya. Admin dikenali lewat fungsi `is_admin()`.
- **Role tidak bisa dinaikkan sendiri**: kolom `role` tidak boleh di-`UPDATE` oleh user (grant kolom + trigger), dan trigger pendaftaran selalu memberi role `customer`.
- **Checkout hanya lewat backend**: RPC `process_checkout`, `set_order_status`, `admin_*` hanya bisa dieksekusi `service_role`. Browser tidak bisa memanggilnya.
- **Atomik & anti-bentrok stok**: baris produk dikunci (`FOR UPDATE`) selama checkout; validasi stok, pembuatan order, pengurangan stok, dan pengosongan keranjang terjadi dalam satu transaksi.
- **Pembatalan** (admin atau customer untuk pesanan *Menunggu Konfirmasi*) mengembalikan stok otomatis, dan hanya bisa terjadi sekali.
- **JWT diverifikasi** backend ke Supabase Auth pada setiap request, lalu role dibaca dari tabel `profiles`.
- **Portal admin rahasia**: tidak ada link ke admin di sisi customer; path selain rahasia menghasilkan 404 biasa; `NEXT_PUBLIC_ADMIN_SECRET_PATH` tidak ikut ter-bundle di halaman customer; login non-admin → logout paksa + pesan generik; area admin juga dijaga ulang di server (`(panel)/layout.tsx`) dan di backend (`requireAdmin`).
  > Catatan: ini *security by obscurity* sebagai lapis tambahan. Pengaman utama tetap RLS + pengecekan role di server & backend.
- Helmet, CORS whitelist, rate limit, validasi `zod`, dan redirect `?next=` yang divalidasi (anti open-redirect).

## 5. Endpoint Backend

| Method | Path | Akses |
|---|---|---|
| GET | `/api/health` | publik |
| GET | `/api/products?search=&category=` | publik |
| GET | `/api/me` | login |
| POST | `/api/checkout` | login |
| GET | `/api/orders`, `/api/orders/:id` | login (milik sendiri) |
| POST | `/api/orders/:id/cancel` | login (hanya status *pending*) |
| GET | `/api/admin/stats` | admin |
| GET/POST | `/api/admin/products` | admin |
| PUT/DELETE | `/api/admin/products/:id` | admin |
| GET | `/api/admin/orders?status=` | admin |
| PATCH | `/api/admin/orders/:id/status` | admin |
| GET | `/api/admin/customers` | admin |

Upload gambar produk dilakukan langsung dari browser admin ke Supabase Storage (bucket `product-images`; hanya admin yang boleh upload), lalu URL-nya disimpan lewat endpoint produk.

## 6. Pembayaran

Aplikasi ini **belum** terhubung ke payment gateway. Transfer Bank & QRIS dikonfirmasi manual: setelah checkout, customer diarahkan mengonfirmasi lewat WhatsApp warung, lalu admin mengubah status pesanan. Pendapatan di dashboard = pesanan berstatus *Diproses*, *Dikirim*, dan *Selesai*.

## Troubleshooting

| Gejala | Penyebab / solusi |
|---|---|
| Checkout: "Tidak dapat terhubung ke server" | `NEXT_PUBLIC_API_URL` salah, atau `FRONTEND_URL` backend belum berisi URL frontend (CORS). |
| Login admin selalu "Email atau password salah" | Akun belum dijadikan admin (lihat *Membuat akun Admin*) atau email belum terverifikasi. |
| Halaman admin 404 | `NEXT_PUBLIC_ADMIN_SECRET_PATH` belum diisi / tidak sama dengan URL, atau belum redeploy setelah mengubahnya. |
| Google: `redirect_uri_mismatch` | Redirect URI di Google Cloud harus `https://<ref>.supabase.co/auth/v1/callback`. |
| Setelah Google login kembali ke `localhost` | Perbarui *Site URL* & *Redirect URLs* di Supabase. |
| Status pesanan tidak update otomatis | Pastikan `schema.sql` dijalankan penuh (bagian Realtime) dan *Realtime* tidak dimatikan di project Supabase. |
| Upload gambar ditolak | Hanya admin yang boleh upload; format JPG/PNG/WebP, maks 3 MB setelah kompresi. |
