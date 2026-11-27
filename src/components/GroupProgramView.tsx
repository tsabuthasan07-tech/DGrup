"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  createProgramKas,
  publishBillingTerm,
} from "@/app/dashboard/grup/[id]/program/actions";
import type { Database } from "@/types/database.types";

type JenisKelompok = Database["public"]["Enums"]["jenis_kelompok_enum"];
type Jabatan = Database["public"]["Enums"]["jabatan_enum"];
type JenisProgram = Database["public"]["Enums"]["jenis_program_enum"];
type StatusProgram = Database["public"]["Enums"]["status_program_enum"];

export type MatrixCellStatus =
  | "Lunas"
  | "Verifikasi"
  | "Jatuh Tempo H-1"
  | "Lewat Batas"
  | "Terjadwal";

export interface GroupSwitcherOption {
  id_kelompok: number;
  nama_kelompok: string;
  jenis_kelompok: JenisKelompok;
  inisial: string;
}

export interface ProgramTermColumn {
  periode: string;
  nominal: number;
  tanggal_jatuh_tempo: string;
}

export interface ProgramMatrixMemberRow {
  id_keanggotaan: number;
  id_pengguna: string;
  nama_lengkap: string;
  nim: string | null;
  no_hp: string | null;
  cells: Record<string, MatrixCellStatus>;
  total_bayar: number;
  is_fully_paid: boolean;
}

export interface ProgramWithMatrix {
  id_program: number;
  nama_program: string;
  jenis_program: JenisProgram;
  status_program: StatusProgram;
  target_dana: number;
  terkumpul: number;
  persentase: number;
  tanggal_mulai: string;
  terms: ProgramTermColumn[];
  member_rows: ProgramMatrixMemberRow[];
}

interface GroupProgramViewProps {
  group: {
    id_kelompok: number;
    nama_kelompok: string;
    jenis_kelompok: JenisKelompok;
    kode_grup: string;
    inisial: string;
  };
  currentUserRole: Jabatan;
  switcherGroups: GroupSwitcherOption[];
  programs: ProgramWithMatrix[];
  pendingVerificationCount: number;
  unreadNotifCount: number;
  totalActiveMembers: number;
}

type CategoryFilter = "Semua" | "Kas Rutin" | "Barang Pribadi" | "Kegiatan";
type StatusFilter = "all" | "unpaid" | "paid";

function formatRupiah(nominal: number): string {
  return (
    "Rp " +
    new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 0,
    }).format(nominal)
  );
}

function formatRupiahShort(nominal: number): string {
  if (nominal >= 1000000) {
    const jt = nominal / 1000000;
    return `Rp ${Number.isInteger(jt) ? jt : jt.toFixed(1)}jt`;
  }
  if (nominal >= 1000) {
    return `Rp ${Math.round(nominal / 1000)}rb`;
  }
  return `Rp ${nominal}`;
}

