"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  approvePayment,
  createProgramKas,
  exportGroupReport,
  recordCashPayment,
  rejectPayment,
  submitPaymentProof,
  uploadGroupQris,
} from "@/app/dashboard/grup/[id]/actions";
import type { Database } from "@/types/database.types";

type JenisKelompok = Database["public"]["Enums"]["jenis_kelompok_enum"];
type Jabatan = Database["public"]["Enums"]["jabatan_enum"];
type JenisProgram = Database["public"]["Enums"]["jenis_program_enum"];
type StatusProgram = Database["public"]["Enums"]["status_program_enum"];
type ModePembayaran = Database["public"]["Enums"]["mode_pembayaran_enum"];

export interface GroupSwitcherItem {
  id_kelompok: number;
  nama_kelompok: string;
  jenis_kelompok: JenisKelompok;
  inisial: string;
  jabatan: Jabatan;
}

export interface GroupMemberItem {
  id_keanggotaan: number;
  id_pengguna: string;
  nama_lengkap: string;
  inisial: string;
  jabatan: Jabatan;
  nim: string | null;
  no_hp: string | null;
}

export interface GroupProgramSummary {
  id_program: number;
  nama_program: string;
  jenis_program: JenisProgram;
  status_program: StatusProgram;
  target_dana: number;
  saldo: number;
}

export interface BillingPeriodItem {
  key: string;
  id_program: number;
  nama_program: string;
  jenis_program: JenisProgram;
  periode: string;
  nominal: number;
  tanggal_jatuh_tempo: string;
  month_index: number;
  year: number;
  total_anggota: number;
  lunas_count: number;
  badge_status: string;
  status_tone: "emerald" | "amber" | "blue" | "neutral";
  unpaid_members: GroupMemberItem[];
  user_tagihan_id: number | null;
  user_tagihan_status: string | null;
}

export interface PendingVerificationItem {
  id_transaksi: number;
  nama_pengaju: string;
  inisial_pengaju: string;
  nama_program: string;
  keterangan: string;
  mode_pembayaran: ModePembayaran;
  method_label: string;
  status_verifikasi: string;
  nominal: number;
  waktu_relatif: string;
  bukti_url: string | null;
}

interface GroupDashboardViewProps {
  group: {
    id_kelompok: number;
    nama_kelompok: string;
    jenis_kelompok: JenisKelompok;
    kode_grup: string;
    deskripsi: string | null;
    qris_url: string | null;
    inisial: string;
  };
  currentUser: {
    id_pengguna: string;
    nama_lengkap: string;
    nama_depan: string;
    jabatan: Jabatan;
  };
  switcherGroups: GroupSwitcherItem[];
  members: GroupMemberItem[];
  programs: GroupProgramSummary[];
  billingPeriods: BillingPeriodItem[];
  pendingVerifications: PendingVerificationItem[];
  unreadNotifCount: number;
  initialMonth: number;
  initialYear: number;
}

const BULAN_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

type ProgramFilterType = "Semua" | "Kas Rutin" | "Barang Pribadi" | "Kegiatan";

function formatRupiah(nominal: number): string {
  return (
    "Rp " +
    new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 0,
    }).format(nominal)
  );
}

