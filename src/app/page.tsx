import Link from "next/link";

const iconFillStyle = { fontVariationSettings: "'FILL' 1" };

const featureCards = [
  {
    icon: "call_split",
    title: "Pisah Kas & Cicilan Otomatis",
    description:
      "Memisahkan kas bersama dari dana cicilan barang pribadi M-1 s.d. M-4 secara otomatis di setiap transaksi.",
    filled: false,
  },
  {
    icon: "receipt_long",
    title: "Transparansi Real-Time & Bukti Email",
    description:
      "Anggota dapat memantau saldo kapan saja dan menerima kuitansi email otomatis setelah pembayaran diverifikasi.",
    filled: false,
  },
  {
    icon: "verified_user",
    title: "Maker-Checker Dua Admin",
    description:
      "Setiap setoran kas wajib disetujui 2 admin sehingga tidak ada dana hilang dan seluruh catatan teraudit.",
    filled: true,
  },
  {
    icon: "table_view",
    title: "Pengingat WA H-1 & Ekspor .xlsx",
    description:
      "Kirim pengingat wa.me dalam 1 klik dan unduh laporan Excel bulanan yang siap untuk LPJ.",
    filled: false,
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {/* 1. Sticky Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur-sm border-b border-outline/80">
        <div className="max-w-[1200px] mx-auto px-gutter-md sm:px-page-margin h-20 flex items-center justify-between gap-gutter-lg">
          {/* Logo */}
          <Link
            href="#home"
            className="inline-flex items-center gap-gutter-sm shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-default"
          >
            <span className="w-9 h-9 rounded-default bg-primary text-on-primary inline-flex items-center justify-center shadow-sm">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <rect
                  x="3"
                  y="5"
                  width="18"
                  height="14"
                  rx="4"
                  stroke="currentColor"
                  strokeWidth="2.2"
                />
                <path
                  d="M15 12C15 10.8954 15.8954 10 17 10H21V14H17C15.8954 14 15 13.1046 15 12Z"
                  fill="currentColor"
                />
                <circle cx="8.5" cy="12" r="1.5" fill="currentColor" />
              </svg>
            </span>
            <span className="font-headline text-headline-md text-on-surface tracking-tight">
              DGrup
            </span>
          </Link>

          {/* Center links */}
          <nav aria-label="Utama" className="hidden md:flex items-center gap-gutter-xl">
            <a
              href="#home"
              className="font-label text-label-lg text-primary border-b-2 border-primary py-1 transition-colors duration-150 ease-state-change"
            >
              Beranda
            </a>
            <a
              href="#features"
              className="font-label text-label-lg text-on-surface-variant hover:text-on-surface py-1 transition-colors duration-150 ease-state-change"
            >
              Fitur
            </a>
            <a
              href="#use-cases"
              className="font-label text-label-lg text-on-surface-variant hover:text-on-surface py-1 transition-colors duration-150 ease-state-change"
            >
              Kegunaan
            </a>
            <a
              href="#how-it-works"
              className="font-label text-label-lg text-on-surface-variant hover:text-on-surface py-1 transition-colors duration-150 ease-state-change"
            >
              Cara Kerja
            </a>
          </nav>

          {/* Right actions */}
          <div className="flex items-center gap-gutter-sm shrink-0">
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-gutter-sm bg-surface text-on-surface border border-outline hover:bg-surface-tint hover:border-primary/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-default px-gutter-md sm:px-gutter-lg py-2.5 transition-colors duration-150 ease-state-change"
            >
              <span className="font-label text-label-lg">Masuk</span>
            </Link>

            <Link
              href="/signup"
              className="inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary hover:bg-primary-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-default px-gutter-md sm:px-gutter-lg py-2.5 transition-colors duration-150 ease-state-change shadow-sm"
            >
              <span className="font-label text-label-lg">Mulai</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* 2. Two-Column Hero Section + 3. Campus Use-Case Bar */}
        <section
          id="home"
          className="hero-section-wash pt-12 sm:pt-16 pb-16 border-b border-outline/60 overflow-hidden"
        >
          <div className="max-w-[1200px] mx-auto px-gutter-md sm:px-page-margin">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-gutter-xl lg:gap-12">
              {/* Left Column */}
              <div className="lg:col-span-5 flex flex-col items-start gap-gutter-lg">
                <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface text-balance">
                  Andalan Baru Kelola Kas &amp; Iuran Mahasiswa
                </h1>

                <p className="font-body text-body-lg text-on-surface-variant text-pretty max-w-prose">
                  DGrup menggantikan chat WhatsApp yang berantakan dan
                  spreadsheet manual dengan memisahkan kas rutin dari cicilan
                  barang pribadi (M-1 hingga M-4) secara otomatis.
                </p>

                <div className="flex flex-col items-start gap-gutter-md pt-1">
                  <Link
                    href="/signup"
                    className="inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary hover:bg-primary-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-default px-gutter-lg py-3.5 transition-colors duration-150 ease-state-change shadow-[0_12px_24px_-8px_rgba(37,99,235,0.45)]"
                  >
                    <span className="font-label text-label-lg">
                      Buat Grup Gratis
                    </span>
                    <span
                      className="material-symbols-outlined text-base"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>

                  {/* Compact Trust Strip */}
                  <div className="inline-flex flex-wrap items-center gap-gutter-sm text-on-surface-variant">
                    <span
                      className="material-symbols-outlined text-base text-primary"
                      style={iconFillStyle}
                      aria-hidden="true"
                    >
                      verified
                    </span>
                    <span className="font-label text-label-lg text-on-surface-variant">
                      Gratis Rp0 Selamanya • Maker-Checker 2 Admin • Ekspor
                      Excel .xlsx
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Column: 4 Floating Preview Cards */}
              <div className="lg:col-span-7 hero-radial-glow rounded-xl p-6 sm:p-8">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg items-center">
                  {/* Card A: Routine Cash Balance */}
                  <article className="bg-surface text-on-surface border border-outline/90 rounded-md p-5 shadow-[0_20px_40px_-15px_rgba(15,23,42,0.08)] -rotate-2 transition-transform duration-200 ease-card-hover hover:rotate-0">
                    <div className="flex items-center justify-between gap-gutter-sm mb-3">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-tint text-primary px-2.5 py-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                        <span className="font-label text-label-sm uppercase">
                          Kas Rutin
                        </span>
                      </span>
                      <span
                        className="material-symbols-outlined text-lg text-primary"
                        aria-hidden="true"
                      >
                        account_balance_wallet
                      </span>
                    </div>
                    <p className="font-title text-title-md text-on-surface-variant mb-1">
                      Kelas Sky Explorer
                    </p>
                    <p className="font-headline text-headline-md text-on-surface tabular-nums mb-4">
                      Rp 1.850.000
                    </p>
                    <div className="flex items-center justify-between pt-3 border-t border-outline/70">
                      <div className="flex items-center gap-1.5">
                        <span className="w-7 h-7 rounded-full bg-primary-container text-on-primary-container inline-flex items-center justify-center font-label text-label-sm">
                          AR
                        </span>
                        <span className="w-7 h-7 rounded-full bg-primary text-on-primary inline-flex items-center justify-center font-label text-label-sm">
                          NS
                        </span>
                        <span className="w-7 h-7 rounded-full bg-surface-tint text-on-primary-container inline-flex items-center justify-center font-label text-label-sm">
                          DK
                        </span>
                        <span className="w-7 h-7 rounded-full bg-primary-container text-on-primary-container inline-flex items-center justify-center font-label text-label-sm tabular-nums">
                          +29
                        </span>
                      </div>
                      <span className="font-label text-label-sm text-primary">
                        32 Aktif
                      </span>
                    </div>
                  </article>

                  {/* Card B: Bag Installment Checklist */}
                  <article className="bg-surface text-on-surface border border-outline/90 rounded-md p-5 shadow-[0_20px_40px_-15px_rgba(15,23,42,0.08)] rotate-2 transition-transform duration-200 ease-card-hover hover:rotate-0">
                    <div className="flex items-center justify-between gap-gutter-sm mb-3">
                      <p className="font-title text-title-md text-on-surface">
                        Cicilan Tas
                      </p>
                      <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                        M-1 s.d. M-4
                      </span>
                    </div>
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between py-1.5 border-b border-outline/60">
                        <span className="font-body text-body-md text-on-surface tabular-nums">
                          M-1 • Rp 75.000
                        </span>
                        <span
                          role="status"
                          className="inline-flex items-center rounded-full bg-success-container text-on-success-container px-2.5 py-0.5"
                        >
                          <span className="font-label text-label-sm">Lunas</span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-1.5 border-b border-outline/60">
                        <span className="font-body text-body-md text-on-surface tabular-nums">
                          M-2 • Rp 75.000
                        </span>
                        <span
                          role="status"
                          className="inline-flex items-center rounded-full bg-success-container text-on-success-container px-2.5 py-0.5"
                        >
                          <span className="font-label text-label-sm">Lunas</span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-1.5">
                        <span className="font-body text-body-md text-on-surface tabular-nums">
                          M-3 • Rp 75.000
                        </span>
                        <span
                          role="status"
                          className="inline-flex items-center rounded-full bg-warning-container text-on-warning-container px-2.5 py-0.5"
                        >
                          <span className="font-label text-label-sm">
                            Jatuh Tempo
                          </span>
                        </span>
                      </div>
                    </div>
                  </article>

                  {/* Card C: Cash Maker-Checker Approval */}
                  <article className="bg-surface text-on-surface border border-outline/90 rounded-md p-5 shadow-[0_20px_40px_-15px_rgba(15,23,42,0.08)] rotate-1 transition-transform duration-200 ease-card-hover hover:rotate-0">
                    <div className="flex items-center justify-between gap-gutter-sm mb-2">
                      <p className="font-label text-label-lg text-on-surface">
                        Persetujuan Maker-Checker
                      </p>
                      <span
                        className="material-symbols-outlined text-lg text-primary"
                        style={iconFillStyle}
                        aria-hidden="true"
                      >
                        verified_user
                      </span>
                    </div>
                    <p className="font-body text-body-md text-on-surface-variant mb-3 tabular-nums">
                      Setoran #INV-408 • Rp 450.000
                    </p>
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between bg-surface-tint rounded-default px-3 py-2">
                        <span className="font-label text-label-lg text-on-surface">
                          Admin 1 (Maker)
                        </span>
                        <span
                          className="material-symbols-outlined text-base text-primary"
                          style={iconFillStyle}
                          aria-hidden="true"
                        >
                          check_circle
                        </span>
                      </div>
                      <div className="flex items-center justify-between bg-surface-tint rounded-default px-3 py-2">
                        <span className="font-label text-label-lg text-on-surface">
                          Admin 2 (Checker)
                        </span>
                        <span
                          className="material-symbols-outlined text-base text-primary"
                          style={iconFillStyle}
                          aria-hidden="true"
                        >
                          check_circle
                        </span>
                      </div>
                    </div>
                  </article>

                  {/* Card D: H-1 WhatsApp Reminder Ready */}
                  <article className="bg-surface text-on-surface border border-outline/90 rounded-md p-5 shadow-[0_20px_40px_-15px_rgba(15,23,42,0.08)] -rotate-1 transition-transform duration-200 ease-card-hover hover:rotate-0 flex flex-col justify-between gap-gutter-md">
                    <div>
                      <div className="flex items-center justify-between gap-gutter-sm mb-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-container text-on-primary-container px-2.5 py-0.5">
                          <span className="font-label text-label-sm">
                            Pengingat H-1
                          </span>
                        </span>
                        <span
                          className="material-symbols-outlined text-lg text-primary"
                          aria-hidden="true"
                        >
                          notifications_active
                        </span>
                      </div>
                      <p className="font-label text-label-lg text-on-surface mb-1">
                        Pengingat WhatsApp H-1 Siap
                      </p>
                      <p className="font-body text-body-md text-on-surface-variant tabular-nums">
                        5 anggota terjadwal untuk cicilan M-3
                      </p>
                    </div>
                    <footer>
                      <Link
                        href="/signup"
                        className="w-full inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary hover:bg-primary-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-default px-gutter-md py-2.5 transition-colors duration-150 ease-state-change"
                      >
                        <span
                          className="material-symbols-outlined text-base"
                          aria-hidden="true"
                        >
                          chat
                        </span>
                        <span className="font-label text-label-lg">
                          Kirim 1-Klik via WA
                        </span>
                      </Link>
                    </footer>
                  </article>
                </div>
              </div>
            </div>

            {/* 3. Campus Use-Case Bar */}
            <div
              id="use-cases"
              className="mt-14 pt-8 flex flex-col items-center gap-gutter-md text-center"
            >
              <p className="font-label text-label-lg text-on-surface-variant">
                Dirancang untuk setiap kebutuhan kas kampus
              </p>
              <div className="flex flex-wrap items-center justify-center gap-gutter-md">
                <span
                  role="status"
                  className="inline-flex items-center gap-2 rounded-full bg-surface/90 text-on-surface border border-primary-container px-5 py-2.5 shadow-sm"
                >
                  <span
                    className="material-symbols-outlined text-base text-primary"
                    aria-hidden="true"
                  >
                    school
                  </span>
                  <span className="font-label text-label-lg">Kas Kelas</span>
                </span>
                <span
                  role="status"
                  className="inline-flex items-center gap-2 rounded-full bg-surface/90 text-on-surface border border-primary-container px-5 py-2.5 shadow-sm"
                >
                  <span
                    className="material-symbols-outlined text-base text-primary"
                    aria-hidden="true"
                  >
                    groups
                  </span>
                  <span className="font-label text-label-lg">
                    HMJ &amp; BEM
                  </span>
                </span>
                <span
                  role="status"
                  className="inline-flex items-center gap-2 rounded-full bg-surface/90 text-on-surface border border-primary-container px-5 py-2.5 shadow-sm"
                >
                  <span
                    className="material-symbols-outlined text-base text-primary"
                    aria-hidden="true"
                  >
                    sports_esports
                  </span>
                  <span className="font-label text-label-lg">UKM Kampus</span>
                </span>
                <span
                  role="status"
                  className="inline-flex items-center gap-2 rounded-full bg-surface/90 text-on-surface border border-primary-container px-5 py-2.5 shadow-sm"
                >
                  <span
                    className="material-symbols-outlined text-base text-primary"
                    aria-hidden="true"
                  >
                    event
                  </span>
                  <span className="font-label text-label-lg">Panitia Acara</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Feature Showcase Section */}
        <section id="features" className="py-section bg-surface">
          <div className="max-w-[1200px] mx-auto px-gutter-md sm:px-page-margin">
            {/* Two-column header */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg lg:gap-12 items-end mb-14">
              <div className="lg:col-span-6 flex flex-col gap-gutter-sm">
                <span className="font-label text-label-sm uppercase text-primary">
                  KENAPA DGRUP?
                </span>
                <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface text-balance">
                  Semua yang Dibutuhkan Bendahara &amp; Anggota
                </h2>
              </div>
              <div className="lg:col-span-6">
                <p className="font-body text-body-lg text-on-surface-variant text-pretty max-w-prose">
                  Dibuat khusus untuk bendahara mahasiswa yang mengelola kas
                  bersama dan cicilan barang kolektif—dengan pencatatan
                  otomatis, verifikasi dua admin, dan laporan rapi.
                </p>
              </div>
            </div>

            {/* 4-Card Horizontal Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
              {featureCards.map((card) => (
                <div key={card.title} className="group relative h-full hover:z-10">
                  <article className="relative overflow-hidden bg-surface text-on-surface ring-1 ring-inset ring-outline rounded-md p-gutter-lg flex flex-col gap-gutter-md h-full transition-all duration-200 ease-card-hover group-hover:-rotate-2 group-hover:ring-transparent group-hover:shadow-[0_24px_48px_-12px_rgba(37,99,235,0.34)]">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary to-primary-deep opacity-0 transition-opacity duration-200 ease-card-hover group-hover:opacity-100"
                    />
                    <div className="relative z-10 w-12 h-12 rounded-default bg-surface-tint text-primary flex items-center justify-center transition-colors duration-200 ease-card-hover group-hover:bg-surface/15 group-hover:text-on-primary">
                      <span
                        className="material-symbols-outlined text-2xl"
                        style={card.filled ? iconFillStyle : undefined}
                        aria-hidden="true"
                      >
                        {card.icon}
                      </span>
                    </div>
                    <div className="relative z-10 flex flex-col gap-gutter-sm">
                      <h3 className="font-title text-title-md text-on-surface transition-colors duration-200 ease-card-hover group-hover:text-on-primary">
                        {card.title}
                      </h3>
                      <p className="font-body text-body-md text-on-surface-variant text-pretty transition-colors duration-200 ease-card-hover group-hover:text-on-primary/90">
                        {card.description}
                      </p>
                    </div>
                  </article>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. 3-Step "How It Works" Strip */}
        <section
          id="how-it-works"
          className="py-16 bg-surface-tint border-t border-outline/80"
        >
          <div className="max-w-[1200px] mx-auto px-gutter-md sm:px-page-margin">
            <div className="text-center max-w-2xl mx-auto mb-12 flex flex-col gap-gutter-sm">
              <span className="font-label text-label-sm uppercase text-primary">
                CARA KERJA
              </span>
              <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface text-balance">
                Siap Digunakan dalam Tiga Langkah Mudah
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
              <div className="bg-surface border border-outline rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between">
                  <span className="w-9 h-9 rounded-full bg-primary text-on-primary inline-flex items-center justify-center font-label text-label-lg tabular-nums">
                    1
                  </span>
                  <span
                    className="material-symbols-outlined text-xl text-primary"
                    aria-hidden="true"
                  >
                    qr_code_2
                  </span>
                </div>
                <h3 className="font-title text-title-md text-on-surface">
                  1. Buat Grup &amp; Unggah QRIS Statis
                </h3>
                <p className="font-body text-body-md text-on-surface-variant">
                  Siapkan ruang kerja kelas atau organisasi dalam hitungan detik
                  dan pasang kode QRIS statis grup Anda.
                </p>
              </div>

              <div className="bg-surface border border-outline rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between">
                  <span className="w-9 h-9 rounded-full bg-primary text-on-primary inline-flex items-center justify-center font-label text-label-lg tabular-nums">
                    2
                  </span>
                  <span
                    className="material-symbols-outlined text-xl text-primary"
                    aria-hidden="true"
                  >
                    category
                  </span>
                </div>
                <h3 className="font-title text-title-md text-on-surface">
                  2. Anggota Bayar &amp; Pilih Kategori
                </h3>
                <p className="font-body text-body-md text-on-surface-variant">
                  Mahasiswa memindai QRIS, mengunggah bukti transfer, lalu
                  memilih Kas Rutin atau cicilan barang M-1 s.d. M-4.
                </p>
              </div>

              <div className="bg-surface border border-outline rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between">
                  <span className="w-9 h-9 rounded-full bg-primary text-on-primary inline-flex items-center justify-center font-label text-label-lg tabular-nums">
                    3
                  </span>
                  <span
                    className="material-symbols-outlined text-xl text-primary"
                    aria-hidden="true"
                  >
                    download
                  </span>
                </div>
                <h3 className="font-title text-title-md text-on-surface">
                  3. Verifikasi, Pantau &amp; Ekspor .xlsx
                </h3>
                <p className="font-body text-body-md text-on-surface-variant">
                  Dua admin menyetujui setoran, kuitansi terkirim otomatis, dan
                  laporan Excel siap diunduh dalam satu klik.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-surface border-t-2 border-primary/20 py-10">
        <div className="max-w-[1200px] mx-auto px-gutter-md sm:px-page-margin flex flex-col md:flex-row items-start md:items-center justify-between gap-gutter-lg">
          <div className="flex flex-col gap-gutter-xs">
            <div className="inline-flex items-center gap-gutter-sm">
              <span className="w-7 h-7 rounded-default bg-primary text-on-primary inline-flex items-center justify-center">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <rect
                    x="3"
                    y="5"
                    width="18"
                    height="14"
                    rx="4"
                    stroke="currentColor"
                    strokeWidth="2.2"
                  />
                  <path
                    d="M15 12C15 10.8954 15.8954 10 17 10H21V14H17C15.8954 14 15 13.1046 15 12Z"
                    fill="currentColor"
                  />
                </svg>
              </span>
              <span className="font-headline text-title-lg text-on-surface">
                DGrup
              </span>
              <span className="inline-flex items-center rounded-full bg-primary-container text-on-primary-container px-2.5 py-0.5 font-label text-label-sm">
                Gratis Rp0 Selamanya
              </span>
            </div>
            <p className="font-body text-body-md text-on-surface-variant">
              Pengelolaan kas mahasiswa &amp; cicilan barang kolektif yang
              transparan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-lg">
            <a
              href="#home"
              className="font-label text-label-lg text-on-surface-variant hover:text-primary transition-colors duration-150"
            >
              Beranda
            </a>
            <a
              href="#features"
              className="font-label text-label-lg text-on-surface-variant hover:text-primary transition-colors duration-150"
            >
              Fitur
            </a>
            <a
              href="#use-cases"
              className="font-label text-label-lg text-on-surface-variant hover:text-primary transition-colors duration-150"
            >
              Kegunaan
            </a>
            <a
              href="#how-it-works"
              className="font-label text-label-lg text-on-surface-variant hover:text-primary transition-colors duration-150"
            >
              Cara Kerja
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}