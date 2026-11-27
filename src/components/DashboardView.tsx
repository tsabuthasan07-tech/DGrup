"use client";

import React, { useState, useRef, useMemo } from "react";
import Link from "next/link";
import {
  createGroup,
  joinGroup,
  signOut,
  markNotificationsRead,
} from "@/app/dashboard/actions";
import type { Database } from "@/types/database.types";

export type JenisKelompok = Database["public"]["Enums"]["jenis_kelompok_enum"];
export type Jabatan = Database["public"]["Enums"]["jabatan_enum"];
export type StatusPersetujuan =
  Database["public"]["Enums"]["status_persetujuan_enum"];
export type JenisProgram = Database["public"]["Enums"]["jenis_program_enum"];

export interface PosSaldoSummary {
  id_program: number;
  nama_program: string;
  jenis_program: JenisProgram;
  saldo: number;
  target_dana: number;
}

export interface TagihanAlertSummary {
  jumlah_tagihan_aktif: number;
  total_nominal_tagihan: number;
  periode_terdekat: string | null;
  status_terdekat: string | null;
  label_jatuh_tempo: string | null;
}

export interface MemberAvatarItem {
  id_pengguna: string;
  nama_lengkap: string;
  inisial: string;
}

export interface DashboardGroupItem {
  id_keanggotaan: number;
  id_kelompok: number;
  nama_kelompok: string;
  deskripsi: string | null;
  jenis_kelompok: JenisKelompok;
  kode_grup: string;
  tanggal_dibentuk: string;
  jabatan: Jabatan;
  status_persetujuan: StatusPersetujuan;
  tanggal_gabung: string;
  jumlah_anggota_aktif: number;
  anggota_avatars: MemberAvatarItem[];
  pos_saldo: PosSaldoSummary[];
  total_saldo_grup: number;
  tagihan_alert: TagihanAlertSummary | null;
}

export interface NotificationItem {
  id_notifikasi: number;
  isi_pesan: string;
  status_baca: "Terbaca" | "Belum";
  tanggal_kirim: string;
}

export interface DashboardUserProfile {
  id_pengguna: string;
  nama_lengkap: string;
  email: string;
  nim: string | null;
  inisial: string;
}

interface DashboardViewProps {
  userProfile: DashboardUserProfile;
  groups: DashboardGroupItem[];
  notifications: NotificationItem[];
}

type FilterTabType = "all" | "Kelas" | "Organisasi" | "Acara" | "Pending";

const AVATAR_STYLES = [
  "bg-primary-container text-on-primary-container",
  "bg-primary text-on-primary",
  "bg-surface-tint text-on-primary-container",
];

function formatRupiah(nominal: number): string {
  return (
    "Rp " +
    new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 0,
    }).format(nominal)
  );
}

/**
 * Ekstrak kode grup secara otomatis jika user menempelkan URL penuh
 */
function extractCodeFromInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      const url = new URL(trimmed);
      const codeParam =
        url.searchParams.get("kode") ||
        url.searchParams.get("code") ||
        url.searchParams.get("invite");
      if (codeParam) return codeParam.trim().toUpperCase();

      const segments = url.pathname.split("/").filter(Boolean);
      const lastSeg = segments[segments.length - 1];
      if (lastSeg) return lastSeg.trim().toUpperCase();
    }
  } catch {
    // Abaikan jika bukan URL valid
  }

  if (trimmed.includes("/")) {
    const parts = trimmed.split("/").filter(Boolean);
    const lastPart = parts[parts.length - 1];
    if (lastPart) {
      return lastPart.split("?")[0].trim().toUpperCase();
    }
  }

  return trimmed.toUpperCase();
}