export default function GroupDashboardView({
  group,
  currentUser,
  switcherGroups,
  members,
  programs,
  billingPeriods,
  pendingVerifications,
  unreadNotifCount,
  initialMonth,
  initialYear,
}: GroupDashboardViewProps) {
  const isAdmin =
    currentUser.jabatan === "Admin Utama" ||
    currentUser.jabatan === "Co-Admin";

  // Topbar & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [quickCommand, setQuickCommand] = useState("");
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Toast / Feedback Banner
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Matriks Jadwal Tagihan & Cicilan
  const [selectedMonth, setSelectedMonth] = useState(initialMonth);
  const [selectedYear, setSelectedYear] = useState(initialYear);
  const [programFilter, setProgramFilter] = useState<ProgramFilterType>("Semua");
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string | null>(
    billingPeriods[0]?.key || null
  );

  // Panel Verifikasi Split
  const [selectedTrxId, setSelectedTrxId] = useState<number | null>(
    pendingVerifications[0]?.id_transaksi || null
  );
  const [verifyingAction, setVerifyingAction] = useState(false);
  const [zoomedBuktiUrl, setZoomedBuktiUrl] = useState<string | null>(null);

  // Modals
  const [isQrisModalOpen, setIsQrisModalOpen] = useState(false);
  const [isProgramModalOpen, setIsProgramModalOpen] = useState(false);
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [isCashModalOpen, setIsCashModalOpen] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  // State Form Bayar / Unggah Bukti
  const [payProgramId, setPayProgramId] = useState<number>(
    programs[0]?.id_program || 0
  );
  const [payTagihanId, setPayTagihanId] = useState<number>(0);
  const [payNominal, setPayNominal] = useState<string>("");

  // Hitung 2 KPI saldo utama untuk Hero Banner
  const kpiCards = useMemo(() => {
    const kasRutinPrograms = programs.filter(
      (p) => p.jenis_program === "Kas Rutin"
    );
    const cicilanPrograms = programs.filter(
      (p) => p.jenis_program === "Barang Pribadi" || p.jenis_program === "Kegiatan"
    );

    const saldoKasRutin = kasRutinPrograms.reduce((acc, p) => acc + p.saldo, 0);
    const saldoCicilan = cicilanPrograms.reduce((acc, p) => acc + p.saldo, 0);
    const labelCicilan =
      cicilanPrograms.length === 1
        ? `Saldo ${cicilanPrograms[0].nama_program}`
        : "Saldo Cicilan & Kegiatan";

    return {
      saldoKasRutin,
      labelKasRutin:
        kasRutinPrograms.length === 1
          ? `Saldo ${kasRutinPrograms[0].nama_program}`
          : "Saldo Kas Rutin",
      saldoCicilan,
      labelCicilan,
    };
  }, [programs]);

  // Filter Matriks Jadwal Tagihan berdasarkan bulan, kategori program, dan search
  const filteredPeriods = useMemo(() => {
    const q = (searchQuery || quickCommand).toLowerCase().trim();
    const byMonthAndCat = billingPeriods.filter((item) => {
      const matchMonth =
        item.month_index === selectedMonth && item.year === selectedYear;
      const matchCat =
        programFilter === "Semua" || item.jenis_program === programFilter;
      const matchSearch =
        !q ||
        item.nama_program.toLowerCase().includes(q) ||
        item.periode.toLowerCase().includes(q) ||
        item.unpaid_members.some((m) =>
          m.nama_lengkap.toLowerCase().includes(q)
        );
      return matchMonth && matchCat && matchSearch;
    });

    // Jika bulan terpilih kosong tetapi grup memiliki tagihan di bulan lain, tetap tampilkan agar tidak kosong saat pertama buka jika tidak ada filter search
    return byMonthAndCat;
  }, [
    billingPeriods,
    selectedMonth,
    selectedYear,
    programFilter,
    searchQuery,
    quickCommand,
  ]);

  const activePeriod = useMemo(() => {
    if (filteredPeriods.length === 0) return null;
    return (
      filteredPeriods.find((p) => p.key === selectedPeriodKey) ||
      filteredPeriods[0]
    );
  }, [filteredPeriods, selectedPeriodKey]);

  const selectedVerification = useMemo(() => {
    if (pendingVerifications.length === 0) return null;
    return (
      pendingVerifications.find((v) => v.id_transaksi === selectedTrxId) ||
      pendingVerifications[0]
    );
  }, [pendingVerifications, selectedTrxId]);

  // Navigasi Bulan (< Bulan Tahun >)
  const handlePrevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  // Salin Kode Grup
  const handleCopyCode = () => {
    navigator.clipboard.writeText(group.kode_grup);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // Buka WhatsApp Ingatkan Penunggak
  const handleRemindWa = (period: BillingPeriodItem) => {
    const targetMember = period.unpaid_members.find((m) => m.no_hp);
    const cleanPhone = targetMember?.no_hp
      ? targetMember.no_hp.replace(/\D/g, "")
      : "";
    const daftarNama = period.unpaid_members
      .slice(0, 5)
      .map((m) => m.nama_lengkap)
      .join(", ");
    const pesan = `Halo teman-teman ${group.nama_kelompok}, pengingat tagihan *${period.nama_program} (${period.periode})* sebesar *${formatRupiah(period.nominal)}* (jatuh tempo ${period.tanggal_jatuh_tempo}). Mohon segera melakukan pembayaran dan unggah bukti di DGrup. Terima kasih!${
      daftarNama ? `\nBelum lunas: ${daftarNama}` : ""
    }`;

    const waUrl = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(pesan)}`
      : `https://wa.me/?text=${encodeURIComponent(pesan)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  // Buka Modal Bayar / Unggah Bukti dari Tagihan Terpilih
  const handleOpenPayModal = (period?: BillingPeriodItem | null) => {
    if (period) {
      setPayProgramId(period.id_program);
      setPayTagihanId(period.user_tagihan_id || 0);
      setPayNominal(String(period.nominal));
    } else {
      setPayProgramId(programs[0]?.id_program || 0);
      setPayTagihanId(0);
      setPayNominal("");
    }
    setIsPayModalOpen(true);
  };

  // Handler Ekspor .xlsx / .csv
  const handleExportReport = async () => {
    setExporting(true);
    setFeedback(null);
    try {
      const res = await exportGroupReport(group.id_kelompok);
      if (!res.success || !res.csvContent) {
        setFeedback({ type: "error", message: res.message });
        return;
      }
      const blob = new Blob([res.csvContent], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.fileName || `laporan-kas-${group.kode_grup}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setFeedback({ type: "success", message: res.message });
    } catch {
      setFeedback({
        type: "error",
        message: "Gagal mengekspor laporan kas.",
      });
    } finally {
      setExporting(false);
    }
  };

  // Handler ACC / Tolak Pembayaran
  const handleApprove = async (idTransaksi: number) => {
    setVerifyingAction(true);
    setFeedback(null);
    try {
      const res = await approvePayment(group.id_kelompok, idTransaksi);
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });
    } finally {
      setVerifyingAction(false);
    }
  };

  const handleReject = async (idTransaksi: number) => {
    setVerifyingAction(true);
    setFeedback(null);
    try {
      const res = await rejectPayment(group.id_kelompok, idTransaksi);
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });
    } finally {
      setVerifyingAction(false);
    }
  };

  // Handler Submit Modal Forms
  const handleProgramSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalLoading(true);
    setFeedback(null);
    try {
      const formData = new FormData(e.currentTarget);
      const res = await createProgramKas(group.id_kelompok, formData);
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });
      if (res.success) setIsProgramModalOpen(false);
    } finally {
      setModalLoading(false);
    }
  };

  const handleQrisUploadSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    setModalLoading(true);
    setFeedback(null);
    try {
      const formData = new FormData(e.currentTarget);
      const res = await uploadGroupQris(group.id_kelompok, formData);
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });
      if (res.success) setIsQrisModalOpen(false);
    } finally {
      setModalLoading(false);
    }
  };

  const handlePaySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalLoading(true);
    setFeedback(null);
    try {
      const formData = new FormData(e.currentTarget);
      const res = await submitPaymentProof(group.id_kelompok, formData);
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });
      if (res.success) setIsPayModalOpen(false);
    } finally {
      setModalLoading(false);
    }
  };

  const handleCashSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalLoading(true);
    setFeedback(null);
    try {
      const formData = new FormData(e.currentTarget);
      const res = await recordCashPayment(group.id_kelompok, formData);
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });
      if (res.success) setIsCashModalOpen(false);
    } finally {
      setModalLoading(false);
    }
  };

  const visibleHeroMembers = members.slice(0, 2);
  const extraHeroMembers = Math.max(0, members.length - visibleHeroMembers.length);

  return (
    <div className="bg-[#F8FAFC] text-on-surface font-body antialiased min-h-screen p-gutter-sm sm:p-gutter-lg">
      {/* Rounded White App Shell (max-w-[1280px]) */}
      <div className="max-w-[1280px] mx-auto bg-surface rounded-xl border border-outline/80 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.06)] p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-lg">
        {/* 1. TOP NAVIGATION BAR */}
        <header className="flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-md border-b border-outline/80">
          {/* Left: DGrup blue icon + bold wordmark -> link ke /dashboard */}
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

          {/* Center Horizontal Pill Navigation */}
          <nav
            aria-label="Menu Dashboard"
            className="hidden xl:flex items-center gap-1 bg-surface-tint/70 border border-outline/70 rounded-full px-2 py-1.5"
          >
            <a
              href="#hero-grup"
              className="inline-flex items-center gap-1.5 rounded-full bg-surface text-primary px-3 py-1.5 shadow-sm font-label text-label-sm"
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M12 3 3 10v11h6v-6h6v6h6V10l-9-7z" />
              </svg>
              <span>Beranda</span>
            </a>

            <Link
              href={`/dashboard/grup/${group.id_kelompok}/program`}
              className="inline-flex items-center gap-1.5 rounded-full text-on-surface-variant hover:text-on-surface px-3 py-1.5 font-label text-label-sm transition-colors"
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
                <path d="m7.5 4.27 9 5.15" />
                <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                <path d="m3.3 7 8.7 5 8.7-5" />
                <path d="M12 22V12" />
              </svg>
              <span>Program &amp; Cicilan</span>
            </Link>

            <Link
              href={`/dashboard/grup/${group.id_kelompok}/transaksi`}
              className="inline-flex items-center gap-1.5 rounded-full text-on-surface-variant hover:text-on-surface px-3 py-1.5 font-label text-label-sm transition-colors"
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
                <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
                <path d="M8 7h8" />
                <path d="M8 11h8" />
                <path d="M8 15h5" />
              </svg>
              <span>Transaksi</span>
            </Link>

            <Link
              href={`/dashboard/grup/${group.id_kelompok}/verifikasi`}
              className="inline-flex items-center gap-1.5 rounded-full text-on-surface-variant hover:text-on-surface px-3 py-1.5 font-label text-label-sm transition-colors"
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
              {pendingVerifications.length > 0 && (
                <span className="w-5 h-5 rounded-full bg-primary text-on-primary inline-flex items-center justify-center font-label text-label-sm tabular-nums">
                  {pendingVerifications.length}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={handleExportReport}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-full text-on-surface-variant hover:text-on-surface px-3 py-1.5 font-label text-label-sm transition-colors cursor-pointer"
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
                <rect width="18" height="18" x="3" y="3" rx="2" />
                <path d="M3 9h18" />
                <path d="M3 15h18" />
                <path d="M9 3v18" />
              </svg>
              <span>Laporan .xlsx</span>
            </button>

            <Link
              href={`/dashboard/grup/${group.id_kelompok}/anggota`}
              className="inline-flex items-center gap-1.5 rounded-full text-on-surface-variant hover:text-on-surface px-3 py-1.5 font-label text-label-sm transition-colors"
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
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
              <span>Anggota ({members.length})</span>
            </Link>
          </nav>

          {/* Right: Pill Search Bar, Notification Bell, and Group Switcher Dropdown */}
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
                placeholder="Cari anggota atau tagihan..."
                aria-label="Cari anggota atau tagihan"
                className="w-full border-0 bg-transparent p-0 font-body text-label-sm text-on-surface placeholder:text-on-surface-variant/80 focus:ring-0 focus:outline-none"
              />
            </div>

            <Link
              href={`/dashboard/grup/${group.id_kelompok}/notifikasi`}
              aria-label="Notifikasi"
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

            {/* Dropdown Group Switcher */}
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
                      href={`/dashboard/grup/${g.id_kelompok}`}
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
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m15 18-6-6 6-6" />
                    </svg>
                    <span>Semua Grup Kas Saya</span>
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
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>
        )}

        {/* 2. TWO-COLUMN ASYMMETRIC BENTO GRID (Left 7 cols, Right 5 cols) */}
        <main className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* LEFT COLUMN (7 of 12 cols) */}
          <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
            {/* LEFT COLUMN TOP — Active Group Hero Banner Card */}
            <section
              id="hero-grup"
              style={{
                background:
                  "linear-gradient(125deg, #DBEAFE 0%, #2563EB 52%, #1D4ED8 100%)",
              }}
              className="rounded-md p-gutter-lg relative overflow-hidden flex flex-col justify-between gap-gutter-lg shadow-sm"
            >
              {/* Decorative geometric arcs */}
              <div
                className="absolute -right-12 -bottom-12 w-56 h-56 rounded-full border border-surface/20 pointer-events-none"
                aria-hidden="true"
              />
              <div
                className="absolute right-24 -top-10 w-32 h-32 rounded-full bg-surface/10 pointer-events-none"
                aria-hidden="true"
              />

              {/* Top-right floating elements: member avatars + QRIS Grup + Salin Kode */}
              <div className="relative z-10 flex flex-wrap items-center justify-end gap-gutter-sm">
                <div className="inline-flex items-center gap-1.5 bg-surface/95 rounded-full px-2.5 py-1 shadow-sm">
                  {visibleHeroMembers.map((m, idx) => (
                    <span
                      key={m.id_pengguna}
                      title={m.nama_lengkap}
                      className={`w-6 h-6 rounded-full inline-flex items-center justify-center font-label text-label-sm ${
                        idx === 0
                          ? "bg-primary-container text-on-primary-container"
                          : "bg-primary text-on-primary"
                      }`}
                    >
                      {m.inisial}
                    </span>
                  ))}
                  {extraHeroMembers > 0 && (
                    <span className="font-label text-label-sm text-on-surface tabular-nums px-1">
                      +{extraHeroMembers}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setIsQrisModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-surface text-on-surface hover:bg-surface-tint px-3 py-1.5 shadow-sm font-label text-label-sm transition-colors cursor-pointer"
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-primary"
                    aria-hidden="true"
                  >
                    <rect width="5" height="5" x="3" y="3" rx="1" />
                    <rect width="5" height="5" x="16" y="3" rx="1" />
                    <rect width="5" height="5" x="3" y="16" rx="1" />
                    <path d="M21 16h-3a2 2 0 0 0-2 2v3" />
                    <path d="M21 21v.01" />
                    <path d="M12 7v3a2 2 0 0 1-2 2H7" />
                    <path d="M3 12h.01" />
                    <path d="M12 3h.01" />
                    <path d="M12 16v.01" />
                    <path d="M16 12h1" />
                    <path d="M21 12v.01" />
                    <path d="M12 21v-1" />
                  </svg>
                  <span>QRIS Grup</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1.5 rounded-full bg-surface text-on-surface hover:bg-surface-tint px-3 py-1.5 shadow-sm font-label text-label-sm transition-colors cursor-pointer"
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-primary"
                    aria-hidden="true"
                  >
                    {copiedCode ? (
                      <path d="M20 6 9 17l-5-5" />
                    ) : (
                      <>
                        <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                        <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                      </>
                    )}
                  </svg>
                  <span>
                    {copiedCode ? `Tersalin (${group.kode_grup})` : "Salin Kode"}
                  </span>
                </button>
              </div>

              {/* Left floating white card inside banner */}
              <div className="relative z-10 bg-surface rounded-md p-5 shadow-[0_20px_40px_-15px_rgba(15,23,42,0.16)] max-w-xl flex flex-col gap-gutter-md">
                <div>
                  <h1 className="font-headline text-headline-md text-on-surface">
                    {group.nama_kelompok}
                  </h1>
                  <p className="font-label text-label-sm text-on-surface-variant text-balance">
                    Kas {group.jenis_kelompok} • Periode Aktif:{" "}
                    {BULAN_ID[selectedMonth]} {selectedYear}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  {/* KPI 1: Saldo Kas Rutin */}
                  <div className="bg-surface-tint border border-primary-container rounded-default p-3 flex flex-col gap-1">
                    <span className="inline-flex items-center self-start rounded-full bg-primary text-on-primary px-2 py-0.5 font-label text-label-sm">
                      {kpiCards.labelKasRutin}
                    </span>
                    <p className="font-headline text-title-lg text-on-surface tabular-nums pt-0.5">
                      {formatRupiah(kpiCards.saldoKasRutin)}
                    </p>
                  </div>

                  {/* KPI 2: Saldo Cicilan Barang / Kegiatan */}
                  <div className="bg-surface-tint border border-primary-container rounded-default p-3 flex flex-col gap-1">
                    <span className="inline-flex items-center self-start rounded-full bg-primary-container text-on-primary-container px-2 py-0.5 font-label text-label-sm">
                      {kpiCards.labelCicilan}
                    </span>
                    <p className="font-headline text-title-lg text-on-surface tabular-nums pt-0.5">
                      {formatRupiah(kpiCards.saldoCicilan)}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* LEFT COLUMN BOTTOM — Matriks Jadwal Tagihan & Cicilan */}
            <section
              id="jadwal-tagihan"
              className="bg-surface border border-outline/80 rounded-md p-gutter-lg flex flex-col gap-gutter-md"
            >
              {/* Header row + Month Picker */}
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <h2 className="font-title text-title-lg text-on-surface">
                  Jadwal Tagihan &amp; Cicilan
                </h2>

                <div className="inline-flex items-center gap-1 bg-surface-tint border border-outline rounded-full px-3 py-1">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    aria-label="Bulan sebelumnya"
                    className="text-on-surface-variant hover:text-primary font-label text-label-sm px-1 cursor-pointer"
                  >
                    &lt;
                  </button>
                  <span className="font-label text-label-sm text-on-surface px-1.5 min-w-[116px] text-center">
                    {BULAN_ID[selectedMonth]} {selectedYear}
                  </span>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    aria-label="Bulan berikutnya"
                    className="text-on-surface-variant hover:text-primary font-label text-label-sm px-1 cursor-pointer"
                  >
                    &gt;
                  </button>
                </div>
              </div>

              {/* Compact filter pills */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: "Semua" as ProgramFilterType, label: "Semua" },
                    { id: "Kas Rutin" as ProgramFilterType, label: "Kas Rutin" },
                    {
                      id: "Barang Pribadi" as ProgramFilterType,
                      label: "Cicilan Barang",
                    },
                    { id: "Kegiatan" as ProgramFilterType, label: "Kegiatan" },
                  ] as const
                ).map((pill) => {
                  const active = programFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setProgramFilter(pill.id)}
                      className={`rounded-full px-3 py-1 font-label text-label-sm transition-colors cursor-pointer ${
                        active
                          ? "bg-primary text-on-primary"
                          : "bg-surface-tint text-on-surface-variant hover:text-primary"
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              {/* Horizontal 5-Column Period Grid atau Empty State */}
              {filteredPeriods.length === 0 ? (
                <div className="rounded-md border border-dashed border-outline bg-surface-tint/40 p-8 text-center flex flex-col items-center gap-2">
                  <p className="font-title text-title-md text-on-surface">
                    Belum Ada Jadwal Tagihan di {BULAN_ID[selectedMonth]}{" "}
                    {selectedYear}
                  </p>
                  <p className="font-body text-body-md text-on-surface-variant max-w-md">
                    {isAdmin
                      ? "Tambahkan program kas baru beserta nominal tagihannya agar jadwal iuran otomatis muncul di sini."
                      : "Belum ada tagihan kas rutin atau cicilan yang dijadwalkan untuk bulan ini."}
                  </p>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setIsProgramModalOpen(true)}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-default bg-primary text-on-primary hover:bg-primary-deep px-4 py-2 font-label text-label-lg shadow-xs transition-colors cursor-pointer"
                    >
                      + Program Kas
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-stretch pt-1">
                    {filteredPeriods.slice(0, 5).map((item) => {
                      const isSelected = activePeriod?.key === item.key;
                      const cardToneClass = isSelected
                        ? "bg-primary-container/50 border-2 border-primary"
                        : item.status_tone === "emerald"
                        ? "bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46]"
                        : item.status_tone === "blue"
                        ? "bg-surface-tint border border-primary-container"
                        : "bg-surface-tint/50 border border-outline";

                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setSelectedPeriodKey(item.key)}
                          className={`text-left rounded-default p-2.5 flex flex-col justify-between gap-2 transition-all cursor-pointer ${cardToneClass}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`font-label text-label-sm truncate ${
                                isSelected || item.status_tone === "blue"
                                  ? "text-primary"
                                  : item.status_tone === "emerald"
                                  ? "text-[#065F46]"
                                  : "text-on-surface-variant"
                              }`}
                            >
                              {item.periode}
                            </span>
                            {isSelected && (
                              <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                            )}
                          </div>

                          <div className="flex flex-col gap-1">
                            <p className="font-label text-label-sm text-on-surface truncate">
                              {item.nama_program}
                            </p>
                            {item.status_tone === "emerald" ? (
                              <span className="inline-flex self-start rounded-full bg-[#ECFDF5] text-[#065F46] px-2 py-0.5 font-label text-[11px]">
                                Tercapai
                              </span>
                            ) : item.status_tone === "amber" ? (
                              <span className="inline-flex self-start rounded-full bg-[#FFFBEB] text-[#92400E] px-2 py-0.5 font-label text-[11px]">
                                {item.badge_status}
                              </span>
                            ) : (
                              <p className="font-label text-[11px] text-primary tabular-nums">
                                {item.lunas_count}/{item.total_anggota} Lunas
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Prominent Elevated Floating Detail Card untuk Periode Terpilih */}
                  {activePeriod && (
                    <div className="bg-surface border border-primary/30 rounded-md p-gutter-md shadow-[0_20px_40px_-15px_rgba(37,99,235,0.16)] flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-title text-title-md text-on-surface">
                            {activePeriod.nama_program} {activePeriod.periode}
                          </h3>
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 font-label text-label-sm ${
                              activePeriod.status_tone === "emerald"
                                ? "bg-[#ECFDF5] text-[#065F46]"
                                : "bg-[#FFFBEB] text-[#92400E]"
                            }`}
                          >
                            {activePeriod.badge_status}
                          </span>
                        </div>
                        <p className="font-body text-body-md text-on-surface-variant tabular-nums">
                          Jatuh Tempo: {activePeriod.tanggal_jatuh_tempo} •{" "}
                          {formatRupiah(activePeriod.nominal)}
                        </p>

                        {/* Avatar Penunggak / Anggota Belum Bayar */}
                        <div className="flex items-center gap-1.5 pt-1">
                          {activePeriod.unpaid_members.length === 0 ? (
                            <span className="font-label text-label-sm text-on-success-container">
                              Semua anggota sudah lunas!
                            </span>
                          ) : (
                            <>
                              {activePeriod.unpaid_members
                                .slice(0, 3)
                                .map((mem, idx) => (
                                  <span
                                    key={mem.id_pengguna}
                                    title={mem.nama_lengkap}
                                    className={`w-6 h-6 rounded-full inline-flex items-center justify-center font-label text-[11px] ${
                                      idx === 0
                                        ? "bg-primary-container text-on-primary-container"
                                        : idx === 1
                                        ? "bg-surface-tint text-on-primary-container"
                                        : "bg-primary text-on-primary"
                                    }`}
                                  >
                                    {mem.inisial}
                                  </span>
                                ))}
                              <span className="font-label text-label-sm text-on-surface-variant pl-1 tabular-nums">
                                {activePeriod.unpaid_members.length} belum bayar
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
                        {activePeriod.unpaid_members.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleRemindWa(activePeriod)}
                            className="inline-flex items-center gap-1.5 rounded-default bg-surface-tint text-primary border border-primary-container hover:bg-primary-container px-3.5 py-2 font-label text-label-lg transition-colors cursor-pointer"
                          >
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
                            </svg>
                            <span>Ingatkan WA</span>
                          </button>
                        )}

                        <Link
                          href={`/dashboard/grup/${group.id_kelompok}/bayar`}
                          className="inline-flex items-center gap-1.5 rounded-default bg-primary text-on-primary hover:bg-primary-deep px-4 py-2 font-label text-label-lg transition-colors shadow-sm"
                        >
                          <span>Bayar / Unggah Bukti</span>
                        </Link>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>

          {/* RIGHT COLUMN (5 of 12 cols) */}
          <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
            {/* RIGHT COLUMN TOP — Greeting & Quick Action Card */}
            <section className="bg-surface border border-outline/80 rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
              <div className="text-center flex flex-col gap-1">
                <h2 className="font-headline text-headline-md text-on-surface">
                  Halo, {currentUser.nama_depan} 👋
                </h2>
                <p className="font-body text-body-md text-on-surface-variant text-pretty">
                  {currentUser.jabatan} • Pantau kas grup tetap rapi dan transparan.
                </p>
              </div>

              {/* Rounded quick-action command input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSearchQuery(quickCommand);
                }}
                className="flex items-center gap-2 bg-surface-tint/70 border border-outline rounded-full p-1.5 pl-4 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20"
              >
                <input
                  type="text"
                  value={quickCommand}
                  onChange={(e) => setQuickCommand(e.target.value)}
                  placeholder="Cari penunggak atau tagihan..."
                  aria-label="Cari penunggak atau catat cepat"
                  className="w-full border-0 bg-transparent p-0 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/80 focus:ring-0 focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Jalankan aksi cepat"
                  className="w-9 h-9 rounded-full bg-primary text-on-primary hover:bg-primary-deep inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <svg
                    width="16"
                    height="16"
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
                </button>
              </form>

              {/* 4 Compact Pill Shortcut Buttons (Aksi admin disembunyikan jika Anggota) */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsProgramModalOpen(true)}
                    className="inline-flex items-center justify-center rounded-full bg-surface-tint text-on-surface border border-outline hover:border-primary/40 px-3 py-1.5 font-label text-label-sm transition-colors cursor-pointer"
                  >
                    + Program Kas
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsQrisModalOpen(true)}
                  className="inline-flex items-center justify-center rounded-full bg-surface-tint text-on-surface border border-outline hover:border-primary/40 px-3 py-1.5 font-label text-label-sm transition-colors cursor-pointer"
                >
                  Lihat QRIS
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsCashModalOpen(true)}
                    className="inline-flex items-center justify-center rounded-full bg-surface-tint text-on-surface border border-outline hover:border-primary/40 px-3 py-1.5 font-label text-label-sm transition-colors cursor-pointer"
                  >
                    Catat Tunai
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleExportReport}
                  disabled={exporting}
                  className="inline-flex items-center justify-center rounded-full bg-surface-tint text-on-surface border border-outline hover:border-primary/40 px-3 py-1.5 font-label text-label-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  {exporting ? "Mengekspor..." : "Ekspor .xlsx"}
                </button>
              </div>
            </section>

            {/* RIGHT COLUMN BOTTOM — Verification & Activity Split Panel */}
            <section
              id="panel-verifikasi"
              className="bg-surface border border-outline/80 rounded-md p-gutter-md shadow-sm"
            >
              {pendingVerifications.length === 0 ? (
                <div className="p-6 text-center flex flex-col items-center gap-2">
                  <span className="w-11 h-11 rounded-full bg-surface-tint text-primary inline-flex items-center justify-center">
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                      <polyline points="22 4 12 14.01 9 11.01" />
                    </svg>
                  </span>
                  <h3 className="font-title text-title-md text-on-surface">
                    Antrean Verifikasi Bersih
                  </h3>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Belum ada pengajuan setoran yang menunggu persetujuan saat ini.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md">
                  {/* Left Sub-Column: Daftar Pengajuan Pembayaran (5 cols) */}
                  <div className="sm:col-span-5 flex flex-col gap-1.5 border-b sm:border-b-0 sm:border-r border-outline/70 pb-3 sm:pb-0 sm:pr-2 max-h-80 overflow-y-auto">
                    {pendingVerifications.map((item, idx) => {
                      const isSelected =
                        selectedVerification?.id_transaksi === item.id_transaksi;
                      return (
                        <button
                          key={item.id_transaksi}
                          type="button"
                          onClick={() => setSelectedTrxId(item.id_transaksi)}
                          className={`w-full text-left flex items-center justify-between gap-2 p-2 rounded-default transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-surface-tint border border-primary-container"
                              : "hover:bg-surface-tint/60 border border-transparent"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-full inline-flex items-center justify-center font-label text-label-sm shrink-0 ${
                                idx % 2 === 0
                                  ? "bg-primary text-on-primary"
                                  : "bg-primary-container text-on-primary-container"
                              }`}
                            >
                              {item.inisial_pengaju}
                            </span>
                            <div className="min-w-0">
                              <p className="font-label text-label-sm text-on-surface truncate">
                                {item.nama_pengaju}
                              </p>
                              <p className="font-label text-[11px] text-on-surface-variant">
                                {item.waktu_relatif}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              item.mode_pembayaran === "Tunai"
                                ? "bg-warning-container"
                                : "bg-primary"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>

                  {/* Right Sub-Column: Pratinjau Pengajuan Terpilih (7 cols) */}
                  {selectedVerification && (
                    <div className="sm:col-span-7 bg-surface-tint/50 rounded-default p-3.5 flex flex-col justify-between gap-gutter-md">
                      <div className="flex flex-col gap-2">
                        <p className="font-title text-title-md text-on-surface">
                          {selectedVerification.nama_pengaju} •{" "}
                          {selectedVerification.nama_program}
                        </p>

                        <span className="inline-flex items-center self-start rounded-full bg-[#FFFBEB] text-[#92400E] px-2.5 py-0.5 font-label text-label-sm">
                          {selectedVerification.method_label}
                        </span>

                        {/* Compact Receipt Preview + Nominal */}
                        <div className="bg-surface border border-outline rounded-default p-3 flex items-center justify-between gap-2 mt-1">
                          <div className="flex items-center gap-2.5">
                            <span className="w-10 h-10 rounded-default bg-surface-tint text-primary inline-flex items-center justify-center shrink-0">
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
                                <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
                                <path d="M8 7h8" />
                                <path d="M8 11h8" />
                              </svg>
                            </span>
                            <div>
                              <p className="font-label text-label-sm text-on-surface-variant">
                                Bukti Setoran
                              </p>
                              <p className="font-headline text-title-lg text-on-surface tabular-nums">
                                {formatRupiah(selectedVerification.nominal)}
                              </p>
                            </div>
                          </div>

                          {selectedVerification.bukti_url && (
                            <button
                              type="button"
                              onClick={() =>
                                setZoomedBuktiUrl(selectedVerification.bukti_url)
                              }
                              title="Perbesar bukti bayar"
                              aria-label="Perbesar bukti bayar"
                              className="w-8 h-8 rounded-full bg-surface-tint hover:bg-primary-container text-primary inline-flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <svg
                                width="16"
                                height="16"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <circle cx="11" cy="11" r="8" />
                                <line x1="21" x2="16.65" y1="21" y2="16.65" />
                                <line x1="11" x2="11" y1="8" y2="14" />
                                <line x1="8" x2="14" y1="11" y2="11" />
                              </svg>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Two Clean Rounded Pill Buttons Side-by-Side (Khusus Admin) */}
                      {isAdmin ? (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={verifyingAction}
                            onClick={() =>
                              handleReject(selectedVerification.id_transaksi)
                            }
                            className="inline-flex items-center justify-center rounded-full bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] px-3.5 py-2 font-label text-label-sm transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            Tolak
                          </button>
                          <button
                            type="button"
                            disabled={verifyingAction}
                            onClick={() =>
                              handleApprove(selectedVerification.id_transaksi)
                            }
                            className="flex-1 inline-flex items-center justify-center rounded-full bg-primary text-on-primary hover:bg-primary-deep px-3 py-2 font-label text-label-sm transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                          >
                            {verifyingAction ? "Memproses..." : "ACC (Setujui)"}
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-on-surface-variant italic">
                          Menunggu verifikasi dari Admin Utama / Co-Admin.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        </main>
      </div>

      {/* ================= MODALS ================= */}

      {/* Modal 1: QRIS Grup (+ Opsi Unggah Khusus Admin) */}
      {isQrisModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-md bg-surface rounded-xl border border-outline shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-surface-tint border-b border-outline flex items-center justify-between">
              <h2 className="font-headline text-title-lg text-on-surface">
                QRIS {group.nama_kelompok}
              </h2>
              <button
                type="button"
                onClick={() => setIsQrisModalOpen(false)}
                aria-label="Tutup"
                className="text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-6 flex flex-col items-center gap-4">
              {group.qris_url ? (
                <img
                  src={group.qris_url}
                  alt={`QRIS Statis ${group.nama_kelompok}`}
                  className="w-64 h-64 object-contain rounded-default border border-outline bg-white p-2"
                />
              ) : (
                <div className="w-64 h-48 rounded-default border-2 border-dashed border-outline bg-surface-tint/50 flex flex-col items-center justify-center text-center p-4">
                  <p className="font-label text-label-lg text-on-surface">
                    Belum Ada QRIS Grup
                  </p>
                  <p className="text-xs text-on-surface-variant mt-1">
                    Admin dapat mengunggah gambar QRIS statis grup di bawah ini.
                  </p>
                </div>
              )}

              {isAdmin && (
                <form
                  onSubmit={handleQrisUploadSubmit}
                  className="w-full pt-4 border-t border-outline flex flex-col gap-3"
                >
                  <label className="font-label text-label-sm text-on-surface">
                    Unggah / Ganti Gambar QRIS (Bucket: qris-grup)
                  </label>
                  <input
                    type="file"
                    name="qris_file"
                    accept="image/*"
                    required
                    className="w-full text-sm text-on-surface-variant file:mr-3 file:py-1.5 file:px-3 file:rounded-default file:border-0 file:bg-surface-tint file:text-primary file:font-semibold"
                  />
                  <button
                    type="submit"
                    disabled={modalLoading}
                    className="w-full py-2.5 rounded-default bg-primary hover:bg-primary-deep text-on-primary font-label text-label-lg disabled:opacity-60 cursor-pointer"
                  >
                    {modalLoading ? "Mengunggah..." : "Simpan Gambar QRIS"}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: + Program Kas Baru (Khusus Admin) */}
      {isProgramModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg bg-surface rounded-xl border border-outline shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-surface-tint border-b border-outline flex items-center justify-between">
              <h2 className="font-headline text-title-lg text-on-surface">
                Tambah Program Kas / Cicilan
              </h2>
              <button
                type="button"
                onClick={() => setIsProgramModalOpen(false)}
                aria-label="Tutup"
                className="text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={handleProgramSubmit}
              className="p-6 flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-lg text-on-surface">
                  Nama Program
                </label>
                <input
                  name="nama_program"
                  type="text"
                  required
                  placeholder="Contoh: Cicilan Jaket Angkatan / Kas Rutin"
                  className="w-full px-3.5 py-2.5 rounded-default border border-outline focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-lg text-on-surface">
                    Jenis Program
                  </label>
                  <select
                    name="jenis_program"
                    className="w-full px-3.5 py-2.5 rounded-default border border-outline bg-surface focus:border-primary focus:outline-none"
                  >
                    <option value="Kas Rutin">Kas Rutin</option>
                    <option value="Barang Pribadi">Cicilan Barang</option>
                    <option value="Kegiatan">Kegiatan</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-lg text-on-surface">
                    Target Dana (Rp)
                  </label>
                  <input
                    name="target_dana"
                    type="number"
                    min={0}
                    defaultValue={0}
                    className="w-full px-3.5 py-2.5 rounded-default border border-outline tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-default bg-surface-tint/60 border border-outline flex flex-col gap-3">
                <p className="font-label text-label-sm text-on-primary-container">
                  Opsional: Buat Tagihan Pertama untuk Semua Anggota Aktif
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    name="periode"
                    type="text"
                    placeholder="Periode (cth: M-1)"
                    className="px-3 py-2 rounded-default border border-outline bg-surface text-sm"
                  />
                  <input
                    name="nominal_tagihan"
                    type="number"
                    min={0}
                    placeholder="Nominal (Rp)"
                    className="px-3 py-2 rounded-default border border-outline bg-surface text-sm tabular-nums"
                  />
                  <input
                    name="tanggal_jatuh_tempo"
                    type="date"
                    className="px-3 py-2 rounded-default border border-outline bg-surface text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsProgramModalOpen(false)}
                  className="px-4 py-2 rounded-default border border-outline font-label text-label-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={modalLoading}
                  className="px-5 py-2 rounded-default bg-primary hover:bg-primary-deep text-on-primary font-label text-label-lg disabled:opacity-60 cursor-pointer"
                >
                  {modalLoading ? "Menyimpan..." : "Simpan Program"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Bayar / Unggah Bukti */}
      {isPayModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-md bg-surface rounded-xl border border-outline shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-surface-tint border-b border-outline flex items-center justify-between">
              <h2 className="font-headline text-title-lg text-on-surface">
                Bayar &amp; Unggah Bukti Setoran
              </h2>
              <button
                type="button"
                onClick={() => setIsPayModalOpen(false)}
                aria-label="Tutup"
                className="text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={handlePaySubmit}
              className="p-6 flex flex-col gap-4"
            >
              <input type="hidden" name="id_tagihan" value={payTagihanId} />
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-lg text-on-surface">
                  Program Kas
                </label>
                <select
                  name="id_program"
                  value={payProgramId}
                  onChange={(e) => setPayProgramId(Number(e.target.value))}
                  required
                  className="w-full px-3.5 py-2.5 rounded-default border border-outline bg-surface"
                >
                  {programs.map((p) => (
                    <option key={p.id_program} value={p.id_program}>
                      {p.nama_program} ({p.jenis_program})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-lg text-on-surface">
                    Nominal (Rp)
                  </label>
                  <input
                    name="nominal"
                    type="number"
                    min={1000}
                    required
                    value={payNominal}
                    onChange={(e) => setPayNominal(e.target.value)}
                    placeholder="25000"
                    className="w-full px-3.5 py-2.5 rounded-default border border-outline tabular-nums"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-lg text-on-surface">
                    Metode
                  </label>
                  <select
                    name="mode_pembayaran"
                    className="w-full px-3.5 py-2.5 rounded-default border border-outline bg-surface"
                  >
                    <option value="QRIS">QRIS Statis</option>
                    <option value="Transfer">Transfer Bank</option>
                    <option value="Tunai">Tunai</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-label-lg text-on-surface">
                  Foto Bukti Pembayaran
                </label>
                <input
                  name="bukti_file"
                  type="file"
                  accept="image/*"
                  className="w-full text-sm text-on-surface-variant file:mr-3 file:py-1.5 file:px-3 file:rounded-default file:border-0 file:bg-surface-tint file:text-primary file:font-semibold"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-label-lg text-on-surface">
                  Catatan (Opsional)
                </label>
                <input
                  name="keterangan"
                  type="text"
                  placeholder="Contoh: Bayar kas minggu ke-2"
                  className="w-full px-3.5 py-2.5 rounded-default border border-outline"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPayModalOpen(false)}
                  className="px-4 py-2 rounded-default border border-outline font-label text-label-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={modalLoading}
                  className="px-5 py-2 rounded-default bg-primary hover:bg-primary-deep text-on-primary font-label text-label-lg disabled:opacity-60 cursor-pointer"
                >
                  {modalLoading ? "Mengirim..." : "Kirim Bukti Setoran"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 4: Catat Tunai (Khusus Admin - Skema Cek 2 Admin) */}
      {isCashModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-md bg-surface rounded-xl border border-outline shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-surface-tint border-b border-outline flex items-center justify-between">
              <h2 className="font-headline text-title-lg text-on-surface">
                Catat Pembayaran Tunai
              </h2>
              <button
                type="button"
                onClick={() => setIsCashModalOpen(false)}
                aria-label="Tutup"
                className="text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={handleCashSubmit}
              className="p-6 flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-lg text-on-surface">
                  Pilih Anggota
                </label>
                <select
                  name="id_pengguna"
                  required
                  className="w-full px-3.5 py-2.5 rounded-default border border-outline bg-surface"
                >
                  {members.map((m) => (
                    <option key={m.id_pengguna} value={m.id_pengguna}>
                      {m.nama_lengkap} {m.nim ? `(${m.nim})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-label-lg text-on-surface">
                  Program Kas
                </label>
                <select
                  name="id_program"
                  required
                  className="w-full px-3.5 py-2.5 rounded-default border border-outline bg-surface"
                >
                  {programs.map((p) => (
                    <option key={p.id_program} value={p.id_program}>
                      {p.nama_program} ({p.jenis_program})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-label-lg text-on-surface">
                  Nominal Tunai (Rp)
                </label>
                <input
                  name="nominal"
                  type="number"
                  min={1000}
                  required
                  placeholder="25000"
                  className="w-full px-3.5 py-2.5 rounded-default border border-outline tabular-nums"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-label-lg text-on-surface">
                  Keterangan
                </label>
                <input
                  name="keterangan"
                  type="text"
                  placeholder="Contoh: Setoran tunai di kelas"
                  className="w-full px-3.5 py-2.5 rounded-default border border-outline"
                />
              </div>

              <p className="text-xs text-on-warning-container bg-warning-container/60 p-2.5 rounded-default">
                Setoran tunai otomatis berstatus <strong>Cek 2 Admin (1/2)</strong> hingga dikonfirmasi admin kedua.
              </p>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsCashModalOpen(false)}
                  className="px-4 py-2 rounded-default border border-outline font-label text-label-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={modalLoading}
                  className="px-5 py-2 rounded-default bg-primary hover:bg-primary-deep text-on-primary font-label text-label-lg disabled:opacity-60 cursor-pointer"
                >
                  {modalLoading ? "Menyimpan..." : "Catat Tunai"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 5: Zoom Pratinjau Bukti Bayar */}
      {zoomedBuktiUrl && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomedBuktiUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/75 backdrop-blur-xs cursor-zoom-out"
        >
          <img
            src={zoomedBuktiUrl}
            alt="Pratinjau Bukti Pembayaran"
            className="max-w-full max-h-[85vh] rounded-md shadow-2xl border-2 border-surface"
          />
        </div>
      )}
    </div>
  );
}
