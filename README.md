<div align="center">

# 💳 DGrup — Manajemen Kas & Cicilan Bersama

**Aplikasi web pengelolaan kas kelas, organisasi, dan cicilan barang bersama secara transparan, rapi, dan bebas biaya admin (Rp0).**

[![Live Demo](https://img.shields.io/badge/Live_Demo-d--grup.vercel.app-2563EB?style=for-the-badge&logo=vercel&logoColor=white)](https://d-grup.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_%26_Auth-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

[🚀 Buka Aplikasi Live](https://d-grup.vercel.app) · [✨ Fitur Utama](#-fitur-utama) · [🗺️ Peta Rute](#️-peta-rute-aplikasi) · [⚙️ Instalasi Lokal](#️-menjalankan-di-lokal)

</div>

---

## 📌 Tentang DGrup

Pengelolaan kas kelas maupun iuran organisasi sering terkendala oleh pencatatan manual yang rawan tercecer, saldo kas rutin yang tercampur dengan uang cicilan barang pribadi (seperti seragam PDH atau tas kelas), serta kurangnya transparansi setoran tunai.

**DGrup** hadir sebagai solusi sistem informasi manajemen keuangan grup dengan pemisahan pos dana otomatis, mekanisme verifikasi **Maker-Checker (2 Admin)** untuk pembayaran tunai, pembayaran **QRIS Statis tanpa potongan**, pengingat tagihan WhatsApp gratis (`wa.me`), hingga ekspor laporan pertanggungjawaban (**LPJ**) ke format Excel (`.xlsx`).

---

## ✨ Fitur Utama

### 1. Pemisahan Pos Dana & Matriks Cicilan
* Memisahkan saldo secara otomatis berdasarkan kategori: **Kas Rutin**, **Barang Pribadi (Cicilan)**, dan **Kegiatan / Acara**.
* **Matriks Cicilan Interaktif** per anggota dan per termin (`M-1`, `M-2`, dst.) lengkap dengan filter status (*Lunas*, *Verifikasi*, *Jatuh Tempo H-1*, *Lewat Batas*, *Terjadwal*).
* Fitur **Salin Rekap Grup WA** sekali klik untuk dibagikan ke grup WhatsApp kelas atau organisasi.

### 2. Pembayaran QRIS Statis (Rp0) & Tunai
* Anggota memilih kategori, program, dan periode tagihan agar dana otomatis masuk ke pos yang tepat (*Category Lock*).
* **QRIS Statis Grup:** Menampilkan kode QRIS milik bendahara yang bisa diunduh, lengkap dengan unggah bukti transfer (JPG/PNG maks. 2 MB) ke Supabase Storage.
* **Setoran Tunai (Cash):** Pencatatan pengajuan setoran langsung ke bendahara dengan status pelacakan real-time serta fitur **Unggah Ulang Bukti** jika ditolak admin.

### 3. Verifikasi Pembayaran & Maker-Checker (2 Admin)
* Ruang kerja *Master-Detail* untuk meninjau antrean bukti QRIS maupun setoran tunai lengkap dengan fitur perbesar bukti (*lightbox*).
* **Proteksi Maker-Checker:** Pembayaran tunai wajib disetujui oleh **2 Admin berbeda** (*Admin Utama* dan *Co-Admin*) sebelum status berubah menjadi **Lunas** guna mencegah manipulasi pencatatan.
* Alasan penolakan wajib diisi admin dan langsung tampil pada halaman pembayaran anggota terkait.

### 4. Transparansi Arus Kas & Ekspor Laporan LPJ (`.xlsx`)
* Ringkasan 4 KPI arus kas real-time: **Total Pemasukan (ACC)**, **Total Pengeluaran**, **Saldo Kas Rutin Aktif**, dan **Rincian Metode Bayar** (*QRIS, Tunai, Transfer*).
* Pencatatan pengeluaran grup (seperti DP vendor atau pembelian perlengkapan) yang langsung tercatat pada tabel audit transparan.
* **Ekspor Excel (`.xlsx`)** dengan opsi filter jenis dana (*Kas Bersama*, *Cicilan Pribadi*, *Semua Dana*) dan pengelompokan periode (*Per Minggu* / *Per Bulan*), disertai arsip saldo bulanan.

### 5. Manajemen Anggota, Multi-Admin & Pengingat WA
* Sistem bergabung via **Kode Undangan & Link Grup** dengan antrean persetujuan admin sebelum pendaftar dapat melihat saldo.
* Pengaturan peran **Multi-Admin** (*Admin Utama*, *Co-Admin*, *Anggota*) serta manajemen unggah/ganti gambar **QRIS Statis Grup**.
* **Hub Pengingat WhatsApp (Rp0):** Deteksi otomatis tagihan **H-1 (besok jatuh tempo)** dan **masa tenggang**, lengkap dengan tombol kirim pesan personal via `wa.me` dan feed notifikasi in-app.

---

## 👥 Hak Akses & Peran (RBAC)

| Fitur / Akses | Admin Utama (Bendahara) | Co-Admin (Maker-Checker) | Anggota |
| :--- | :---: | :---: | :---: |
| Melihat Transparansi Kas & Ekspor `.xlsx` | ✅ | ✅ | ✅ |
| Mengirim Bukti Bayar QRIS / Setoran Tunai | ✅ | ✅ | ✅ |
| Membuat Program Kas & Menerbitkan Tagihan | ✅ | ✅ | ❌ |
| Verifikasi QRIS & ACC Tahap 1/2 Maker-Checker | ✅ | ✅ | ❌ |
| Mencatat Pengeluaran Grup / DP Vendor | ✅ | ✅ | ❌ |
| Menyetujui Anggota Baru & Mengganti QRIS Grup | ✅ | ✅ | ❌ |
| Mengangkat / Menurunkan Peran Co-Admin | ✅ | ❌ | ❌ |

---

## 🗺️ Peta Rute Aplikasi

| Rute | Halaman | Deskripsi Singkat |
| :--- | :--- | :--- |
| `/` | Landing Page | Halaman pengenalan aplikasi DGrup |
| `/login` & `/signup` | Autentikasi | Login & registrasi akun dengan verifikasi **OTP 6 Digit** via Email |
| `/dashboard` | Hub Grup | Daftar grup aktif, buat grup baru, dan gabung grup via kode undangan |
| `/dashboard/grup/[id]` | Beranda Grup | Ringkasan saldo per pos dana, progres program, dan aktivitas terbaru |
| `/dashboard/grup/[id]/program` | Program & Cicilan | Manajemen pos kas, kartu progres program, dan matriks cicilan anggota |
| `/dashboard/grup/[id]/bayar` | Bayar & Tagihan | Form pembayaran QRIS/Tunai, unggah bukti, dan riwayat status pribadi |
| `/dashboard/grup/[id]/verifikasi` | Verifikasi Admin | Antrean pemeriksaan bukti bayar & persetujuan Maker-Checker 2 Admin |
| `/dashboard/grup/[id]/transaksi` | Transaksi & LPJ | Tabel audit pemasukan/pengeluaran, catat pengeluaran, dan ekspor `.xlsx` |
| `/dashboard/grup/[id]/anggota` | Anggota & Pengaturan | ACC permintaan gabung, kelola Co-Admin, kode undangan, dan QRIS grup |
| `/dashboard/grup/[id]/notifikasi` | Notifikasi & WA Hub | Pengingat tagihan H-1/lewat batas via `wa.me` dan feed notifikasi sistem |

---

## 🛠️ Teknologi yang Digunakan

| Kategori | Teknologi |
| :--- | :--- |
| **Framework & Bahasa** | Next.js 16 (App Router, Server Actions), React, TypeScript |
| **Antarmuka (UI/UX)** | Tailwind CSS, Plus Jakarta Sans, Lucide Icons / SVG |
| **Database & Backend** | Supabase (PostgreSQL, Row Level Security) |
| **Autentikasi** | Supabase SSR Auth (`@supabase/ssr`) + Custom SMTP Gmail (OTP 6 Digit) |
| **Penyimpanan File** | Supabase Storage (Bucket `qris-grup` & `bukti-bayar`) |
| **Ekspor Laporan** | SheetJS (`xlsx`) untuk unduhan laporan LPJ `.xlsx` |
| **Deployment** | Vercel (CI/CD otomatis terhubung dengan GitHub) |

---

## 📂 Struktur Proyek

```text
src/
├── app/
│   ├── (auth)/                   # Halaman login, signup, & verifikasi OTP
│   ├── auth/                     # Callback & handler autentikasi Supabase
│   ├── dashboard/
│   │   ├── page.tsx              # Hub daftar grup pengguna
│   │   └── grup/[id]/
│   │       ├── page.tsx          # Beranda & ringkasan grup
│   │       ├── program/          # Program kas & matriks cicilan
│   │       ├── bayar/            # Pembayaran QRIS/Tunai & unggah bukti
│   │       ├── verifikasi/       # Antrean ACC & Maker-Checker 2 Admin
│   │       ├── transaksi/        # Audit arus kas & ekspor Excel (.xlsx)
│   │       ├── anggota/          # Direktori anggota, Multi-Admin, & QRIS
│   │       └── notifikasi/       # Pengingat WhatsApp & feed notifikasi
│   ├── icon.svg                  # Favicon kustom DGrup
│   ├── globals.css               # Design tokens & styling global
│   └── layout.tsx                # Root layout & font Plus Jakarta Sans
├── components/                   # Komponen UI interaktif per halaman
├── lib/supabase/                 # Konfigurasi client & server Supabase
└── types/database.types.ts       # Definisi tipe skema database Supabase
```

---

## ⚙️ Menjalankan di Lokal

### 1. Clone Repositori & Instal Dependensi
```bash
git clone [https://github.com/tsabuthasan07-tech/dgrup.git](https://github.com/tsabuthasan07-tech/dgrup.git)
cd dgrup
npm install
```

### 2. Konfigurasi Environment Variables
Buat file `.env.local` di root proyek dan isi dengan kredensial proyek Supabase Anda:

```env
NEXT_PUBLIC_SUPABASE_URL=[https://your-project-id.supabase.co](https://your-project-id.supabase.co)
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-or-publishable-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_DEMO_MODE=false
```

### 3. Jalankan Server Pengembangan
```bash
npm run dev
```
Buka [http://localhost:3000](http://localhost:3000) di browser untuk melihat aplikasi berjalan secara lokal.

---


[![GitHub](https://img.shields.io/badge/GitHub-tsabuthasan07--tech-181717?style=flat-square&logo=github)](https://github.com/tsabuthasan07-tech)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Tsabut_Fuad-0A66C2?style=flat-square&logo=linkedin)](https://www.linkedin.com/in/tsabut-fuad-8a0aa9335)

---

<div align="center">
<sub>Dibuat untuk transparansi dan kemudahan pengelolaan kas bersama • <strong>DGrup © 2026</strong></sub>
</div>