export default function DashboardView({
  userProfile,
  groups,
  notifications,
}: DashboardViewProps) {
  // Search & Filter States
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<FilterTabType>("all");

  // Join Group Card States
  const [inviteCode, setInviteCode] = useState("");
  const [joiningLoading, setJoiningLoading] = useState(false);
  const [joinFeedback, setJoinFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const inviteInputRef = useRef<HTMLInputElement | null>(null);

  // Create Group Modal States
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [namaKelompokBaru, setNamaKelompokBaru] = useState("");
  const [jenisKelompokBaru, setJenisKelompokBaru] =
    useState<JenisKelompok>("Kelas");
  const [deskripsiBaru, setDeskripsiBaru] = useState("");
  const [creatingLoading, setCreatingLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Header Dropdown States
  const [isNotifOpen, setIsNotifOpen] = useState(false);

  // Hitung badge dan jumlah tab
  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => n.status_baca === "Belum").length,
    [notifications]
  );

  const pendingGroupsCount = useMemo(
    () => groups.filter((g) => g.status_persetujuan === "Menunggu").length,
    [groups]
  );

  const totalVisibleGroupsCount = useMemo(
    () => groups.filter((g) => g.status_persetujuan !== "Ditolak").length,
    [groups]
  );

  // Filter daftar grup secara real-time berdasarkan tab & pencarian
  const filteredGroups = useMemo(() => {
    return groups.filter((group) => {
      if (group.status_persetujuan === "Ditolak") return false;

      if (activeTab === "Pending") {
        if (group.status_persetujuan !== "Menunggu") return false;
      } else if (activeTab !== "all") {
        if (
          group.status_persetujuan !== "Aktif" ||
          group.jenis_kelompok !== activeTab
        ) {
          return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = group.nama_kelompok.toLowerCase().includes(q);
        const matchCode = group.kode_grup.toLowerCase().includes(q);
        return matchName || matchCode;
      }

      return true;
    });
  }, [groups, activeTab, searchQuery]);

  // Handler Fokus ke Input Kode Undangan
  const handleFocusInviteInput = () => {
    inviteInputRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
    setTimeout(() => {
      inviteInputRef.current?.focus();
    }, 150);
  };

  // Handler Input Kode Undangan (otomatis ekstrak kode dari URL penuh)
  const handleInviteInputChange = (val: string) => {
    if (
      val.includes("http://") ||
      val.includes("https://") ||
      val.includes("/")
    ) {
      setInviteCode(extractCodeFromInput(val));
    } else {
      setInviteCode(val.toUpperCase());
    }
  };

  // Handler Submit Ajukan Bergabung
  const handleJoinSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setJoinFeedback(null);

    const extracted = extractCodeFromInput(inviteCode);
    if (!extracted) {
      setJoinFeedback({
        type: "error",
        message: "Masukkan Kode Grup atau tempel Link Undangan terlebih dahulu.",
      });
      return;
    }

    setJoiningLoading(true);
    try {
      const formData = new FormData();
      formData.set("kode_undangan", extracted);
      const res = await joinGroup(formData);

      if (res.success) {
        setJoinFeedback({ type: "success", message: res.message });
        setInviteCode("");
      } else {
        setJoinFeedback({ type: "error", message: res.message });
      }
    } catch {
      setJoinFeedback({
        type: "error",
        message: "Terjadi gangguan jaringan saat mengajukan bergabung.",
      });
    } finally {
      setJoiningLoading(false);
    }
  };

  // Handler Submit Buat Grup Baru
  const handleCreateGroupSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    setCreateError(null);

    if (namaKelompokBaru.trim().length < 3) {
      setCreateError("Nama grup minimal harus 3 karakter.");
      return;
    }

    setCreatingLoading(true);
    try {
      const formData = new FormData();
      formData.set("nama_kelompok", namaKelompokBaru.trim());
      formData.set("jenis_kelompok", jenisKelompokBaru);
      formData.set("deskripsi", deskripsiBaru.trim());

      const res = await createGroup(formData);
      if (!res.success) {
        setCreateError(res.message);
        return;
      }

      setNamaKelompokBaru("");
      setJenisKelompokBaru("Kelas");
      setDeskripsiBaru("");
      setIsCreateModalOpen(false);
      setActiveTab("all");
      setJoinFeedback({
        type: "success",
        message: res.message,
      });
    } catch {
      setCreateError("Terjadi kesalahan saat menyimpan grup baru.");
    } finally {
      setCreatingLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-on-surface font-body antialiased flex flex-col">
      {/* 1. TOP APP HEADER BAR (Sticky) */}
      <header className="sticky top-0 z-40 bg-surface border-b border-outline">
        <div className="max-w-[1200px] mx-auto px-gutter-md sm:px-page-margin py-3 flex items-center justify-between gap-gutter-md">
          {/* Kiri: Logo Dompet Biru DGrup */}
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
            <span className="font-headline text-headline-md text-on-surface tracking-tight">
              DGrup
            </span>
          </Link>

          {/* Kanan: Search Bar, Notifikasi Bell dengan Badge Biru, Profil User & Tombol Logout */}
          <div className="flex items-center gap-gutter-sm sm:gap-gutter-md">
            {/* Global Search Bar */}
            <div className="hidden sm:flex items-center gap-2 bg-surface-tint/60 border border-outline rounded-default px-3 py-2 w-56 md:w-64 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-all">
              <svg
                width="18"
                height="18"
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
                id="group-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama grup..."
                aria-label="Cari nama grup"
                className="w-full border-0 bg-transparent p-0 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/80 focus:ring-0 focus:outline-none"
              />
            </div>

            {/* Notification Bell dengan Badge Biru */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsNotifOpen((prev) => !prev)}
                aria-label={`Notifikasi (${unreadNotifCount} baru)`}
                className="relative w-10 h-10 rounded-default bg-surface border border-outline hover:bg-surface-tint inline-flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
              >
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
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-primary text-on-primary inline-flex items-center justify-center font-label text-label-sm tabular-nums">
                    {unreadNotifCount}
                  </span>
                )}
              </button>

              {isNotifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-md bg-surface border border-outline shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-outline flex items-center justify-between bg-surface-tint/60">
                    <span className="font-title text-title-md text-on-surface">
                      Notifikasi ({unreadNotifCount} baru)
                    </span>
                    {unreadNotifCount > 0 && (
                      <form action={markNotificationsRead}>
                        <button
                          type="submit"
                          className="font-label text-label-sm text-primary hover:text-primary-deep cursor-pointer"
                        >
                          Tandai dibaca
                        </button>
                      </form>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-outline">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-body-md text-on-surface-variant">
                        Belum ada pemberitahuan terbaru.
                      </div>
                    ) : (
                      notifications.map((item) => (
                        <div
                          key={item.id_notifikasi}
                          className={`px-4 py-3 text-body-md ${
                            item.status_baca === "Belum"
                              ? "bg-surface-tint/50 font-medium"
                              : "bg-surface"
                          }`}
                        >
                          <p className="text-on-surface text-sm leading-snug">
                            {item.isi_pesan}
                          </p>
                          <span className="block mt-1 text-xs text-on-surface-variant">
                            {new Date(item.tanggal_kirim).toLocaleDateString(
                              "id-ID",
                              {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              }
                            )}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Avatar + Nama Lengkap + Tombol Logout */}
            <div className="inline-flex items-center gap-gutter-sm pl-gutter-sm border-l border-outline">
              <span className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container inline-flex items-center justify-center font-label text-label-lg shrink-0">
                {userProfile.inisial}
              </span>
              <span className="hidden md:inline font-label text-label-lg text-on-surface max-w-[160px] truncate">
                {userProfile.nama_lengkap}
              </span>

              <form action={signOut}>
                <button
                  type="submit"
                  title="Keluar dari akun"
                  aria-label="Keluar dari akun"
                  className="ml-1 inline-flex items-center gap-1.5 px-3 py-2 rounded-default border border-outline bg-surface hover:bg-danger-container hover:border-on-danger-container/30 text-on-surface-variant hover:text-on-danger-container font-label text-label-sm transition-colors cursor-pointer"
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
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" x2="9" y1="12" y2="12" />
                  </svg>
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-gutter-md sm:px-page-margin py-8 flex flex-col gap-gutter-xl">
        {/* Search Bar untuk Mobile */}
        <div className="flex sm:hidden items-center gap-2 bg-surface border border-outline rounded-default px-3 py-2.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
          <svg
            width="18"
            height="18"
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
            placeholder="Cari nama grup..."
            aria-label="Cari nama grup"
            className="w-full border-0 bg-transparent p-0 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/80 focus:ring-0 focus:outline-none"
          />
        </div>

        {/* 2. HEADER ACTION ROW */}
        <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
              Grup Kas Saya
            </h1>
            <p className="font-body text-body-md text-on-surface-variant text-pretty">
              Pantau seluruh kas kelas, organisasi, dan kepanitiaan Anda dalam satu tempat.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
            {/* Secondary outline blue button */}
            <button
              type="button"
              onClick={handleFocusInviteInput}
              className="inline-flex items-center justify-center gap-gutter-sm bg-surface text-primary border border-primary/40 hover:bg-surface-tint rounded-default px-gutter-md py-2.5 transition-colors cursor-pointer"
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
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
              <span className="font-label text-label-lg">
                Gabung via Kode / Link
              </span>
            </button>

            {/* Primary solid royal blue button */}
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setIsCreateModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary hover:bg-primary-deep rounded-default px-gutter-lg py-2.5 transition-colors shadow-sm cursor-pointer"
            >
              <span className="font-label text-label-lg">+ Buat Grup Baru</span>
            </button>
          </div>
        </section>

        {/* 3. COMPACT "GABUNG GRUP" INLINE CARD */}
        <section className="bg-surface-tint border-2 border-dashed border-primary/40 rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
          <form
            onSubmit={handleJoinSubmit}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm"
          >
            <div className="flex-1">
              <label htmlFor="invite-code-input" className="sr-only">
                Kode Grup atau Link Undangan
              </label>
              <input
                ref={inviteInputRef}
                id="invite-code-input"
                type="text"
                value={inviteCode}
                onChange={(e) => handleInviteInputChange(e.target.value)}
                placeholder="Masukkan Kode Grup atau tempel Link Undangan (contoh: SKY-2026)"
                className="w-full rounded-default border border-outline bg-surface px-4 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/80 focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={joiningLoading}
              className="inline-flex items-center justify-center bg-primary text-on-primary hover:bg-primary-deep rounded-default px-gutter-lg py-2.5 transition-colors shrink-0 shadow-sm disabled:opacity-60 cursor-pointer"
            >
              <span className="font-label text-label-lg">
                {joiningLoading ? "Mengajukan..." : "Ajukan Bergabung"}
              </span>
            </button>
          </form>

          <p className="font-label text-label-sm text-on-surface-variant flex items-center gap-1.5">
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
              <circle cx="12" cy="12" r="10" />
              <path d="M12 16v-4" />
              <path d="M12 8h.01" />
            </svg>
            <span>
              Keanggotaan akan aktif setelah disetujui oleh Admin Utama atau Co-Admin.
            </span>
          </p>

          {/* Pesan Sukses / Error */}
          {joinFeedback && (
            <div
              role="status"
              className={`mt-1 px-4 py-3 rounded-default border flex items-center justify-between gap-3 font-label text-label-lg ${
                joinFeedback.type === "success"
                  ? "bg-success-container border-on-success-container/20 text-on-success-container"
                  : "bg-danger-container border-on-danger-container/20 text-on-danger-container"
              }`}
            >
              <span>{joinFeedback.message}</span>
              <button
                type="button"
                onClick={() => setJoinFeedback(null)}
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
        </section>

        {/* 4. FILTER TABS + 5. RESPONSIVE 3-COLUMN GROUP CARDS GRID */}
        <section className="flex flex-col gap-gutter-lg">
          <div
            role="tablist"
            aria-label="Filter grup kas"
            className="flex flex-wrap items-center gap-gutter-sm border-b border-outline pb-3"
          >
            {(
              [
                {
                  id: "all" as FilterTabType,
                  label: `Semua Grup (${totalVisibleGroupsCount})`,
                },
                { id: "Kelas" as FilterTabType, label: "Kelas" },
                { id: "Organisasi" as FilterTabType, label: "Organisasi" },
                { id: "Acara" as FilterTabType, label: "Acara" },
                {
                  id: "Pending" as FilterTabType,
                  label: `Menunggu Persetujuan (${pendingGroupsCount})`,
                },
              ] as const
            ).map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2 rounded-full font-label text-label-lg transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-primary text-on-primary"
                      : "bg-surface text-on-surface-variant border border-outline hover:bg-surface-tint"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Grid Kartu atau Empty State */}
          {filteredGroups.length === 0 ? (
            <div className="bg-surface border border-outline rounded-md p-10 sm:p-14 text-center flex flex-col items-center justify-center gap-4 shadow-sm">
              <span className="w-14 h-14 rounded-full bg-surface-tint border border-primary-container text-primary inline-flex items-center justify-center">
                <svg
                  width="26"
                  height="26"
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
              </span>

              <div className="max-w-md flex flex-col gap-1">
                <h2 className="font-title text-title-lg text-on-surface">
                  {groups.length === 0
                    ? "Anda Belum Tergabung di Grup Kas Mana Pun"
                    : "Tidak Ada Grup yang Sesuai"}
                </h2>
                <p className="font-body text-body-md text-on-surface-variant">
                  {groups.length === 0
                    ? "Buat grup kas baru untuk kelas, organisasi, atau kepanitiaan Anda, atau ajukan bergabung menggunakan kode undangan."
                    : "Coba ubah kata kunci pencarian atau pilih tab filter grup lainnya."}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-gutter-sm mt-1">
                {groups.length === 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setCreateError(null);
                        setIsCreateModalOpen(true);
                      }}
                      className="inline-flex items-center justify-center bg-primary text-on-primary hover:bg-primary-deep rounded-default px-gutter-lg py-2.5 font-label text-label-lg shadow-sm transition-colors cursor-pointer"
                    >
                      + Buat Grup Baru
                    </button>
                    <button
                      type="button"
                      onClick={handleFocusInviteInput}
                      className="inline-flex items-center justify-center bg-surface text-primary border border-primary/40 hover:bg-surface-tint rounded-default px-gutter-md py-2.5 font-label text-label-lg transition-colors cursor-pointer"
                    >
                      Gabung via Kode
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("all");
                      setSearchQuery("");
                    }}
                    className="inline-flex items-center justify-center bg-surface text-on-surface border border-outline hover:bg-surface-tint rounded-default px-gutter-md py-2 font-label text-label-lg transition-colors cursor-pointer"
                  >
                    Tampilkan Semua Grup
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div
              id="groups-grid"
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch"
            >
              {filteredGroups.map((group) => {
                const isPending = group.status_persetujuan === "Menunggu";

                if (isPending) {
                  /* KARTU PENDING (Menunggu ACC Admin) */
                  return (
                    <article
                      key={group.id_keanggotaan}
                      className="bg-surface/80 border border-outline/90 rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md h-full"
                    >
                      <div className="flex flex-col gap-gutter-md">
                        <div className="flex items-center justify-between gap-gutter-sm">
                          <span className="inline-flex items-center rounded-full bg-surface-tint text-on-surface-variant border border-outline px-3 py-1 font-label text-label-sm">
                            {group.jenis_kelompok}
                          </span>
                          <span className="inline-flex items-center rounded-full bg-warning-container text-on-warning-container px-3 py-1 font-label text-label-sm">
                            Menunggu ACC Admin
                          </span>
                        </div>

                        <h2 className="font-title text-title-lg text-on-surface">
                          {group.nama_kelompok}
                        </h2>

                        <p className="font-body text-body-md text-on-surface-variant">
                          Permintaan bergabung telah dikirim dan sedang menunggu persetujuan Admin Utama.
                        </p>
                      </div>

                      <div className="pt-2">
                        <button
                          type="button"
                          disabled
                          className="w-full inline-flex items-center justify-center gap-gutter-sm bg-surface-tint text-on-surface-variant border border-outline rounded-default px-gutter-md py-2.5 cursor-not-allowed"
                        >
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M5 22h14" />
                            <path d="M5 2h14" />
                            <path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22" />
                            <path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2" />
                          </svg>
                          <span className="font-label text-label-lg">
                            Menunggu Konfirmasi
                          </span>
                        </button>
                      </div>
                    </article>
                  );
                }

                /* KARTU AKTIF */
                const isAnggotaWithBill =
                  group.jabatan === "Anggota" &&
                  group.tagihan_alert &&
                  group.tagihan_alert.jumlah_tagihan_aktif > 0;

                const visibleAvatars = group.anggota_avatars.slice(0, 3);
                const extraCount = Math.max(
                  0,
                  group.jumlah_anggota_aktif - visibleAvatars.length
                );

                return (
                  <article
                    key={group.id_keanggotaan}
                    className="bg-surface border border-outline rounded-md p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md h-full"
                  >
                    <div className="flex flex-col gap-gutter-md">
                      {/* Badge Kategori & Peran */}
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <span
                          className={`inline-flex items-center rounded-full px-3 py-1 font-label text-label-sm ${
                            group.jenis_kelompok === "Kelas"
                              ? "bg-primary-container text-on-primary-container"
                              : "bg-surface-tint text-primary border border-primary-container"
                          }`}
                        >
                          {group.jenis_kelompok}
                        </span>

                        <span
                          className={`inline-flex items-center rounded-full px-3 py-1 font-label text-label-sm ${
                            group.jabatan === "Admin Utama"
                              ? "bg-primary text-on-primary"
                              : group.jabatan === "Co-Admin"
                              ? "bg-primary-container text-on-primary-container"
                              : "bg-surface-tint text-on-surface-variant border border-outline"
                          }`}
                        >
                          {group.jabatan}
                        </span>
                      </div>

                      {/* Nama Grup */}
                      <h2 className="font-title text-title-lg text-on-surface">
                        {group.nama_kelompok}
                      </h2>

                      {/* Kotak Ringkasan Saldo ATAU Kotak Peringatan Tagihan (untuk Anggota) */}
                      {isAnggotaWithBill && group.tagihan_alert ? (
                        <div className="flex items-center justify-between bg-warning-container/60 border border-warning-container rounded-default p-3">
                          <span className="font-label text-label-sm text-on-warning-container flex items-center gap-1.5">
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
                              <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                              <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                            </svg>
                            <span>Status Tagihan</span>
                          </span>
                          <span className="inline-flex items-center rounded-full bg-warning-container text-on-warning-container px-2.5 py-0.5 font-label text-label-sm tabular-nums">
                            {group.tagihan_alert.jumlah_tagihan_aktif} Tagihan{" "}
                            {group.tagihan_alert.label_jatuh_tempo || ""}
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2 bg-surface-tint/70 border border-primary-container/60 rounded-default p-3">
                          {group.pos_saldo.length > 0 ? (
                            group.pos_saldo.slice(0, 2).map((pos, idx) => (
                              <div
                                key={pos.id_program}
                                className={`flex items-center justify-between gap-2 ${
                                  idx > 0 ? "pt-2 border-t border-outline/60" : ""
                                }`}
                              >
                                <span className="font-label text-label-sm text-on-surface-variant truncate">
                                  {pos.nama_program}
                                </span>
                                <span
                                  className={`font-label text-label-lg tabular-nums shrink-0 ${
                                    idx === 1 ? "text-primary" : "text-on-surface"
                                  }`}
                                >
                                  {formatRupiah(pos.saldo)}
                                </span>
                              </div>
                            ))
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-label text-label-sm text-on-surface-variant">
                                Saldo Kas Grup
                              </span>
                              <span className="font-label text-label-lg text-on-surface tabular-nums">
                                {formatRupiah(group.total_saldo_grup)}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Footer Kartu Aktif: Deretan Avatar Anggota + Tombol Buka Dashboard */}
                    <div className="flex flex-col gap-gutter-md pt-2">
                      {!isAnggotaWithBill && (
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            {visibleAvatars.map((member, idx) => (
                              <span
                                key={member.id_pengguna}
                                title={member.nama_lengkap}
                                className={`w-7 h-7 rounded-full inline-flex items-center justify-center font-label text-label-sm ${
                                  AVATAR_STYLES[idx % AVATAR_STYLES.length]
                                }`}
                              >
                                {member.inisial}
                              </span>
                            ))}
                            {extraCount > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-surface-tint text-on-primary-container font-label text-label-sm tabular-nums">
                                +{extraCount}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-xs text-on-surface-variant">
                            {group.kode_grup}
                          </span>
                        </div>
                      )}

                      <Link
                        href={`/dashboard/grup/${group.id_kelompok}`}
                        className="w-full inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary hover:bg-primary-deep rounded-default px-gutter-md py-2.5 transition-colors"
                      >
                        <span className="font-label text-label-lg">
                          Buka Dashboard
                        </span>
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
                          <path d="M5 12h14" />
                          <path d="m12 5 7 7-7 7" />
                        </svg>
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* 6. MODAL "+ BUAT GRUP BARU" */}
      {isCreateModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-buat-grup-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg bg-surface rounded-xl border border-outline shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-surface-tint border-b border-outline flex items-center justify-between">
              <div>
                <h2
                  id="modal-buat-grup-title"
                  className="font-headline text-title-lg text-on-surface"
                >
                  Buat Grup Kas Baru
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Anda otomatis menjadi Admin Utama dengan kode undangan unik.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                aria-label="Tutup modal"
                className="w-8 h-8 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface inline-flex items-center justify-center cursor-pointer"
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
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            <form
              onSubmit={handleCreateGroupSubmit}
              className="p-6 flex flex-col gap-4"
            >
              {createError && (
                <div
                  role="alert"
                  className="p-3 rounded-default bg-danger-container border border-on-danger-container/20 text-on-danger-container font-label text-label-lg"
                >
                  {createError}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="nama_kelompok"
                  className="font-label text-label-lg text-on-surface"
                >
                  Nama Grup Kas
                </label>
                <input
                  id="nama_kelompok"
                  name="nama_kelompok"
                  type="text"
                  required
                  value={namaKelompokBaru}
                  onChange={(e) => setNamaKelompokBaru(e.target.value)}
                  placeholder="Contoh: Kelas Sky Explorer / UKM Nafilah"
                  className="w-full px-3.5 py-2.5 rounded-default border border-outline bg-surface text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-surface">
                  Kategori
                </span>
                <div className="grid grid-cols-3 gap-2.5">
                  {(["Kelas", "Organisasi", "Acara"] as const).map((kat) => {
                    const selected = jenisKelompokBaru === kat;
                    return (
                      <button
                        key={kat}
                        type="button"
                        onClick={() => setJenisKelompokBaru(kat)}
                        className={`py-2.5 px-3 rounded-default border font-label text-label-lg transition-colors cursor-pointer ${
                          selected
                            ? "bg-primary-container text-on-primary-container border-primary"
                            : "bg-surface text-on-surface-variant border-outline hover:bg-surface-tint"
                        }`}
                      >
                        {kat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="deskripsi_kelompok"
                  className="font-label text-label-lg text-on-surface"
                >
                  Deskripsi Singkat (Opsional)
                </label>
                <textarea
                  id="deskripsi_kelompok"
                  name="deskripsi"
                  rows={3}
                  value={deskripsiBaru}
                  onChange={(e) => setDeskripsiBaru(e.target.value)}
                  placeholder="Tuliskan keterangan iuran rutin, cicilan barang, atau tujuan kas kelompok..."
                  className="w-full px-3.5 py-2.5 rounded-default border border-outline bg-surface text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-outline mt-1">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2.5 rounded-default border border-outline bg-surface hover:bg-surface-tint text-on-surface-variant font-label text-label-lg transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creatingLoading}
                  className="inline-flex items-center justify-center bg-primary hover:bg-primary-deep text-on-primary rounded-default px-5 py-2.5 font-label text-label-lg shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {creatingLoading ? "Menyimpan..." : "Simpan & Buat Grup"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