export default function GroupProgramView({
  group,
  currentUserRole,
  switcherGroups,
  programs,
  pendingVerificationCount,
  unreadNotifCount,
  totalActiveMembers,
}: GroupProgramViewProps) {
  const isAdmin =
    currentUserRole === "Admin Utama" || currentUserRole === "Co-Admin";

  // Navigation & Global Search
  const [globalSearch, setGlobalSearch] = useState("");
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);

  // Category Tabs & Selected Program
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("Semua");
  const [selectedProgramId, setSelectedProgramId] = useState<number | null>(
    programs[0]?.id_program || null
  );

  // Matrix Filters
  const [memberSearch, setMemberSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [copiedRecap, setCopiedRecap] = useState(false);

  // Modals & Feedback
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Filter kartu program berdasarkan tab kategori
  const filteredPrograms = useMemo(() => {
    if (categoryFilter === "Semua") return programs;
    return programs.filter((p) => p.jenis_program === categoryFilter);
  }, [programs, categoryFilter]);

  // Program aktif terpilih
  const selectedProgram = useMemo(() => {
    if (filteredPrograms.length === 0) return null;
    return (
      filteredPrograms.find((p) => p.id_program === selectedProgramId) ||
      filteredPrograms[0]
    );
  }, [filteredPrograms, selectedProgramId]);

  // Filter baris anggota di tabel matriks
  const filteredMemberRows = useMemo(() => {
    if (!selectedProgram) return [];
    const q = (memberSearch || globalSearch).toLowerCase().trim();
    return selectedProgram.member_rows.filter((row) => {
      const matchName =
        !q ||
        row.nama_lengkap.toLowerCase().includes(q) ||
        (row.nim && row.nim.toLowerCase().includes(q));
      const matchStatus =
        statusFilter === "all" ||
        (statusFilter === "paid" && row.is_fully_paid) ||
        (statusFilter === "unpaid" && !row.is_fully_paid);
      return matchName && matchStatus;
    });
  }, [selectedProgram, memberSearch, globalSearch, statusFilter]);

  // Salin Rekap Grup WA ke Clipboard
  const handleCopyWaRecap = () => {
    if (!selectedProgram) return;
    const lines: string[] = [
      `*REKAP ${selectedProgram.nama_program.toUpperCase()}*`,
      `Grup: ${group.nama_kelompok}`,
      `Terkumpul: ${formatRupiah(selectedProgram.terkumpul)}${
        selectedProgram.target_dana > 0
          ? ` / ${formatRupiah(selectedProgram.target_dana)} (${selectedProgram.persentase}%)`
          : ""
      }`,
      "",
    ];

    selectedProgram.member_rows.forEach((row, idx) => {
      const statusText = row.is_fully_paid
        ? "Lunas Semua ✅"
        : `Total Bayar ${formatRupiah(row.total_bayar)}`;
      lines.push(`${idx + 1}. ${row.nama_lengkap} — ${statusText}`);
    });

    navigator.clipboard.writeText(lines.join("\n"));
    setCopiedRecap(true);
    setTimeout(() => setCopiedRecap(false), 2200);
  };

  // Buka Link WhatsApp Ingatkan Anggota
  const handleRemindMemberWa = (row: ProgramMatrixMemberRow) => {
    if (!selectedProgram) return;
    const unpaidTerms = selectedProgram.terms
      .filter((t) => row.cells[t.periode] !== "Lunas")
      .map((t) => `${t.periode} (${formatRupiah(t.nominal)})`)
      .join(", ");

    const pesan = `Halo ${row.nama_lengkap}, pengingat tagihan *${selectedProgram.nama_program}* di grup *${group.nama_kelompok}*. Termin yang belum lunas: ${
      unpaidTerms || "Tagihan berjalan"
    }. Mohon segera melakukan pembayaran dan unggah bukti di DGrup. Terima kasih!`;

    const cleanPhone = row.no_hp ? row.no_hp.replace(/\D/g, "") : "";
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(pesan)}`
      : `https://wa.me/?text=${encodeURIComponent(pesan)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  // Submit Modal + Buat Program Kas
  const handleCreateProgramSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const formData = new FormData(e.currentTarget);
      const res = await createProgramKas(group.id_kelompok, formData);
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });
      if (res.success) {
        setIsCreateModalOpen(false);
        setCategoryFilter("Semua");
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Submit Modal + Terbitkan Tagihan
  const handlePublishTermSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    if (!selectedProgram) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const formData = new FormData(e.currentTarget);
      formData.set("id_program", String(selectedProgram.id_program));
      const res = await publishBillingTerm(group.id_kelompok, formData);
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });
      if (res.success) setIsPublishModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const renderCellBadge = (status: MatrixCellStatus) => {
    switch (status) {
      case "Lunas":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] text-[#065F46] px-2.5 py-1 font-label text-label-sm">
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 6 9 17l-5-5" />
            </svg>
            <span>Lunas</span>
          </span>
        );
      case "Verifikasi":
        return (
          <span className="inline-flex items-center rounded-full bg-primary-container text-on-primary-container px-2.5 py-1 font-label text-label-sm">
            Verifikasi
          </span>
        );
      case "Jatuh Tempo H-1":
        return (
          <span className="inline-flex items-center rounded-full bg-[#FFFBEB] text-[#92400E] px-2.5 py-1 font-label text-label-sm">
            Jatuh Tempo H-1
          </span>
        );
      case "Lewat Batas":
        return (
          <span className="inline-flex items-center rounded-full bg-[#FEF2F2] text-[#B91C1C] px-2.5 py-1 font-label text-label-sm">
            Lewat Batas
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center rounded-full bg-surface-tint text-on-surface-variant border border-outline px-2.5 py-1 font-label text-label-sm">
            Terjadwal
          </span>
        );
    }
  };

  return (
    <div className="bg-[#F8FAFC] text-on-surface font-body antialiased min-h-screen p-gutter-sm sm:p-gutter-lg">
      {/* Rounded White App Shell */}
      <div className="max-w-[1280px] mx-auto bg-surface rounded-xl border border-outline/80 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.06)] p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-lg">
        {/* 1. TOP NAVIGATION BAR (Consistent DGrup Shell) */}
        <header className="flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-md border-b border-outline/80">
          {/* Left: DGrup blue icon + bold wordmark */}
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

          {/* Center Horizontal Navigation (Tab Program & Cicilan Aktif) */}
          <nav
            aria-label="Menu Dashboard"
            className="hidden xl:flex items-center gap-1 bg-surface-tint/70 border border-outline/70 rounded-full px-2 py-1.5"
          >
            <Link
              href={`/dashboard/grup/${group.id_kelompok}`}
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
                <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
                <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              </svg>
              <span>Beranda</span>
            </Link>

            <Link
              href={`/dashboard/grup/${group.id_kelompok}/program`}
              className="inline-flex items-center gap-1.5 rounded-full bg-surface text-primary px-3 py-1.5 shadow-sm font-label text-label-sm"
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
              {pendingVerificationCount > 0 && (
                <span className="w-5 h-5 rounded-full bg-primary text-on-primary inline-flex items-center justify-center font-label text-label-sm tabular-nums">
                  {pendingVerificationCount}
                </span>
              )}
            </Link>

            <Link
              href={`/dashboard/grup/${group.id_kelompok}`}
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
                <rect width="18" height="18" x="3" y="3" rx="2" />
                <path d="M3 9h18" />
                <path d="M3 15h18" />
                <path d="M9 3v18" />
              </svg>
              <span>Laporan .xlsx</span>
            </Link>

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
              <span>Anggota ({totalActiveMembers})</span>
            </Link>
          </nav>

          {/* Right: Pill Search Bar, Notification Bell, Group Switcher */}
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
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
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
                      href={`/dashboard/grup/${g.id_kelompok}/program`}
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

        {/* Feedback Banner */}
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

        <main className="flex flex-col gap-gutter-lg">
          {/* 2. PAGE HEADER & CATEGORY TABS */}
          <section className="flex flex-col gap-gutter-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
              <h1 className="font-headline text-headline-lg-mobile lg:text-headline-md text-on-surface">
                Program Kas &amp; Cicilan Barang
              </h1>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(true)}
                  className="inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary hover:bg-primary-deep rounded-default px-gutter-lg py-2.5 transition-colors shadow-sm self-start sm:self-auto cursor-pointer"
                >
                  <span className="font-label text-label-lg">
                    + Buat Program Kas
                  </span>
                </button>
              )}
            </div>

            {/* Clean Pill Tabs */}
            <div
              role="tablist"
              aria-label="Kategori Program"
              className="flex flex-wrap items-center gap-gutter-sm"
            >
              {(
                [
                  { id: "Semua" as CategoryFilter, label: "Semua Program" },
                  { id: "Kas Rutin" as CategoryFilter, label: "Kas Rutin" },
                  {
                    id: "Barang Pribadi" as CategoryFilter,
                    label: "Barang Pribadi (Cicilan)",
                  },
                  { id: "Kegiatan" as CategoryFilter, label: "Kegiatan" },
                ] as const
              ).map((tab) => {
                const isSelected = categoryFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setCategoryFilter(tab.id)}
                    className={`px-4 py-2 rounded-full font-label text-label-lg transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-primary text-on-primary shadow-sm"
                        : "bg-surface-tint text-on-surface-variant border border-outline hover:text-on-surface"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. PROGRAM OVERVIEW CARDS ROW */}
          {filteredPrograms.length === 0 ? (
            <section className="bg-surface border border-dashed border-outline rounded-md p-10 text-center flex flex-col items-center gap-3">
              <p className="font-title text-title-lg text-on-surface">
                Belum Ada Program Kas di Kategori Ini
              </p>
              <p className="font-body text-body-md text-on-surface-variant max-w-md">
                {isAdmin
                  ? "Klik tombol '+ Buat Program Kas' untuk menambahkan pos kas rutin, cicilan barang pribadi, atau dana kegiatan baru."
                  : "Admin grup belum menambahkan program kas pada kategori ini."}
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(true)}
                  className="mt-1 inline-flex items-center justify-center bg-primary text-on-primary hover:bg-primary-deep rounded-default px-5 py-2.5 font-label text-label-lg shadow-sm cursor-pointer"
                >
                  + Buat Program Kas
                </button>
              )}
            </section>
          ) : (
            <section className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
              {filteredPrograms.map((prog) => {
                const isSelected = selectedProgram?.id_program === prog.id_program;
                const isRencana = prog.status_program === "Rencana";

                return (
                  <article
                    key={prog.id_program}
                    onClick={() => setSelectedProgramId(prog.id_program)}
                    className={`bg-surface rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md h-full cursor-pointer transition-all ${
                      isSelected
                        ? "border-2 border-primary shadow-[0_16px_32px_-12px_rgba(37,99,235,0.16)]"
                        : "border border-outline shadow-sm hover:border-primary/50"
                    }`}
                  >
                    <div className="flex flex-col gap-gutter-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-full px-3 py-0.5 font-label text-label-sm ${
                            prog.jenis_program === "Barang Pribadi"
                              ? "bg-primary-container text-on-primary-container"
                              : "bg-surface-tint text-primary border border-primary-container"
                          }`}
                        >
                          {prog.jenis_program}
                        </span>

                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-label text-label-sm ${
                            prog.status_program === "Berjalan"
                              ? "bg-[#ECFDF5] text-[#065F46]"
                              : prog.status_program === "Selesai"
                              ? "bg-primary-container text-on-primary-container"
                              : "bg-surface-tint text-on-surface-variant border border-outline"
                          }`}
                        >
                          {prog.status_program}
                        </span>
                      </div>

                      <h2 className="font-title text-title-lg text-on-surface">
                        {prog.nama_program}
                      </h2>
                    </div>

                    {isRencana ? (
                      <div className="bg-surface-tint/70 border border-outline/80 rounded-default p-3">
                        <p className="font-label text-label-sm text-on-surface-variant tabular-nums">
                          {formatRupiah(prog.target_dana)} • Mulai{" "}
                          {new Date(prog.tanggal_mulai).toLocaleDateString(
                            "id-ID",
                            { month: "short", year: "numeric" }
                          )}
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                          <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                            {formatRupiah(prog.terkumpul)}
                            {prog.target_dana > 0
                              ? ` / ${formatRupiah(prog.target_dana)} (${prog.persentase}%)`
                              : " terkumpul"}
                          </span>
                        </div>

                        <div className="w-full h-2.5 rounded-full bg-surface-tint overflow-hidden">
                          <div
                            className="h-full bg-primary rounded-full transition-all"
                            style={{
                              width: `${
                                prog.target_dana > 0
                                  ? prog.persentase
                                  : prog.terkumpul > 0
                                  ? 100
                                  : 0
                              }%`,
                            }}
                          />
                        </div>

                        {prog.persentase >= 80 && prog.target_dana > 0 && (
                          <p className="font-label text-label-sm text-primary flex items-center gap-1 pt-1">
                            <svg
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="currentColor"
                              aria-hidden="true"
                            >
                              <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm4.7 8.3-5.2 5.2a1 1 0 0 1-1.4 0l-2.3-2.3a1 1 0 1 1 1.4-1.4l1.6 1.6 4.5-4.5a1 1 0 0 1 1.4 1.4Z" />
                            </svg>
                            <span>Progres Dana Hampir Tercapai</span>
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          )}

          {/* 4. INTERACTIVE MEMBER INSTALLMENT CHECKLIST MATRIX */}
          {selectedProgram && (
            <section className="bg-surface border border-outline rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-lg">
              {/* Card Toolbar */}
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-gutter-md">
                <h2 className="font-title text-title-lg text-on-surface">
                  Matriks Cicilan: {selectedProgram.nama_program}
                </h2>

                <div className="flex flex-wrap items-center gap-gutter-sm">
                  {/* Search Member Input */}
                  <div className="flex items-center gap-2 bg-surface-tint/60 border border-outline rounded-default px-3 py-2 w-full sm:w-56 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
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
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Cari nama anggota..."
                      aria-label="Cari nama anggota"
                      className="w-full border-0 bg-transparent p-0 font-body text-label-sm text-on-surface placeholder:text-on-surface-variant/80 focus:ring-0 focus:outline-none"
                    />
                  </div>

                  {/* Status Filter Dropdown */}
                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as StatusFilter)
                    }
                    aria-label="Filter status cicilan"
                    className="rounded-default border border-outline bg-surface px-3 py-2 font-label text-label-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  >
                    <option value="all">Semua Status</option>
                    <option value="unpaid">Belum Lunas / H-1</option>
                    <option value="paid">Lunas</option>
                  </select>

                  {/* Outline Blue Button: Salin Rekap Grup WA */}
                  <button
                    type="button"
                    onClick={handleCopyWaRecap}
                    className="inline-flex items-center gap-1.5 rounded-default bg-surface text-primary border border-primary/40 hover:bg-surface-tint px-3.5 py-2 font-label text-label-sm transition-colors cursor-pointer"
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
                      {copiedRecap ? (
                        <path d="M20 6 9 17l-5-5" />
                      ) : (
                        <>
                          <rect
                            width="14"
                            height="14"
                            x="8"
                            y="8"
                            rx="2"
                            ry="2"
                          />
                          <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                        </>
                      )}
                    </svg>
                    <span>
                      {copiedRecap ? "Rekap Tersalin!" : "Salin Rekap Grup WA"}
                    </span>
                  </button>

                  {/* Solid Royal Blue Button: + Terbitkan Tagihan (Khusus Admin) */}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setIsPublishModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-default bg-primary text-on-primary hover:bg-primary-deep px-4 py-2 font-label text-label-sm transition-colors shadow-sm cursor-pointer"
                    >
                      <span>+ Terbitkan Tagihan</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Clean, Spacious Data Table atau Empty State Termin */}
              {selectedProgram.terms.length === 0 ? (
                <div className="rounded-default border border-dashed border-outline bg-surface-tint/40 p-8 text-center flex flex-col items-center gap-2">
                  <p className="font-title text-title-md text-on-surface">
                    Belum Ada Termin Tagihan untuk Program Ini
                  </p>
                  <p className="font-body text-body-md text-on-surface-variant max-w-md">
                    {isAdmin
                      ? "Klik '+ Terbitkan Tagihan' di atas untuk membuat termin (misal: M-1, M-2, atau Bulan Ini) bagi seluruh anggota aktif."
                      : "Admin belum menerbitkan termin tagihan untuk program ini."}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-outline/80 rounded-default">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-surface-tint border-b border-outline">
                        <th
                          scope="col"
                          className="py-3 px-4 font-label text-label-sm text-on-surface-variant whitespace-nowrap"
                        >
                          Nama Anggota &amp; NIM
                        </th>
                        {selectedProgram.terms.map((term) => (
                          <th
                            key={term.periode}
                            scope="col"
                            className="py-3 px-4 font-label text-label-sm text-on-surface-variant whitespace-nowrap"
                          >
                            {term.periode} ({formatRupiahShort(term.nominal)})
                          </th>
                        ))}
                        <th
                          scope="col"
                          className="py-3 px-4 font-label text-label-sm text-on-surface-variant whitespace-nowrap"
                        >
                          Total Bayar
                        </th>
                        <th
                          scope="col"
                          className="py-3 px-4 font-label text-label-sm text-on-surface-variant whitespace-nowrap"
                        >
                          Aksi Cepat
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-outline/70">
                      {filteredMemberRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={selectedProgram.terms.length + 3}
                            className="py-8 px-4 text-center font-body text-body-md text-on-surface-variant"
                          >
                            Tidak ada anggota yang cocok dengan filter pencarian.
                          </td>
                        </tr>
                      ) : (
                        filteredMemberRows.map((row) => (
                          <tr
                            key={row.id_keanggotaan}
                            className="hover:bg-surface-tint/40 transition-colors"
                          >
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <p className="font-title text-title-md text-on-surface">
                                {row.nama_lengkap}
                              </p>
                              <p className="font-label text-label-sm text-on-surface-variant tabular-nums">
                                {row.nim || "-"}
                              </p>
                            </td>

                            {selectedProgram.terms.map((term) => (
                              <td
                                key={term.periode}
                                className="py-3.5 px-4 whitespace-nowrap"
                              >
                                {renderCellBadge(
                                  row.cells[term.periode] || "Terjadwal"
                                )}
                              </td>
                            ))}

                            <td className="py-3.5 px-4 whitespace-nowrap font-label text-label-lg text-on-surface tabular-nums">
                              {formatRupiah(row.total_bayar)}
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap">
                              {row.is_fully_paid ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] text-[#065F46] px-3 py-1 font-label text-label-sm">
                                  <svg
                                    width="14"
                                    height="14"
                                    viewBox="0 0 24 24"
                                    fill="currentColor"
                                    aria-hidden="true"
                                  >
                                    <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm4.7 8.3-5.2 5.2a1 1 0 0 1-1.4 0l-2.3-2.3a1 1 0 1 1 1.4-1.4l1.6 1.6 4.5-4.5a1 1 0 0 1 1.4 1.4Z" />
                                  </svg>
                                  <span>Selesai</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleRemindMemberWa(row)}
                                  className="inline-flex items-center gap-1.5 rounded-full bg-surface-tint text-primary border border-primary-container hover:bg-primary-container px-3 py-1.5 font-label text-label-sm transition-colors cursor-pointer"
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
                                    aria-hidden="true"
                                  >
                                    <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
                                  </svg>
                                  <span>Ingatkan WA</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </main>
      </div>

      {/* ================= MODALS ================= */}

      {/* Modal 1: + Buat Program Kas */}
      {isCreateModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg bg-surface rounded-xl border border-outline shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-surface-tint border-b border-outline flex items-center justify-between">
              <h2 className="font-headline text-title-lg text-on-surface">
                Buat Program Kas &amp; Cicilan Baru
              </h2>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                aria-label="Tutup"
                className="text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={handleCreateProgramSubmit}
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
                  placeholder="Contoh: Cicilan Seragam PDH / Kas Mingguan"
                  className="w-full px-3.5 py-2.5 rounded-default border border-outline focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-lg text-on-surface">
                    Kategori Program
                  </label>
                  <select
                    name="jenis_program"
                    className="w-full px-3.5 py-2.5 rounded-default border border-outline bg-surface"
                  >
                    <option value="Kas Rutin">Kas Rutin</option>
                    <option value="Barang Pribadi">Barang Pribadi (Cicilan)</option>
                    <option value="Kegiatan">Kegiatan</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-lg text-on-surface">
                    Status Program
                  </label>
                  <select
                    name="status_program"
                    className="w-full px-3.5 py-2.5 rounded-default border border-outline bg-surface"
                  >
                    <option value="Berjalan">Berjalan</option>
                    <option value="Rencana">Rencana</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-on-surface">
                    Target Dana (Rp)
                  </label>
                  <input
                    name="target_dana"
                    type="number"
                    min={0}
                    defaultValue={0}
                    className="w-full px-3 py-2 rounded-default border border-outline tabular-nums"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-on-surface">
                    Nominal / Termin (Rp)
                  </label>
                  <input
                    name="nominal_per_termin"
                    type="number"
                    min={0}
                    defaultValue={0}
                    placeholder="25000"
                    className="w-full px-3 py-2 rounded-default border border-outline tabular-nums"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-on-surface">
                    Jumlah Termin
                  </label>
                  <input
                    name="jumlah_termin"
                    type="number"
                    min={0}
                    max={24}
                    defaultValue={0}
                    placeholder="4"
                    className="w-full px-3 py-2 rounded-default border border-outline tabular-nums"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm text-on-surface">
                  Tanggal Mulai
                </label>
                <input
                  name="tanggal_mulai"
                  type="date"
                  className="w-full px-3.5 py-2 rounded-default border border-outline"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-outline">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 rounded-default border border-outline font-label text-label-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-default bg-primary hover:bg-primary-deep text-on-primary font-label text-label-lg disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? "Menyimpan..." : "Simpan Program"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: + Terbitkan Tagihan Termin Baru */}
      {isPublishModalOpen && selectedProgram && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-md bg-surface rounded-xl border border-outline shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-surface-tint border-b border-outline flex items-center justify-between">
              <div>
                <h2 className="font-headline text-title-lg text-on-surface">
                  Terbitkan Tagihan Baru
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Program: {selectedProgram.nama_program}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPublishModalOpen(false)}
                aria-label="Tutup"
                className="text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={handlePublishTermSubmit}
              className="p-6 flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-lg text-on-surface">
                  Nama Termin / Periode
                </label>
                <input
                  name="periode"
                  type="text"
                  required
                  placeholder={`Contoh: M-${selectedProgram.terms.length + 1}`}
                  className="w-full px-3.5 py-2.5 rounded-default border border-outline focus:border-primary focus:outline-none"
                />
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
                    placeholder="25000"
                    className="w-full px-3.5 py-2.5 rounded-default border border-outline tabular-nums"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-lg text-on-surface">
                    Jatuh Tempo
                  </label>
                  <input
                    name="tanggal_jatuh_tempo"
                    type="date"
                    required
                    className="w-full px-3.5 py-2.5 rounded-default border border-outline"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-outline">
                <button
                  type="button"
                  onClick={() => setIsPublishModalOpen(false)}
                  className="px-4 py-2 rounded-default border border-outline font-label text-label-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-default bg-primary hover:bg-primary-deep text-on-primary font-label text-label-lg disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? "Menerbitkan..." : "Terbitkan ke Anggota"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
