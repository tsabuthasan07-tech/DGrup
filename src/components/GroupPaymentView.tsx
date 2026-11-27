"use client";

import React, { useState, useMemo, useRef } from "react";
import Link from "next/link";
import {
  submitCashPayment,
  submitQrisPayment,
} from "@/app/dashboard/grup/[id]/bayar/actions";
import type { Database } from "@/types/database.types";

type JenisKelompok = Database["public"]["Enums"]["jenis_kelompok_enum"];
type Jabatan = Database["public"]["Enums"]["jabatan_enum"];
type JenisProgram = Database["public"]["Enums"]["jenis_program_enum"];
type ModePembayaran = Database["public"]["Enums"]["mode_pembayaran_enum"];
type StatusVerifikasi = Database["public"]["Enums"]["status_verifikasi_enum"];

export interface PaymentGroupSwitcherItem {
  id_kelompok: number;
  nama_kelompok: string;
  jenis_kelompok: JenisKelompok;
  inisial: string;
}

export interface PaymentProgramItem {
  id_program: number;
  nama_program: string;
  jenis_program: JenisProgram;
}

export interface PaymentTagihanOption {
  id_tagihan: number;
  id_program: number;
  periode: string;
  nominal: number;
  status_tagihan: string;
  due_label: string;
}

export interface PaymentHistoryItem {
  id_transaksi: number;
  id_program: number;
  id_tagihan: number | null;
  jenis_program: JenisProgram;
  judul: string;
  nominal: number;
  tanggal_label: string;
  mode_pembayaran: ModePembayaran;
  file_name: string | null;
  status_verifikasi: StatusVerifikasi;
  catatan_penolakan: string | null;
}

interface GroupPaymentViewProps {
  group: {
    id_kelompok: number;
    nama_kelompok: string;
    jenis_kelompok: JenisKelompok;
    kode_grup: string;
    inisial: string;
    nama_bendahara: string;
    qris_url: string | null;
  };
  currentUserRole: Jabatan;
  switcherGroups: PaymentGroupSwitcherItem[];
  programs: PaymentProgramItem[];
  tagihanOptions: PaymentTagihanOption[];
  historyItems: PaymentHistoryItem[];
  summary: {
    total_lunas: number;
    total_belum_bayar: number;
  };
  pendingVerificationCount: number;
  unreadNotifCount: number;
}

const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB

function formatRupiah(nominal: number): string {
  return (
    "Rp " +
    new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 0,
    }).format(nominal)
  );
}

