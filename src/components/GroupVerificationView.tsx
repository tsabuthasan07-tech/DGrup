"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  approvePayment,
  rejectPayment,
} from "@/app/dashboard/grup/[id]/verifikasi/actions";
import type { Database } from "@/types/database.types";

type JenisKelompok = Database["public"]["Enums"]["jenis_kelompok_enum"];
type JenisProgram = Database["public"]["Enums"]["jenis_program_enum"];
type ModePembayaran = Database["public"]["Enums"]["mode_pembayaran_enum"];
type StatusVerifikasi = Database["public"]["Enums"]["status_verifikasi_enum"];

export interface VerificationGroupSwitcherItem {
  id_kelompok: number;
  nama_kelompok: string;
  jenis_kelompok: JenisKelompok;
  inisial: string;
}

export interface VerificationQueueItem {
  id_transaksi: number;
  nama_pengirim: string;
  inisial_pengirim: string;
  nim_pengirim: string | null;
  nama_tagihan: string;
  jenis_program: JenisProgram;
  nominal: number;
  mode_pembayaran: ModePembayaran;
  status_verifikasi: StatusVerifikasi;
  waktu_relatif: string;
  tanggal_formatted: string;
  bukti_url: string | null;
  id_verifikator_1: string | null;
  nama_verifikator_1: string | null;
  keterangan: string | null;
  catatan_penolakan: string | null;
}

interface GroupVerificationViewProps {
  group: {
    id_kelompok: number;
    nama_kelompok: string;
    jenis_kelompok: JenisKelompok;
    inisial: string;
  };
  currentAdminId: string;
  adminNames: string[];
  switcherGroups: VerificationGroupSwitcherItem[];
  items: VerificationQueueItem[];
  unreadNotifCount: number;
  totalActiveMembers: number;
}

type FilterPillType = "all" | "qris" | "tunai" | "approved" | "rejected";

function formatRupiah(nominal: number): string {
  return (
    "Rp " +
    new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 0,
    }).format(nominal)
  );
}

function getCategoryLockLabel(jenis: JenisProgram): string {
  if (jenis === "Barang Pribadi") return "Cicilan Barang Pribadi";
  if (jenis === "Kegiatan") return "Dana Kegiatan / Acara";
  return "Kas Rutin";
}