export default function GroupPaymentView({
  group,
  currentUserRole,
  switcherGroups,
  programs,
  tagihanOptions,
  historyItems,
  summary,
  pendingVerificationCount,
  unreadNotifCount,
}: GroupPaymentViewProps) {
  const isAdmin =
    currentUserRole === "Admin Utama" || currentUserRole === "Co-Admin";

  // Topbar states
  const [searchQuery, setSearchQuery] = useState("");
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);

  // Step 1: Category -> Program -> Periode Tagihan
  const defaultCategory: JenisProgram =
    programs[0]?.jenis_program || "Kas Rutin";
  const [selectedCategory, setSelectedCategory] =
    useState<JenisProgram>(defaultCategory);

  const filteredPrograms = useMemo(
    () => programs.filter((p) => p.jenis_program === selectedCategory),
    [programs, selectedCategory]
  );

  const [selectedProgramId, setSelectedProgramId] = useState<number>(
    filteredPrograms[0]?.id_program || programs[0]?.id_program || 0
  );

  const activeProgramId = useMemo(() => {
    if (filteredPrograms.some((p) => p.id_program === selectedProgramId)) {
      return selectedProgramId;
    }
    return filteredPrograms[0]?.id_program || 0;
  }, [filteredPrograms, selectedProgramId]);

  const filteredTagihan = useMemo(
    () => tagihanOptions.filter((t) => t.id_program === activeProgramId),
    [tagihanOptions, activeProgramId]
  );

  const [selectedTagihanId, setSelectedTagihanId] = useState<number>(
    filteredTagihan[0]?.id_tagihan || 0
  );

  const activeTagihan = useMemo(() => {
    if (filteredTagihan.length === 0) return null;
    return (
      filteredTagihan.find((t) => t.id_tagihan === selectedTagihanId) ||
      filteredTagihan[0]
    );
  }, [filteredTagihan, selectedTagihanId]);

  // Nominal bebas jika program belum punya tagihan spesifik
  const [customNominal, setCustomNominal] = useState<string>("");
  const effectiveNominal = activeTagihan
    ? activeTagihan.nominal
    : Number(customNominal) || 0;

  // Step 2: Payment Method (QRIS vs Tunai)
  const [paymentMethod, setPaymentMethod] = useState<"qris" | "tunai">("qris");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [catatanQris, setCatatanQris] = useState("");
  const [catatanTunai, setCatatanTunai] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formSectionRef = useRef<HTMLElement | null>(null);

  // Submission & Feedback states
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Filter riwayat pembayaran berdasarkan search bar header
  const filteredHistory = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return historyItems;
    return historyItems.filter(
      (item) =>
        item.judul.toLowerCase().includes(q) ||
        item.status_verifikasi.toLowerCase().includes(q) ||
        item.mode_pembayaran.toLowerCase().includes(q)
    );
  }, [historyItems, searchQuery]);

  // Handler Pilih Kategori
  const handleSelectCategory = (cat: JenisProgram) => {
    setSelectedCategory(cat);
    const nextPrograms = programs.filter((p) => p.jenis_program === cat);
    const nextProgId = nextPrograms[0]?.id_program || 0;
    setSelectedProgramId(nextProgId);
    const nextTag = tagihanOptions.find((t) => t.id_program === nextProgId);
    setSelectedTagihanId(nextTag?.id_tagihan || 0);
  };

  // Handler Pilih File Bukti Bayar (JPG/PNG maks 2 MB)
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFeedback(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/jpg"].includes(file.type)) {
      setFeedback({
        type: "error",
        message: "Format file tidak valid. Harap unggah gambar JPG atau PNG.",
      });
      e.target.value = "";
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setFeedback({
        type: "error",
        message: "Ukuran file melebihi batas maksimal 2 MB.",
      });
      e.target.value = "";
      return;
    }

    setSelectedFile(file);
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Handler Unduh Gambar QRIS ke Perangkat User
  const handleDownloadQris = async () => {
    if (!group.qris_url) return;
    try {
      const response = await fetch(group.qris_url);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `QRIS-${group.nama_kelompok.replace(/\s+/g, "-")}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(group.qris_url, "_blank", "noopener,noreferrer");
    }
  };

  // Handler Submit Pembayaran QRIS
  const handleQrisSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);

    if (!activeProgramId || effectiveNominal <= 0) {
      setFeedback({
        type: "error",
        message: "Pilih program dan pastikan nominal pembayaran lebih dari Rp 0.",
      });
      return;
    }

    if (!selectedFile) {
      setFeedback({
        type: "error",
        message: "Harap unggah screenshot bukti bayar QRIS terlebih dahulu.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.set("id_program", String(activeProgramId));
      formData.set("id_tagihan", String(activeTagihan?.id_tagihan || 0));
      formData.set("nominal", String(effectiveNominal));
      formData.set("catatan", catatanQris.trim());
      formData.set("bukti_file", selectedFile);

      const res = await submitQrisPayment(group.id_kelompok, formData);
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });

      if (res.success) {
        handleRemoveFile();
        setCatatanQris("");
        setCustomNominal("");
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Handler Submit Pembayaran Tunai (Cash)
  const handleCashSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);

    if (!activeProgramId || effectiveNominal <= 0) {
      setFeedback({
        type: "error",
        message: "Pilih program dan pastikan nominal pembayaran lebih dari Rp 0.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.set("id_program", String(activeProgramId));
      formData.set("id_tagihan", String(activeTagihan?.id_tagihan || 0));
      formData.set("nominal", String(effectiveNominal));
      formData.set("catatan", catatanTunai.trim());

      const res = await submitCashPayment(group.id_kelompok, formData);
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });

      if (res.success) {
        setCatatanTunai("");
        setCustomNominal("");
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Handler Tombol "Unggah Ulang Bukti" pada item Ditolak
  const handleReupload = (item: PaymentHistoryItem) => {
    setSelectedCategory(item.jenis_program);
    setSelectedProgramId(item.id_program);
    if (item.id_tagihan) {
      setSelectedTagihanId(item.id_tagihan);
    }
    setPaymentMethod("qris");
    setFeedback({
      type: "success",
      message: `Program "${item.judul}" telah dipilih. Silakan unggah ulang bukti bayar Anda.`,
    });
    formSectionRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="bg-[#F8FAFC] text-on-surface font-body antialiased min-h-screen p-gutter-sm sm:p-gutter-lg">
      {/* Rounded White App Shell */}
      <div className="max-w-[1280px] mx-auto bg-surface rounded-xl border border-outline/80 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.06)] p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-lg">
        {/* 1. CONSISTENT DGRUP TOP NAVIGATION BAR */}
        <header className="flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-md border-b border-outline/80">
          {/* Left: DGrup Logo -> /dashboard */}
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-gutter-sm shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-default"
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
            <span className="font-headline text-title-lg text-on-surface tracking-tight">
              DGrup
            </span>
          </Link>

          {/* Center Horizontal Navigation (Menu Admin jika Admin, Menu Anggota jika Anggota) */}
          <nav
            aria-label={isAdmin ? "Menu Admin" : "Menu Anggota"}
            className="hidden xl:flex items-center gap-1 bg-surface-tint/70 border border-outline/70 rounded-full px-2 py-1.5"
          >
            <Link
              href={`/dashboard/grup/${group.id_kelompok}`}
              className="inline-flex items-center gap-1.5 rounded-full text-on-surface-variant hover:text-on-surface px-3.5 py-1.5 font-label text-label-sm transition-colors"
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
                <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              </svg>
              <span>Beranda</span>
            </Link>

            <Link
              href={`/dashboard/grup/${group.id_kelompok}/bayar`}
              aria-current="page"
              className="inline-flex items-center gap-1.5 rounded-full bg-surface text-primary px-3.5 py-1.5 shadow-sm font-label text-label-sm"
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect width="20" height="14" x="2" y="5" rx="2" />
                <line x1="2" x2="22" y1="10" y2="10" />
              </svg>
              <span>Bayar &amp; Tagihan</span>
            </Link>

            <Link
              href={`/dashboard/grup/${group.id_kelompok}/program`}
              className="inline-flex items-center gap-1.5 rounded-full text-on-surface-variant hover:text-on-surface px-3.5 py-1.5 font-label text-label-sm transition-colors"
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
                <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
              </svg>
              <span>{isAdmin ? "Program & Cicilan" : "Transparansi Kas"}</span>
            </Link>

            {isAdmin ? (
              <Link
                href={`/dashboard/grup/${group.id_kelompok}/verifikasi`}
                className="inline-flex items-center gap-1.5 rounded-full text-on-surface-variant hover:text-on-surface px-3.5 py-1.5 font-label text-label-sm transition-colors"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
                <span>Verifikasi</span>
                {pendingVerificationCount > 0 && (
                  <span className="w-5 h-5 rounded-full bg-primary text-on-primary inline-flex items-center justify-center font-label text-label-sm tabular-nums">
                    {pendingVerificationCount}
                  </span>
                )}
              </Link>
            ) : (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-full text-on-surface-variant hover:text-on-surface px-3.5 py-1.5 font-label text-label-sm transition-colors"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                <span>Notifikasi</span>
                {unreadNotifCount > 0 && (
                  <span className="w-5 h-5 rounded-full bg-primary text-on-primary inline-flex items-center justify-center font-label text-label-sm tabular-nums">
                    {unreadNotifCount}
                  </span>
                )}
              </Link>
            )}
          </nav>

          {/* Right: Search, Notification Bell, Group Switcher */}
          <div className="flex items-center gap-gutter-sm shrink-0">
            <div className="hidden md:flex items-center gap-2 bg-surface-tint/60 border border-outline rounded-full px-3.5 py-2 w-56 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-on-surface-variant shrink-0"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari tagihan atau program..."
                aria-label="Cari tagihan atau program"
                className="w-full border-0 bg-transparent p-0 font-body text-label-sm text-on-surface placeholder:text-on-surface-variant/80 focus:ring-0 focus:outline-none"
              />
            </div>

            <Link
              href={`/dashboard/grup/${group.id_kelompok}/notifikasi`}
              aria-label="Notifikasi baru"
              className="relative w-9 h-9 rounded-full bg-surface-tint/70 border border-outline hover:bg-surface-tint inline-flex items-center justify-center text-on-surface-variant"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
              {unreadNotifCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary" />
              )}
            </Link>

            <div className="relative">
              <button
                type="button"
                onClick={() => setIsSwitcherOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 rounded-full bg-surface-tint border border-primary-container px-3 py-1.5 hover:bg-primary-container/60 transition-colors cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-primary text-on-primary inline-flex items-center justify-center font-label text-label-sm">
                  {group.inisial}
                </span>
                <span className="hidden sm:inline font-label text-label-sm text-on-surface max-w-[150px] truncate">
                  {group.nama_kelompok} ▾
                </span>
              </button>

              {isSwitcherOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-md bg-surface border border-outline shadow-xl z-50 p-2 flex flex-col gap-1">
                  <p className="px-2.5 py-1 text-[11px] font-label text-on-surface-variant uppercase tracking-wider">
                    Pindah Grup Kas
                  </p>
                  {switcherGroups.map((g) => (
                    <Link
                      key={g.id_kelompok}
                      href={`/dashboard/grup/${g.id_kelompok}/bayar`}
                      onClick={() => setIsSwitcherOpen(false)}
                      className={`flex items-center gap-2.5 px-2.5 py-2 rounded-sm text-label-sm transition-colors ${
                        g.id_kelompok === group.id_kelompok
                          ? "bg-surface-tint text-primary font-bold"
                          : "text-on-surface hover:bg-surface-tint/60"
                      }`}
                    >
                      <span className="w-6 h-6 rounded-full bg-primary-container text-on-primary-container inline-flex items-center justify-center text-[11px] font-bold shrink-0">
                        {g.inisial}
                      </span>
                      <span className="truncate">{g.nama_kelompok}</span>
                    </Link>
                  ))}
                  <div className="border-t border-outline my-1" />
                  <Link
                    href="/dashboard"
                    className="flex items-center gap-2 px-2.5 py-2 rounded-sm text-label-sm text-primary hover:bg-surface-tint font-semibold"
                  >
                    <span>← Semua Grup Kas Saya</span>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Feedback Alert Banner */}
        {feedback && (
          <div
            role="status"
            className={`px-4 py-3 rounded-default border flex items-center justify-between gap-3 font-label text-label-lg ${
              feedback.type === "success"
                ? "bg-success-container border-on-success-container/20 text-on-success-container"
                : "bg-danger-container border-on-danger-container/20 text-on-danger-container"
            }`}
          >
            <span>{feedback.message}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Tutup pesan"
              className="opacity-75 hover:opacity-100 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* 2. TWO-COLUMN MAIN LAYOUT */}
        <main className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* LEFT COLUMN (7/12 cols): Step-by-Step Payment Card */}
          <section
            ref={formSectionRef}
            className="lg:col-span-7 bg-surface rounded-lg border border-outline p-gutter-md sm:p-gutter-lg shadow-[0_12px_32px_-12px_rgba(15,23,42,0.05)] flex flex-col gap-gutter-lg"
          >
            {/* Header */}
            <div className="flex flex-col gap-1.5">
              <h1 className="font-headline text-headline-lg-mobile sm:text-headline-md text-on-surface text-balance">
                Kirim Pembayaran
              </h1>
              <p className="font-body text-body-md text-on-surface-variant text-pretty">
                Pilih kategori pembayaran terlebih dahulu agar saldo kas rutin dan cicilan barang otomatis terpisah.
              </p>
            </div>

            {/* Step 1: Category Selection */}
            <div className="flex flex-col gap-gutter-md">
              <label className="font-title text-title-md text-on-surface">
                1. Pilih Kategori Pembayaran (Wajib)
              </label>

              {/* 3 Selectable Radio-Style Visual Cards */}
              <div
                role="radiogroup"
                aria-label="Kategori Pembayaran"
                className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm"
              >
                {(
                  [
                    {
                      id: "Kas Rutin" as JenisProgram,
                      label: "Kas Rutin",
                      icon: (
                        <svg
                          width="20"
                          height="20"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z" />
                          <path d="M2 9v1c0 1.1.9 2 2 2h1" />
                          <path d="M16 11h.01" />
                        </svg>
                      ),
                    },
                    {
                      id: "Barang Pribadi" as JenisProgram,
                      label: "Cicilan Barang Pribadi",
                      icon: (
                        <svg
                          width="20"
                          height="20"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                          <path d="M3 6h18" />
                          <path d="M16 10a4 4 0 0 1-8 0" />
                        </svg>
                      ),
                    },
                    {
                      id: "Kegiatan" as JenisProgram,
                      label: "Kegiatan / Acara",
                      icon: (
                        <svg
                          width="20"
                          height="20"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
                          <line x1="16" x2="16" y1="2" y2="6" />
                          <line x1="8" x2="8" y1="2" y2="6" />
                          <line x1="3" x2="21" y1="10" y2="10" />
                        </svg>
                      ),
                    },
                  ] as const
                ).map((cat) => {
                  const isSelected = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => handleSelectCategory(cat.id)}
                      className={`text-left rounded-md p-gutter-md flex flex-col gap-2 transition-colors cursor-pointer ${
                        isSelected
                          ? "border-2 border-primary bg-surface-tint"
                          : "border border-outline bg-surface hover:border-primary/50"
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span
                          className={`w-9 h-9 rounded-default inline-flex items-center justify-center ${
                            isSelected
                              ? "bg-primary text-on-primary shadow-sm"
                              : "bg-surface-tint text-primary"
                          }`}
                        >
                          {cat.icon}
                        </span>
                        <span
                          className={`w-4 h-4 rounded-full border-2 inline-flex items-center justify-center ${
                            isSelected
                              ? "border-primary bg-primary"
                              : "border-outline"
                          }`}
                        >
                          {isSelected && (
                            <span className="w-1.5 h-1.5 rounded-full bg-on-primary" />
                          )}
                        </span>
                      </div>
                      <span
                        className={`font-title text-title-md ${
                          isSelected
                            ? "text-on-primary-container"
                            : "text-on-surface"
                        }`}
                      >
                        {cat.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Dropdown Fields Below */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="select-program"
                    className="font-label text-label-lg text-on-surface"
                  >
                    Pilih Program
                  </label>
                  <select
                    id="select-program"
                    value={activeProgramId}
                    onChange={(e) => {
                      const nextId = Number(e.target.value);
                      setSelectedProgramId(nextId);
                      const firstTag = tagihanOptions.find(
                        (t) => t.id_program === nextId
                      );
                      setSelectedTagihanId(firstTag?.id_tagihan || 0);
                    }}
                    disabled={filteredPrograms.length === 0}
                    className="w-full rounded-default border border-outline bg-surface px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                  >
                    {filteredPrograms.length === 0 ? (
                      <option value={0}>
                        Belum ada program di kategori ini
                      </option>
                    ) : (
                      filteredPrograms.map((p) => (
                        <option key={p.id_program} value={p.id_program}>
                          {p.nama_program}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="select-periode"
                    className="font-label text-label-lg text-on-surface"
                  >
                    {filteredTagihan.length > 0
                      ? "Pilih Periode Tagihan"
                      : "Nominal Setoran (Rp)"}
                  </label>
                  {filteredTagihan.length > 0 ? (
                    <select
                      id="select-periode"
                      value={activeTagihan?.id_tagihan || 0}
                      onChange={(e) =>
                        setSelectedTagihanId(Number(e.target.value))
                      }
                      className="w-full rounded-default border border-outline bg-surface px-3.5 py-2.5 font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-2 focus:ring-primary/20"
                    >
                      {filteredTagihan.map((t) => (
                        <option key={t.id_tagihan} value={t.id_tagihan}>
                          {t.periode} — {formatRupiah(t.nominal)} •{" "}
                          {t.due_label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="select-periode"
                      type="number"
                      min={1000}
                      value={customNominal}
                      onChange={(e) => setCustomNominal(e.target.value)}
                      placeholder="Masukkan nominal (cth: 25000)"
                      className="w-full rounded-default border border-outline bg-surface px-3.5 py-2.5 font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-2 focus:ring-primary/20"
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Step 2: Payment Method (Segmented Control) */}
            <div className="flex flex-col gap-gutter-md pt-gutter-md border-t border-outline/80">
              <label className="font-title text-title-md text-on-surface">
                2. Pilih Metode Pembayaran
              </label>

              {/* Segmented Control */}
              <div
                role="tablist"
                aria-label="Metode Pembayaran"
                className="grid grid-cols-2 gap-1.5 p-1.5 bg-surface-tint border border-outline rounded-md"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={paymentMethod === "qris"}
                  onClick={() => setPaymentMethod("qris")}
                  className={`rounded-default px-2.5 sm:px-4 py-2.5 font-label text-label-sm sm:text-label-lg inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer ${
                    paymentMethod === "qris"
                      ? "bg-primary text-on-primary shadow-sm"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect width="5" height="5" x="3" y="3" rx="1" />
                    <rect width="5" height="5" x="16" y="3" rx="1" />
                    <rect width="5" height="5" x="3" y="16" rx="1" />
                    <path d="M21 16h-3a2 2 0 0 0-2 2v3" />
                    <path d="M21 21v.01" />
                    <path d="M12 7v3a2 2 0 0 1-2 2H7" />
                  </svg>
                  <span>QRIS Statis Grup</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={paymentMethod === "tunai"}
                  onClick={() => setPaymentMethod("tunai")}
                  className={`rounded-default px-2.5 sm:px-4 py-2.5 font-label text-label-sm sm:text-label-lg inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer ${
                    paymentMethod === "tunai"
                      ? "bg-primary text-on-primary shadow-sm"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect width="20" height="12" x="2" y="6" rx="2" />
                    <circle cx="12" cy="12" r="2" />
                    <path d="M6 12h.01M18 12h.01" />
                  </svg>
                  <span>Tunai (Cash)</span>
                </button>
              </div>

              {/* TAB 1 PANEL: QRIS STATIS GRUP */}
              {paymentMethod === "qris" ? (
                <form
                  onSubmit={handleQrisSubmit}
                  className="flex flex-col gap-gutter-md"
                >
                  {/* Soft Blue Box with Centered Static QRIS Code Card */}
                  <div className="bg-surface-tint border border-primary-container rounded-md p-gutter-md sm:p-gutter-lg flex flex-col items-center text-center gap-gutter-md">
                    <div className="flex flex-wrap items-center justify-between w-full gap-gutter-sm">
                      <span className="font-label text-label-lg text-on-primary-container">
                        QRIS — {group.nama_kelompok} (Bendahara:{" "}
                        {group.nama_bendahara})
                      </span>
                      <span className="bg-[#ECFDF5] text-[#065F46] inline-flex items-center gap-1 rounded-full px-3 py-1 font-label text-label-sm">
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                          aria-hidden="true"
                        >
                          <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm4.7 8.3-5.2 5.2a1 1 0 0 1-1.4 0l-2.3-2.3a1 1 0 1 1 1.4-1.4l1.6 1.6 4.5-4.5a1 1 0 0 1 1.4 1.4Z" />
                        </svg>
                        <span>Biaya Admin Rp0</span>
                      </span>
                    </div>

                    {/* Centered QR Card */}
                    <div className="bg-surface rounded-md border border-outline p-gutter-md shadow-sm flex flex-col items-center gap-gutter-sm">
                      {group.qris_url ? (
                        <img
                          src={group.qris_url}
                          alt={`Kode QRIS Statis ${group.nama_kelompok}`}
                          className="w-44 h-44 object-contain rounded-sm"
                        />
                      ) : (
                        <div className="w-44 h-40 flex flex-col items-center justify-center text-center p-3 bg-surface-tint/50 rounded-sm border border-dashed border-outline">
                          <p className="font-label text-label-sm text-on-surface">
                            QRIS Belum Diunggah
                          </p>
                          <p className="text-xs text-on-surface-variant mt-1">
                            Hubungi Bendahara ({group.nama_bendahara}) untuk mengunggah QRIS grup.
                          </p>
                        </div>
                      )}
                      <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                        Kode Grup: {group.kode_grup}
                      </span>
                    </div>

                    {group.qris_url && (
                      <button
                        type="button"
                        onClick={handleDownloadQris}
                        className="inline-flex items-center justify-center gap-2 rounded-default bg-surface border border-primary text-primary hover:bg-primary-container/50 px-4 py-2 font-label text-label-lg transition-colors cursor-pointer"
                      >
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                          <polyline points="7 10 12 15 17 10" />
                          <line x1="12" x2="12" y1="15" y2="3" />
                        </svg>
                        <span>Unduh QRIS</span>
                      </button>
                    )}
                  </div>

                  {/* Dashed File Upload Dropzone */}
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-md border-2 border-dashed border-primary/40 bg-surface-tint/40 hover:bg-surface-tint/70 p-gutter-md flex flex-col items-center text-center gap-gutter-sm transition-colors cursor-pointer"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <span className="w-10 h-10 rounded-full bg-primary-container text-primary inline-flex items-center justify-center">
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" />
                        <path d="M12 12v9" />
                        <path d="m16 16-4-4-4 4" />
                      </svg>
                    </span>
                    <p className="font-body text-body-md text-on-surface text-balance">
                      Unggah Screenshot Bukti Bayar QRIS — Format JPG/PNG maks. 2 MB
                    </p>

                    {selectedFile && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-2 rounded-full bg-surface border border-primary-container px-3.5 py-1.5 shadow-sm"
                      >
                        <svg
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="text-primary"
                          aria-hidden="true"
                        >
                          <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                          <circle cx="9" cy="9" r="2" />
                          <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                        </svg>
                        <span className="font-label text-label-sm text-on-surface max-w-[200px] truncate">
                          {selectedFile.name}
                        </span>
                        <button
                          type="button"
                          onClick={handleRemoveFile}
                          aria-label={`Hapus file ${selectedFile.name}`}
                          className="text-on-surface-variant hover:text-on-surface inline-flex items-center justify-center rounded-full cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Optional Notes Input */}
                  <input
                    type="text"
                    value={catatanQris}
                    onChange={(e) => setCatatanQris(e.target.value)}
                    placeholder="Catatan tambahan (opsional)..."
                    aria-label="Catatan tambahan"
                    className="w-full rounded-default border border-outline bg-surface px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/80 focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />

                  {/* Primary Full-Width Royal Blue CTA */}
                  <button
                    type="submit"
                    disabled={submitting || !activeProgramId}
                    className="w-full inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary hover:bg-primary-deep rounded-default px-gutter-md sm:px-gutter-lg py-3 transition-colors shadow-sm disabled:opacity-60 cursor-pointer"
                  >
                    <svg
                      width="17"
                      height="17"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m22 2-7 20-4-9-9-4Z" />
                      <path d="M22 2 11 13" />
                    </svg>
                    <span className="font-label text-label-sm sm:text-label-lg">
                      {submitting
                        ? "Mengirim Bukti..."
                        : "Kirim Bukti untuk Verifikasi Admin"}
                    </span>
                  </button>
                </form>
              ) : (
                /* TAB 2 PANEL: TUNAI (CASH) */
                <form
                  onSubmit={handleCashSubmit}
                  className="flex flex-col gap-gutter-md"
                >
                  <div className="bg-surface-tint border border-primary-container rounded-md p-gutter-md flex flex-col gap-gutter-sm">
                    <div className="flex items-center gap-2 text-on-primary-container">
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="text-primary"
                        aria-hidden="true"
                      >
                        <path d="m11 17 2 2a1 1 0 1 0 3-3" />
                        <path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4" />
                        <path d="m21 3 1 11h-2" />
                        <path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3" />
                        <path d="M3 4h8" />
                      </svg>
                      <span className="font-title text-title-md">
                        Setoran Tunai Langsung ke Bendahara
                      </span>
                    </div>
                    <p className="font-body text-body-md text-on-surface-variant">
                      Serahkan uang pas sebesar{" "}
                      <strong className="text-on-surface tabular-nums">
                        {formatRupiah(effectiveNominal)}
                      </strong>{" "}
                      kepada Bendahara ({group.nama_bendahara}) atau Wakil
                      Bendahara, lalu catat pengajuan setoran ini untuk
                      pengecekan 2 Admin (Maker-Checker).
                    </p>
                  </div>

                  <input
                    type="text"
                    value={catatanTunai}
                    onChange={(e) => setCatatanTunai(e.target.value)}
                    placeholder="Catatan tambahan (misal: diserahkan saat jam istirahat)..."
                    aria-label="Catatan setoran tunai"
                    className="w-full rounded-default border border-outline bg-surface px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/80 focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />

                  <button
                    type="submit"
                    disabled={submitting || !activeProgramId}
                    className="w-full inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary hover:bg-primary-deep rounded-default px-gutter-lg py-3 transition-colors shadow-sm disabled:opacity-60 cursor-pointer"
                  >
                    <span className="font-label text-label-lg">
                      {submitting
                        ? "Mengajukan Setoran..."
                        : "Ajukan Konfirmasi Setoran Tunai"}
                    </span>
                  </button>
                </form>
              )}

              {/* Subtle Callout Note at Bottom */}
              <div className="rounded-default bg-surface-tint/70 border border-outline px-gutter-md py-3 flex items-start gap-2.5">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-primary shrink-0 mt-0.5"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 16v-4" />
                  <path d="M12 8h.01" />
                </svg>
                <p className="font-body text-label-sm text-on-surface-variant leading-relaxed">
                  Membayar secara tunai? Pilih tab Tunai (Cash) — setoran tunai akan dicek oleh 2 Admin (Maker-Checker) sebelum status berubah Lunas.
                </p>
              </div>
            </div>
          </section>

          {/* RIGHT COLUMN (5/12 cols): Status Pembayaran Saya */}
          <aside className="lg:col-span-5 bg-surface rounded-lg border border-outline p-gutter-lg shadow-[0_12px_32px_-12px_rgba(15,23,42,0.05)] flex flex-col gap-gutter-md">
            {/* Summary Header */}
            <div className="flex flex-col gap-gutter-sm pb-gutter-md border-b border-outline/80">
              <h2 className="font-headline text-title-lg text-on-surface">
                Status Pembayaran Saya
              </h2>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <span className="bg-[#ECFDF5] text-[#065F46] inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-label text-label-sm tabular-nums">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm4.7 8.3-5.2 5.2a1 1 0 0 1-1.4 0l-2.3-2.3a1 1 0 1 1 1.4-1.4l1.6 1.6 4.5-4.5a1 1 0 0 1 1.4 1.4Z" />
                  </svg>
                  <span>Lunas: {formatRupiah(summary.total_lunas)}</span>
                </span>

                <span className="bg-[#FFFBEB] text-[#92400E] inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-label text-label-sm tabular-nums">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                  <span>
                    Belum Bayar: {formatRupiah(summary.total_belum_bayar)}
                  </span>
                </span>
              </div>
            </div>

            {/* Timeline List of Member's Own Submissions */}
            {filteredHistory.length === 0 ? (
              <div className="py-8 px-4 text-center rounded-md border border-dashed border-outline bg-surface-tint/30 flex flex-col items-center gap-2">
                <p className="font-title text-title-md text-on-surface">
                  Belum Ada Riwayat Pembayaran
                </p>
                <p className="font-body text-body-md text-on-surface-variant">
                  Setoran QRIS atau Tunai yang Anda kirim di grup ini akan tampil beserta status verifikasinya di sini.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-gutter-md">
                {filteredHistory.map((item) => {
                  const isLunas = item.status_verifikasi === "Disetujui";
                  const isDitolak = item.status_verifikasi === "Ditolak";

                  return (
                    <article
                      key={item.id_transaksi}
                      className="rounded-md border border-outline bg-surface p-gutter-md flex flex-col gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-col gap-0.5">
                          <h3 className="font-title text-title-md text-on-surface tabular-nums">
                            {item.judul} • {formatRupiah(item.nominal)}
                          </h3>
                          <span className="font-body text-label-sm text-on-surface-variant">
                            {item.tanggal_label} •{" "}
                            {item.file_name ||
                              (item.mode_pembayaran === "QRIS"
                                ? "QRIS Statis Grup"
                                : item.mode_pembayaran)}
                          </span>
                        </div>

                        {isLunas ? (
                          <span className="bg-[#ECFDF5] text-[#065F46] shrink-0 inline-flex items-center rounded-full px-2.5 py-1 font-label text-label-sm">
                            Lunas
                          </span>
                        ) : isDitolak ? (
                          <span className="bg-[#FEF2F2] text-[#B91C1C] shrink-0 inline-flex items-center rounded-full px-2.5 py-1 font-label text-label-sm">
                            Ditolak
                          </span>
                        ) : (
                          <span className="bg-surface-tint text-primary border border-primary-container shrink-0 inline-flex items-center rounded-full px-2.5 py-1 font-label text-label-sm">
                            {item.status_verifikasi === "Menunggu Co-Admin"
                              ? "Cek 2 Admin (1/2)"
                              : "Menunggu ACC Admin"}
                          </span>
                        )}
                      </div>

                      {isLunas && (
                        <div className="inline-flex items-center gap-1.5 font-label text-label-sm text-primary w-fit">
                          <svg
                            width="15"
                            height="15"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <rect width="20" height="16" x="2" y="4" rx="2" />
                            <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                          </svg>
                          <span>Kuitansi Terkirim ke Email</span>
                        </div>
                      )}

                      {!isLunas && !isDitolak && (
                        <p className="font-body text-label-sm text-on-surface-variant">
                          Sedang dalam antrean verifikasi Bendahara{" "}
                          {group.nama_kelompok}.
                        </p>
                      )}

                      {isDitolak && (
                        <>
                          <div className="bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] rounded-default p-3 flex flex-col gap-1">
                            <p className="font-label text-label-sm leading-snug">
                              Alasan:{" "}
                              {item.catatan_penolakan ||
                                "Foto bukti kurang jelas, mohon unggah ulang"}
                            </p>
                          </div>

                          <div>
                            <button
                              type="button"
                              onClick={() => handleReupload(item)}
                              className="inline-flex items-center justify-center gap-1.5 rounded-default bg-primary text-on-primary hover:bg-primary-deep px-3.5 py-2 font-label text-label-sm transition-colors shadow-sm cursor-pointer"
                            >
                              <svg
                                width="15"
                                height="15"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                                <polyline points="14 2 14 8 20 8" />
                                <path d="M12 12v6" />
                                <path d="m15 15-3-3-3 3" />
                              </svg>
                              <span>Unggah Ulang Bukti</span>
                            </button>
                          </div>
                        </>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </aside>
        </main>
      </div>
    </div>
  );
}