export default function GroupVerificationView({
  group,
  currentAdminId,
  adminNames,
  switcherGroups,
  items,
  unreadNotifCount,
  totalActiveMembers,
}: GroupVerificationViewProps) {
  // Navigation & Search
  const [globalSearch, setGlobalSearch] = useState("");
  const [queueSearch, setQueueSearch] = useState("");
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);

  // Filter Pills & Selection
  const [activeFilter, setActiveFilter] = useState<FilterPillType>("all");
  const [selectedId, setSelectedId] = useState<number | null>(
    items.find(
      (i) =>
        i.status_verifikasi === "Pending" ||
        i.status_verifikasi === "Menunggu Co-Admin"
    )?.id_transaksi ||
      items[0]?.id_transaksi ||
      null
  );

  // Action Desk States
  const [rejectReason, setRejectReason] = useState("");
  const [processing, setProcessing] = useState(false);
  const [zoomedBuktiUrl, setZoomedBuktiUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Hitung jumlah antrean secara dinamis
  const counts = useMemo(() => {
    const waiting = items.filter(
      (i) =>
        i.status_verifikasi === "Pending" ||
        i.status_verifikasi === "Menunggu Co-Admin"
    );
    const waitingQris = waiting.filter((i) => i.mode_pembayaran !== "Tunai");
    const waitingTunai = waiting.filter((i) => i.mode_pembayaran === "Tunai");
    return {
      allWaiting: waiting.length,
      qrisWaiting: waitingQris.length,
      tunaiWaiting: waitingTunai.length,
    };
  }, [items]);

  // Filter daftar antrean untuk Panel Kiri
  const filteredItems = useMemo(() => {
    const q = (queueSearch || globalSearch).toLowerCase().trim();
    return items.filter((item) => {
      const isWaiting =
        item.status_verifikasi === "Pending" ||
        item.status_verifikasi === "Menunggu Co-Admin";

      if (activeFilter === "all" && !isWaiting) return false;
      if (
        activeFilter === "qris" &&
        (!isWaiting || item.mode_pembayaran === "Tunai")
      ) {
        return false;
      }
      if (
        activeFilter === "tunai" &&
        (!isWaiting || item.mode_pembayaran !== "Tunai")
      ) {
        return false;
      }
      if (
        activeFilter === "approved" &&
        item.status_verifikasi !== "Disetujui"
      ) {
        return false;
      }
      if (activeFilter === "rejected" && item.status_verifikasi !== "Ditolak") {
        return false;
      }

      if (q) {
        return (
          item.nama_pengirim.toLowerCase().includes(q) ||
          item.nama_tagihan.toLowerCase().includes(q) ||
          (item.nim_pengirim && item.nim_pengirim.toLowerCase().includes(q))
        );
      }

      return true;
    });
  }, [items, activeFilter, queueSearch, globalSearch]);

  const selectedItem = useMemo(() => {
    if (filteredItems.length === 0) return null;
    return (
      filteredItems.find((i) => i.id_transaksi === selectedId) ||
      filteredItems[0]
    );
  }, [filteredItems, selectedId]);

  const isSelectedWaiting =
    selectedItem?.status_verifikasi === "Pending" ||
    selectedItem?.status_verifikasi === "Menunggu Co-Admin";

  // Cek apakah admin login adalah Admin 1 yang sama pada transaksi Tunai tahap 1/2
  const isSameAsAdmin1 =
    selectedItem?.mode_pembayaran === "Tunai" &&
    selectedItem.status_verifikasi === "Menunggu Co-Admin" &&
    selectedItem.id_verifikator_1 === currentAdminId;

  // Handler ACC
  const handleApprove = async () => {
    if (!selectedItem || isSameAsAdmin1) return;
    setProcessing(true);
    setFeedback(null);
    try {
      const res = await approvePayment(
        group.id_kelompok,
        selectedItem.id_transaksi
      );
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });
      if (res.success) {
        setRejectReason("");
      }
    } finally {
      setProcessing(false);
    }
  };

  // Handler Tolak
  const handleReject = async () => {
    if (!selectedItem) return;
    if (!rejectReason.trim()) {
      setFeedback({
        type: "error",
        message:
          "Catatan alasan penolakan wajib diisi sebelum menolak pembayaran.",
      });
      return;
    }

    setProcessing(true);
    setFeedback(null);
    try {
      const res = await rejectPayment(
        group.id_kelompok,
        selectedItem.id_transaksi,
        rejectReason
      );
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });
      if (res.success) {
        setRejectReason("");
      }
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="bg-[#F8FAFC] text-on-surface font-body antialiased min-h-screen p-gutter-sm sm:p-gutter-lg">
      {/* Rounded White App Shell */}
      <div className="max-w-[1280px] mx-auto bg-surface rounded-xl border border-outline/80 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.06)] p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-lg">
        {/* 1. CONSISTENT DGRUP TOP NAVIGATION BAR (Verifikasi Active) */}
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

          {/* Center Horizontal Navigation */}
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
              aria-current="page"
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
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                <path d="m9 12 2 2 4-4" />
              </svg>
              <span>Verifikasi</span>
              {counts.allWaiting > 0 && (
                <span className="w-5 h-5 rounded-full bg-primary text-on-primary inline-flex items-center justify-center font-label text-label-sm tabular-nums">
                  {counts.allWaiting}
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
                      href={`/dashboard/grup/${g.id_kelompok}/verifikasi`}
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

        <main className="flex flex-col gap-gutter-lg">
          {/* 2. TOP FILTER STRIP */}
          <section className="flex flex-col gap-gutter-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
              <h1 className="font-headline text-headline-lg-mobile sm:text-headline-md text-on-surface text-balance">
                Antrean Verifikasi Pembayaran
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-tint border border-primary-container px-3 py-1.5 font-label text-label-sm text-on-primary-container self-start sm:self-auto">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-primary shrink-0"
                  aria-hidden="true"
                >
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                </svg>
                <span>
                  Mode Co-Admin:{" "}
                  {adminNames.length > 0
                    ? adminNames.join(" & ")
                    : "Admin Grup"}
                </span>
              </span>
            </div>

            {/* 5 Filter Pills with Dynamic Counts */}
            <div
              role="tablist"
              aria-label="Filter Antrean Verifikasi"
              className="flex flex-wrap items-center gap-gutter-sm"
            >
              {(
                [
                  {
                    id: "all" as FilterPillType,
                    label: `Semua Menunggu (${counts.allWaiting})`,
                  },
                  {
                    id: "qris" as FilterPillType,
                    label: `Bukti QRIS (${counts.qrisWaiting})`,
                  },
                  {
                    id: "tunai" as FilterPillType,
                    label: `Tunai Maker-Checker (${counts.tunaiWaiting})`,
                  },
                  { id: "approved" as FilterPillType, label: "Disetujui" },
                  { id: "rejected" as FilterPillType, label: "Ditolak" },
                ] as const
              ).map((pill) => {
                const isSelected = activeFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      setActiveFilter(pill.id);
                      setRejectReason("");
                    }}
                    className={`px-4 py-2 rounded-full font-label text-label-sm tabular-nums transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-primary text-on-primary shadow-sm"
                        : "bg-surface-tint text-on-surface-variant border border-outline hover:text-on-surface"
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. TWO-PANE MASTER-DETAIL WORKSPACE (38% Left Queue / 62% Right Inspection Desk) */}
          <section className="rounded-lg border border-outline bg-surface overflow-hidden grid grid-cols-1 lg:grid-cols-[38%_1fr]">
            {/* LEFT PANE: Queue List */}
            <aside className="border-b lg:border-b-0 lg:border-r border-outline flex flex-col bg-surface">
              {/* Search Bar */}
              <div className="p-gutter-md border-b border-outline/80">
                <div className="flex items-center gap-2 bg-surface-tint/60 border border-outline rounded-default px-3 py-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
                  <svg
                    width="17"
                    height="17"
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
                    value={queueSearch}
                    onChange={(e) => setQueueSearch(e.target.value)}
                    placeholder="Cari nama anggota..."
                    aria-label="Cari nama anggota"
                    className="w-full border-0 bg-transparent p-0 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/80 focus:ring-0 focus:outline-none"
                  />
                </div>
              </div>

              {/* Queue List Items */}
              {filteredItems.length === 0 ? (
                <div className="p-8 text-center flex flex-col items-center gap-2">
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
                    >
                      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                      <polyline points="22 4 12 14.01 9 11.01" />
                    </svg>
                  </span>
                  <p className="font-title text-title-md text-on-surface">
                    Antrean Kosong
                  </p>
                  <p className="font-body text-label-sm text-on-surface-variant">
                    Tidak ada pengajuan pembayaran pada filter ini.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col divide-y divide-outline/70 max-h-[600px] overflow-y-auto">
                  {filteredItems.map((item) => {
                    const isSelected =
                      selectedItem?.id_transaksi === item.id_transaksi;
                    const isTunai = item.mode_pembayaran === "Tunai";

                    return (
                      <button
                        key={item.id_transaksi}
                        type="button"
                        onClick={() => {
                          setSelectedId(item.id_transaksi);
                          setRejectReason("");
                        }}
                        className={`relative w-full text-left p-gutter-md flex items-start gap-3 transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-surface-tint"
                            : "bg-surface hover:bg-surface-tint/60"
                        }`}
                      >
                        {isSelected && (
                          <span className="absolute left-0 top-3 bottom-3 w-1 rounded-r-full bg-primary" />
                        )}

                        <span
                          className={`w-10 h-10 rounded-full shrink-0 inline-flex items-center justify-center font-label text-label-sm ${
                            isSelected
                              ? "bg-primary text-on-primary"
                              : "bg-primary-container text-on-primary-container"
                          }`}
                        >
                          {item.inisial_pengirim}
                        </span>

                        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-title text-title-md text-on-surface truncate">
                              {item.nama_pengirim}
                            </span>
                            <span className="font-title text-title-md text-on-surface tabular-nums shrink-0">
                              {formatRupiah(item.nominal)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-body text-label-sm text-on-surface-variant truncate">
                              {item.nama_tagihan}
                            </span>
                            <span className="text-on-surface-variant">•</span>
                            <span className="font-body text-label-sm text-on-surface-variant">
                              {item.waktu_relatif}
                            </span>
                          </div>

                          <div>
                            {item.status_verifikasi === "Disetujui" ? (
                              <span className="inline-flex items-center rounded-full bg-[#ECFDF5] text-[#065F46] px-2.5 py-0.5 font-label text-label-sm">
                                Lunas / Disetujui
                              </span>
                            ) : item.status_verifikasi === "Ditolak" ? (
                              <span className="inline-flex items-center rounded-full bg-[#FEF2F2] text-[#B91C1C] px-2.5 py-0.5 font-label text-label-sm">
                                Ditolak
                              </span>
                            ) : isTunai ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-primary-container text-on-primary-container px-2.5 py-0.5 font-label text-label-sm tabular-nums">
                                <svg
                                  width="12"
                                  height="12"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2.3"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                                  <path d="m9 12 2 2 4-4" />
                                </svg>
                                <span>
                                  Tunai • Cek 2 Admin (
                                  {item.status_verifikasi === "Menunggu Co-Admin"
                                    ? "1/2"
                                    : "0/2"}
                                  )
                                </span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-surface-tint text-primary border border-primary-container px-2.5 py-0.5 font-label text-label-sm">
                                <svg
                                  width="12"
                                  height="12"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2.2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <rect width="5" height="5" x="3" y="3" rx="1" />
                                  <rect width="5" height="5" x="16" y="3" rx="1" />
                                  <rect width="5" height="5" x="3" y="16" rx="1" />
                                </svg>
                                <span>
                                  {item.mode_pembayaran === "QRIS"
                                    ? "QRIS Statis"
                                    : item.mode_pembayaran}
                                </span>
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </aside>

            {/* RIGHT PANE: Verification Detail & Action Desk */}
            <div className="p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-lg bg-surface">
              {!selectedItem ? (
                <div className="flex-1 min-h-[360px] flex flex-col items-center justify-center text-center gap-2 p-6">
                  <p className="font-title text-title-lg text-on-surface">
                    Pilih Pengajuan untuk Diperiksa
                  </p>
                  <p className="font-body text-body-md text-on-surface-variant max-w-md">
                    Klik salah satu item antrean di panel sebelah kiri untuk melihat bukti pembayaran dan melakukan ACC atau penolakan.
                  </p>
                </div>
              ) : (
                <>
                  {/* Header: Member Profile, Category Badge, Large Bold Nominal */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-gutter-md pb-gutter-md border-b border-outline/80">
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-3">
                        <span className="w-11 h-11 rounded-full bg-primary text-on-primary shrink-0 inline-flex items-center justify-center font-label text-label-lg">
                          {selectedItem.inisial_pengirim}
                        </span>
                        <div className="flex flex-col">
                          <h2 className="font-headline text-title-lg text-on-surface tabular-nums">
                            {selectedItem.nama_pengirim}
                            {selectedItem.nim_pengirim
                              ? ` • NIM ${selectedItem.nim_pengirim}`
                              : ""}
                          </h2>
                          <span className="font-body text-label-sm text-on-surface-variant">
                            Dikirim {selectedItem.waktu_relatif} •{" "}
                            {group.nama_kelompok}
                          </span>
                        </div>
                      </div>

                      <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-tint border border-primary-container text-on-primary-container px-3 py-1 font-label text-label-sm">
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
                            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                            <path d="M3 6h18" />
                            <path d="M16 10a4 4 0 0 1-8 0" />
                          </svg>
                          <span>
                            {selectedItem.jenis_program} →{" "}
                            {selectedItem.nama_tagihan}
                          </span>
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:items-end gap-0.5">
                      <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                        Nominal Pembayaran
                      </span>
                      <span className="font-display text-headline-lg text-primary tabular-nums">
                        {formatRupiah(selectedItem.nominal)}
                      </span>
                    </div>
                  </div>

                  {/* Dual-Admin Maker-Checker Progress Stepper (Khusus Metode Tunai) */}
                  {selectedItem.mode_pembayaran === "Tunai" && (
                    <div className="bg-surface-tint border border-primary-container rounded-md p-gutter-md flex flex-col gap-gutter-md">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-title text-title-md text-on-primary-container">
                          Progres Verifikasi Maker-Checker (2 Admin)
                        </span>
                        <span className="bg-[#ECFDF5] text-[#065F46] inline-flex items-center rounded-full px-2.5 py-0.5 font-label text-label-sm tabular-nums">
                          {selectedItem.status_verifikasi === "Disetujui"
                            ? "Tahap 2/2 Selesai"
                            : selectedItem.id_verifikator_1
                            ? "Tahap 1/2 Selesai"
                            : "Menunggu Tahap 1/2"}
                        </span>
                      </div>

                      <div className="flex flex-col gap-3">
                        {/* Step 1 */}
                        <div className="flex items-start gap-3">
                          {selectedItem.id_verifikator_1 ? (
                            <span className="bg-[#059669] text-white w-6 h-6 rounded-full shrink-0 inline-flex items-center justify-center mt-0.5">
                              <svg
                                width="13"
                                height="13"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <path d="M20 6 9 17l-5-5" />
                              </svg>
                            </span>
                          ) : (
                            <span className="w-6 h-6 rounded-full bg-primary-container border-2 border-primary shrink-0 inline-flex items-center justify-center mt-0.5">
                              <span className="w-2.5 h-2.5 rounded-full bg-primary" />
                            </span>
                          )}
                          <p className="font-body text-body-md text-on-surface text-pretty">
                            {selectedItem.id_verifikator_1
                              ? `Dicatat / ACC Admin 1 (${selectedItem.nama_verifikator_1}) — Uang tunai diterima pada ${selectedItem.tanggal_formatted}`
                              : "Menunggu konfirmasi penerimaan uang tunai oleh Admin 1"}
                          </p>
                        </div>

                        {/* Step 2 */}
                        <div className="flex items-start gap-3">
                          {selectedItem.status_verifikasi === "Disetujui" ? (
                            <span className="bg-[#059669] text-white w-6 h-6 rounded-full shrink-0 inline-flex items-center justify-center mt-0.5">
                              <svg
                                width="13"
                                height="13"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <path d="M20 6 9 17l-5-5" />
                              </svg>
                            </span>
                          ) : (
                            <span className="w-6 h-6 rounded-full bg-primary-container border-2 border-primary shrink-0 inline-flex items-center justify-center mt-0.5">
                              <span className="w-2.5 h-2.5 rounded-full bg-primary" />
                            </span>
                          )}
                          <p className="font-label text-label-lg text-on-primary-container text-pretty">
                            {selectedItem.status_verifikasi === "Disetujui"
                              ? "Disetujui Admin ke-2 — Status Lunas & kuitansi terkirim ke email"
                              : "Menunggu ACC Admin ke-2 (Co-Admin) agar status Lunas & kuitansi terkirim ke email"}
                          </p>
                        </div>
                      </div>

                      {isSameAsAdmin1 && (
                        <div className="rounded-default bg-warning-container/80 border border-on-warning-container/20 px-3.5 py-2.5 text-xs font-label text-on-warning-container">
                          Anda adalah pencatat / Admin 1 pada setoran tunai ini. ACC Tahap ke-2 harus dilakukan oleh Co-Admin atau Admin lain.
                        </div>
                      )}
                    </div>
                  )}

                  {/* Receipt / Proof Preview Box */}
                  <div className="rounded-md border border-outline bg-surface p-gutter-md flex flex-col gap-gutter-md">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-title text-title-md text-on-surface">
                        Bukti Pembayaran &amp; Rincian
                      </span>
                      {selectedItem.bukti_url && (
                        <button
                          type="button"
                          onClick={() =>
                            setZoomedBuktiUrl(selectedItem.bukti_url)
                          }
                          className="inline-flex items-center gap-1.5 rounded-default bg-surface-tint border border-primary-container text-primary hover:bg-primary-container/60 px-3 py-1.5 font-label text-label-sm transition-colors cursor-pointer"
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
                            <circle cx="11" cy="11" r="8" />
                            <line x1="21" x2="16.65" y1="21" y2="16.65" />
                            <line x1="11" x2="11" y1="8" y2="14" />
                            <line x1="8" x2="14" y1="11" y2="11" />
                          </svg>
                          <span>Perbesar Bukti</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-center">
                      {/* Framed Preview Image Area */}
                      <div className="md:col-span-5 rounded-default border border-outline bg-surface-tint/40 p-3 flex items-center justify-center min-h-[156px]">
                        {selectedItem.bukti_url ? (
                          <img
                            src={selectedItem.bukti_url}
                            alt={`Bukti pembayaran ${selectedItem.nama_pengirim}`}
                            onClick={() =>
                              setZoomedBuktiUrl(selectedItem.bukti_url)
                            }
                            className="max-h-40 w-auto object-contain rounded-sm cursor-zoom-in"
                          />
                        ) : (
                          <div className="text-center p-3 flex flex-col items-center gap-1.5">
                            <span className="w-10 h-10 rounded-full bg-surface text-primary border border-outline inline-flex items-center justify-center">
                              <svg
                                width="18"
                                height="18"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
                                <path d="M8 7h8" />
                                <path d="M8 11h8" />
                              </svg>
                            </span>
                            <p className="font-label text-label-sm text-on-surface">
                              Catatan Serah Terima Tunai
                            </p>
                            <p className="text-xs text-on-surface-variant">
                              {selectedItem.keterangan ||
                                "Tanpa lampiran foto bukti"}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Verified Metadata */}
                      <div className="md:col-span-7 flex flex-col gap-3">
                        <div className="grid grid-cols-2 gap-gutter-sm">
                          <div className="rounded-default bg-surface-tint/60 border border-outline/70 p-2.5 flex flex-col gap-0.5">
                            <span className="font-label text-label-sm text-on-surface-variant">
                              Tanggal
                            </span>
                            <span className="font-title text-title-md text-on-surface tabular-nums">
                              {selectedItem.tanggal_formatted}
                            </span>
                          </div>
                          <div className="rounded-default bg-surface-tint/60 border border-outline/70 p-2.5 flex flex-col gap-0.5">
                            <span className="font-label text-label-sm text-on-surface-variant">
                              Metode Bayar
                            </span>
                            <span className="font-title text-title-md text-on-surface">
                              {selectedItem.mode_pembayaran === "Tunai"
                                ? "Tunai (2 Admin)"
                                : selectedItem.mode_pembayaran === "QRIS"
                                ? "QRIS Statis Grup"
                                : "Transfer Bank"}
                            </span>
                          </div>
                        </div>

                        {/* Category Lock Indicator */}
                        <div className="bg-[#ECFDF5] text-[#065F46] rounded-default p-3 flex items-start gap-2">
                          <svg
                            width="17"
                            height="17"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="shrink-0 mt-0.5"
                            aria-hidden="true"
                          >
                            <rect
                              width="18"
                              height="11"
                              x="3"
                              y="11"
                              rx="2"
                              ry="2"
                            />
                            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                          </svg>
                          <span className="font-label text-label-sm leading-snug">
                            Nominal otomatis masuk ke saldo{" "}
                            {getCategoryLockLabel(selectedItem.jenis_program)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Catatan Penolakan jika status Ditolak */}
                  {selectedItem.status_verifikasi === "Ditolak" &&
                    selectedItem.catatan_penolakan && (
                      <div className="rounded-default bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] p-3.5 font-label text-label-sm">
                        Alasan Penolakan: {selectedItem.catatan_penolakan}
                      </div>
                    )}

                  {/* Action Footer Bar (Hanya untuk item berstatus menunggu) */}
                  {isSelectedWaiting && (
                    <div className="pt-gutter-md border-t border-outline/80 flex flex-col gap-gutter-md">
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="catatan-tolak" className="sr-only">
                          Catatan alasan penolakan
                        </label>
                        <input
                          id="catatan-tolak"
                          type="text"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="Catatan alasan penolakan (wajib diisi jika menolak)..."
                          className="w-full rounded-default border border-outline bg-surface px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/80 focus:border-primary focus:ring-2 focus:ring-primary/20"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                        <button
                          type="button"
                          disabled={processing}
                          onClick={handleReject}
                          className="bg-surface hover:bg-[#FEF2F2] text-[#B91C1C] border border-[#FCA5A5] hover:border-[#F87171] rounded-default px-3.5 py-3 inline-flex items-center justify-center gap-1.5 font-label text-label-sm transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M18 6 6 18" />
                            <path d="m6 6 12 12" />
                          </svg>
                          <span>Tolak &amp; Minta Unggah Ulang</span>
                        </button>

                        <button
                          type="button"
                          disabled={processing || isSameAsAdmin1}
                          onClick={handleApprove}
                          className="bg-primary text-on-primary hover:bg-primary-deep rounded-default px-3.5 py-3 inline-flex items-center justify-center gap-1.5 font-label text-label-sm shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                            <polyline points="22 4 12 14.01 9 11.01" />
                          </svg>
                          <span>
                            {processing
                              ? "Memproses..."
                              : "ACC (Setujui) & Kirim Kuitansi"}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        </main>
      </div>

      {/* Modal Lightbox Zoom Bukti */}
      {zoomedBuktiUrl && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomedBuktiUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/75 backdrop-blur-xs cursor-zoom-out"
        >
          <img
            src={zoomedBuktiUrl}
            alt="Zoom Bukti Pembayaran"
            className="max-w-full max-h-[85vh] rounded-md shadow-2xl border-2 border-surface"
          />
        </div>
      )}
    </div>
  );
}
