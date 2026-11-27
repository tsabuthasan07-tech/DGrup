"use client";

import React, { useState, useMemo, useRef } from "react";
import Link from "next/link";
import {
  approveJoinRequest,
  regenerateInviteCode,
  rejectJoinRequest,
  updateGroupSettings,
  updateMemberRole,
} from "@/app/dashboard/grup/[id]/anggota/actions";
import type { Database } from "@/types/database.types";

type JenisKelompok = Database["public"]["Enums"]["jenis_kelompok_enum"];
type Jabatan = Database["public"]["Enums"]["jabatan_enum"];

export interface MembersGroupSwitcherItem {
  id_kelompok: number;
  nama_kelompok: string;
  jenis_kelompok: JenisKelompok;
  inisial: string;
}

export interface PendingJoinRequestRow {
  id_keanggotaan: number;
  nama_lengkap: string;
  inisial: string;
  nim: string | null;
  no_hp: string | null;
}

export interface ActiveMemberRow {
  id_keanggotaan: number;
  id_pengguna: string;
  nama_lengkap: string;
  nim: string | null;
  no_hp: string | null;
  email: string;
  tanggal_gabung_label: string;
  jabatan: Jabatan;
}

interface GroupMembersSettingsViewProps {
  group: {
    id_kelompok: number;
    nama_kelompok: string;
    jenis_kelompok: JenisKelompok;
    kode_grup: string;
    qris_url: string | null;
    inisial: string;
  };
  inviteBaseUrl: string;
  currentUserRole: Jabatan;
  switcherGroups: MembersGroupSwitcherItem[];
  pendingRequests: PendingJoinRequestRow[];
  activeMembers: ActiveMemberRow[];
  pendingVerificationCount: number;
  unreadNotifCount: number;
}

type RoleFilterType = "all" | "admin" | "member";

export default function GroupMembersSettingsView({
  group,
  inviteBaseUrl,
  currentUserRole,
  switcherGroups,
  pendingRequests,
  activeMembers,
  pendingVerificationCount,
  unreadNotifCount,
}: GroupMembersSettingsViewProps) {
  const isAdmin =
    currentUserRole === "Admin Utama" || currentUserRole === "Co-Admin";
  const isMainAdmin = currentUserRole === "Admin Utama";

  // Topbar states
  const [globalSearch, setGlobalSearch] = useState("");
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);

  // Directory filters
  const [memberSearch, setMemberSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilterType>("all");

  // Invite & Copy states
  const [inviteCode, setInviteCode] = useState(group.kode_grup);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  // Group Settings form states
  const [groupName, setGroupName] = useState(group.nama_kelompok);
  const [groupType, setGroupType] = useState<JenisKelompok>(
    group.jenis_kelompok
  );
  const [qrisPreviewUrl, setQrisPreviewUrl] = useState<string | null>(
    group.qris_url
  );
  const [selectedQrisFile, setSelectedQrisFile] = useState<File | null>(null);
  const qrisInputRef = useRef<HTMLInputElement | null>(null);

  // Action loading & feedback
  const [busyId, setBusyId] = useState<number | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const inviteUrl = `${inviteBaseUrl}/join/${inviteCode}`;

  // Hitung jumlah pill filter peran
  const roleCounts = useMemo(() => {
    const adminCount = activeMembers.filter(
      (m) => m.jabatan === "Admin Utama" || m.jabatan === "Co-Admin"
    ).length;
    const memberCount = activeMembers.filter(
      (m) => m.jabatan === "Anggota"
    ).length;
    return {
      all: activeMembers.length,
      admin: adminCount,
      member: memberCount,
    };
  }, [activeMembers]);

  // Filter baris direktori anggota secara real-time
  const filteredMembers = useMemo(() => {
    const q = (memberSearch || globalSearch).toLowerCase().trim();
    return activeMembers.filter((m) => {
      const isRowAdmin =
        m.jabatan === "Admin Utama" || m.jabatan === "Co-Admin";
      if (roleFilter === "admin" && !isRowAdmin) return false;
      if (roleFilter === "member" && isRowAdmin) return false;

      if (q) {
        return (
          m.nama_lengkap.toLowerCase().includes(q) ||
          (m.nim && m.nim.toLowerCase().includes(q)) ||
          m.email.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activeMembers, memberSearch, globalSearch, roleFilter]);

  // Handlers: Join Requests
  const handleApproveRequest = async (memberId: number) => {
    setBusyId(memberId);
    setFeedback(null);
    try {
      const res = await approveJoinRequest(group.id_kelompok, memberId);
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectRequest = async (memberId: number) => {
    setBusyId(memberId);
    setFeedback(null);
    try {
      const res = await rejectJoinRequest(group.id_kelompok, memberId);
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });
    } finally {
      setBusyId(null);
    }
  };

  // Handler: Ubah Peran Anggota (Admin Utama Only)
  const handleToggleRole = async (
    memberId: number,
    targetRole: "Co-Admin" | "Anggota"
  ) => {
    setBusyId(memberId);
    setFeedback(null);
    try {
      const res = await updateMemberRole(
        group.id_kelompok,
        memberId,
        targetRole
      );
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });
    } finally {
      setBusyId(null);
    }
  };

  // Handlers: Invite Code & Link
  const handleCopyCode = () => {
    navigator.clipboard.writeText(inviteCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(inviteUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleRegenerateCode = async () => {
    setRegenerating(true);
    setFeedback(null);
    try {
      const res = await regenerateInviteCode(group.id_kelompok);
      if (res.success && res.newCode) {
        setInviteCode(res.newCode);
      }
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });
    } finally {
      setRegenerating(false);
    }
  };

  // Handler: Pilih File QRIS Baru (Pratinjau Instan)
  const handleQrisFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/jpg"].includes(file.type)) {
      setFeedback({
        type: "error",
        message: "Format gambar QRIS harus JPG atau PNG.",
      });
      e.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFeedback({
        type: "error",
        message: "Ukuran gambar QRIS maksimal 2 MB.",
      });
      e.target.value = "";
      return;
    }
    setSelectedQrisFile(file);
    const localUrl = URL.createObjectURL(file);
    setQrisPreviewUrl(localUrl);
  };

  // Handler: Simpan Pengaturan Grup & QRIS
  const handleSaveSettings = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingSettings(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.set("nama_kelompok", groupName.trim());
      formData.set("jenis_kelompok", groupType);
      if (selectedQrisFile) {
        formData.set("qris_file", selectedQrisFile);
      }
      const res = await updateGroupSettings(group.id_kelompok, formData);
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });
      if (res.success) {
        setSelectedQrisFile(null);
      }
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="bg-[#F8FAFC] text-on-surface font-body antialiased min-h-screen p-gutter-sm sm:p-gutter-lg">
      {/* Rounded White App Shell */}
      <div className="max-w-[1280px] mx-auto bg-surface rounded-xl border border-outline/80 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.06)] p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-lg">
        {/* 1. CONSISTENT DGRUP TOP NAVIGATION BAR (Anggota Active) */}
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

            {isAdmin && (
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
            )}

            <Link
              href={`/dashboard/grup/${group.id_kelompok}/transaksi#panel-ekspor-lpj`}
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
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
              <span>Anggota</span>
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
                      href={`/dashboard/grup/${g.id_kelompok}/anggota`}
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

        {/* 2. TWO-COLUMN LAYOUT (Left 62%, Right 38%) */}
        <main className="grid grid-cols-1 lg:grid-cols-[minmax(0,62%)_minmax(0,1fr)] gap-gutter-lg items-start">
          {/* LEFT COLUMN (62%) */}
          <div className="flex flex-col gap-gutter-lg">
            {/* LEFT TOP: Permintaan Gabung Grup (Khusus Admin Utama & Co-Admin) */}
            {isAdmin && (
              <section className="rounded-lg border-2 border-primary-container bg-surface p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-1">
                  <h1 className="font-headline text-title-lg text-on-surface tabular-nums">
                    Permintaan Gabung Grup ({pendingRequests.length})
                  </h1>
                  <p className="font-body text-body-md text-on-surface-variant text-pretty">
                    Setujui mahasiswa yang memasukkan kode grup sebelum mereka bisa melihat saldo.
                  </p>
                </div>

                {pendingRequests.length === 0 ? (
                  <div className="rounded-md border border-dashed border-outline bg-surface-tint/40 p-4 text-center">
                    <p className="font-body text-label-sm text-on-surface-variant">
                      Tidak ada permintaan bergabung yang menunggu persetujuan saat ini.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-gutter-sm">
                    {pendingRequests.map((req) => (
                      <div
                        key={req.id_keanggotaan}
                        className="rounded-md border border-outline bg-surface-tint/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container shrink-0 inline-flex items-center justify-center font-label text-label-sm">
                            {req.inisial}
                          </span>
                          <p className="font-title text-title-md text-on-surface tabular-nums truncate">
                            {req.nama_lengkap}
                            {(req.nim || req.no_hp) && (
                              <span className="font-normal text-on-surface-variant text-sm">
                                {" "}
                                ({req.nim ? `NIM ${req.nim}` : ""}
                                {req.nim && req.no_hp ? " • " : ""}
                                {req.no_hp ? `+${req.no_hp}` : ""})
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyId === req.id_keanggotaan}
                            onClick={() =>
                              handleRejectRequest(req.id_keanggotaan)
                            }
                            className="rounded-default border border-outline bg-surface text-on-surface-variant hover:text-on-surface px-3 py-1.5 font-label text-label-sm transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            Tolak
                          </button>
                          <button
                            type="button"
                            disabled={busyId === req.id_keanggotaan}
                            onClick={() =>
                              handleApproveRequest(req.id_keanggotaan)
                            }
                            className="rounded-default bg-primary text-on-primary hover:bg-primary-deep px-3 py-1.5 font-label text-label-sm shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            {busyId === req.id_keanggotaan
                              ? "Memproses..."
                              : "Setujui Anggota"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* LEFT BOTTOM: Direktori Anggota & Multi-Admin */}
            <section className="rounded-lg border border-outline bg-surface overflow-hidden flex flex-col">
              {/* Toolbar */}
              <div className="p-gutter-md border-b border-outline/80 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
                <div className="flex-1 flex items-center gap-2 bg-surface-tint/60 border border-outline rounded-default px-3 py-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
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
                    placeholder="Cari nama atau NIM..."
                    aria-label="Cari nama atau NIM"
                    className="w-full border-0 bg-transparent p-0 font-body text-label-sm text-on-surface placeholder:text-on-surface-variant/80 focus:ring-0 focus:outline-none"
                  />
                </div>

                {/* Role Filter Pills */}
                <div
                  role="tablist"
                  aria-label="Filter Peran Anggota"
                  className="flex flex-wrap items-center gap-1.5 shrink-0"
                >
                  {(
                    [
                      {
                        id: "all" as RoleFilterType,
                        label: `Semua ${roleCounts.all}`,
                      },
                      {
                        id: "admin" as RoleFilterType,
                        label: `Admin ${roleCounts.admin}`,
                      },
                      {
                        id: "member" as RoleFilterType,
                        label: `Anggota ${roleCounts.member}`,
                      },
                    ] as const
                  ).map((tab) => {
                    const selected = roleFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setRoleFilter(tab.id)}
                        className={`rounded-full px-3 py-1.5 font-label text-label-sm tabular-nums transition-colors cursor-pointer ${
                          selected
                            ? "bg-primary text-on-primary shadow-sm"
                            : "bg-surface-tint border border-outline text-on-surface-variant hover:text-on-surface"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Directory Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-tint/60 border-b border-outline">
                      <th
                        scope="col"
                        className="py-3 px-3 font-label text-label-sm text-on-surface-variant whitespace-nowrap"
                      >
                        Nama &amp; NIM
                      </th>
                      <th
                        scope="col"
                        className="py-3 px-3 font-label text-label-sm text-on-surface-variant whitespace-nowrap"
                      >
                        WhatsApp / Email
                      </th>
                      <th
                        scope="col"
                        className="py-3 px-3 font-label text-label-sm text-on-surface-variant whitespace-nowrap"
                      >
                        Tgl Gabung
                      </th>
                      <th
                        scope="col"
                        className="py-3 px-3 font-label text-label-sm text-on-surface-variant whitespace-nowrap"
                      >
                        Peran
                      </th>
                      {isMainAdmin && (
                        <th
                          scope="col"
                          className="py-3 px-3 font-label text-label-sm text-on-surface-variant text-right whitespace-nowrap"
                        >
                          Kelola
                        </th>
                      )}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-outline/70">
                    {filteredMembers.length === 0 ? (
                      <tr>
                        <td
                          colSpan={isMainAdmin ? 5 : 4}
                          className="py-8 px-4 text-center font-body text-body-md text-on-surface-variant"
                        >
                          Tidak ada anggota yang cocok dengan pencarian.
                        </td>
                      </tr>
                    ) : (
                      filteredMembers.map((member) => (
                        <tr
                          key={member.id_keanggotaan}
                          className="hover:bg-surface-tint/40 transition-colors"
                        >
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <div className="flex flex-col">
                              <span className="font-title text-title-md text-on-surface">
                                {member.nama_lengkap}
                              </span>
                              <span className="font-body text-label-sm text-on-surface-variant tabular-nums">
                                {member.nim ? `NIM ${member.nim}` : "-"}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <div className="flex flex-col">
                              <span className="font-body text-label-sm text-on-surface tabular-nums">
                                {member.no_hp ? `+${member.no_hp}` : "-"}
                              </span>
                              <span className="font-body text-label-sm text-on-surface-variant">
                                {member.email}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-3 font-body text-label-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                            {member.tanggal_gabung_label}
                          </td>

                          <td className="py-3.5 px-3 whitespace-nowrap">
                            {member.jabatan === "Admin Utama" ? (
                              <span className="inline-flex items-center rounded-full bg-primary text-on-primary px-2.5 py-1 font-label text-label-sm">
                                Admin Utama (Bendahara)
                              </span>
                            ) : member.jabatan === "Co-Admin" ? (
                              <span className="inline-flex items-center rounded-full bg-surface-tint border border-primary-container text-on-primary-container px-2.5 py-1 font-label text-label-sm">
                                Co-Admin (Maker-Checker)
                              </span>
                            ) : (
                              <span className="bg-[#F1F5F9] text-[#334155] inline-flex items-center rounded-full px-2.5 py-1 font-label text-label-sm">
                                Anggota
                              </span>
                            )}
                          </td>

                          {isMainAdmin && (
                            <td className="py-3.5 px-3 text-right whitespace-nowrap">
                              {member.jabatan === "Admin Utama" ? (
                                <span className="font-label text-label-sm text-on-surface-variant">
                                  —
                                </span>
                              ) : member.jabatan === "Co-Admin" ? (
                                <button
                                  type="button"
                                  disabled={busyId === member.id_keanggotaan}
                                  onClick={() =>
                                    handleToggleRole(
                                      member.id_keanggotaan,
                                      "Anggota"
                                    )
                                  }
                                  className="rounded-default border border-outline bg-surface text-on-surface-variant hover:text-on-surface px-2.5 py-1 font-label text-label-sm transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                  Turunkan
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busyId === member.id_keanggotaan}
                                  onClick={() =>
                                    handleToggleRole(
                                      member.id_keanggotaan,
                                      "Co-Admin"
                                    )
                                  }
                                  className="font-label text-label-sm text-primary hover:text-primary-deep rounded-sm px-1.5 py-1 disabled:opacity-50 cursor-pointer"
                                >
                                  Jadikan Co-Admin
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN (38%): Invite Code & Group/QRIS Settings */}
          <aside className="flex flex-col gap-gutter-lg">
            {/* RIGHT TOP: Undang Anggota ke Grup */}
            <section className="rounded-lg border border-outline bg-surface p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-headline text-title-lg text-on-surface">
                Undang Anggota ke Grup
              </h2>

              {/* Highlighted Soft-Blue Box */}
              <div className="rounded-md bg-surface-tint border border-primary-container p-gutter-md flex items-center justify-between gap-gutter-sm">
                <span className="font-mono text-headline-md font-bold text-primary tracking-wider tabular-nums">
                  {inviteCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1.5 rounded-default bg-surface border border-primary-container text-primary hover:bg-primary-container/60 px-3 py-2 font-label text-label-sm transition-colors cursor-pointer"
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
                    {copiedCode ? (
                      <path d="M20 6 9 17l-5-5" />
                    ) : (
                      <>
                        <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                        <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                      </>
                    )}
                  </svg>
                  <span>{copiedCode ? "Tersalin!" : "Salin Kode"}</span>
                </button>
              </div>

              {/* Invite URL Field */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={inviteUrl}
                    aria-label="Tautan undangan grup"
                    className="flex-1 min-w-0 rounded-default border border-outline bg-surface-tint/40 px-3 py-2 font-body text-label-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-default bg-primary text-on-primary hover:bg-primary-deep px-3 py-2 font-label text-label-sm shadow-sm transition-colors cursor-pointer"
                  >
                    <span>{copiedLink ? "Tersalin!" : "Salin Link"}</span>
                  </button>
                </div>

                {isAdmin && (
                  <div>
                    <button
                      type="button"
                      disabled={regenerating}
                      onClick={handleRegenerateCode}
                      className="inline-flex items-center gap-1 font-label text-label-sm text-on-surface-variant hover:text-primary rounded-sm disabled:opacity-50 cursor-pointer"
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
                        <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
                        <path d="M21 3v5h-5" />
                        <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
                        <path d="M8 16H3v5" />
                      </svg>
                      <span>
                        {regenerating ? "Membuat ulang..." : "Buat Ulang Kode"}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* RIGHT BOTTOM: Info Grup & QRIS Statis */}
            <section className="rounded-lg border border-outline bg-surface p-gutter-md sm:p-gutter-lg">
              <form
                onSubmit={handleSaveSettings}
                className="flex flex-col gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-sm">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="group-name"
                      className="font-label text-label-lg text-on-surface"
                    >
                      Nama Grup
                    </label>
                    <input
                      id="group-name"
                      type="text"
                      value={groupName}
                      disabled={!isAdmin}
                      onChange={(e) => setGroupName(e.target.value)}
                      className="w-full rounded-default border border-outline bg-surface px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:bg-surface-tint/40 disabled:text-on-surface-variant"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="group-type"
                      className="font-label text-label-lg text-on-surface"
                    >
                      Jenis Grup
                    </label>
                    <select
                      id="group-type"
                      value={groupType}
                      disabled={!isAdmin}
                      onChange={(e) =>
                        setGroupType(e.target.value as JenisKelompok)
                      }
                      className="w-full rounded-default border border-outline bg-surface px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:bg-surface-tint/40 disabled:text-on-surface-variant"
                    >
                      <option value="Kelas">Kelas</option>
                      <option value="Organisasi">Organisasi</option>
                      <option value="Acara">Acara</option>
                    </select>
                  </div>
                </div>

                {/* Static QRIS Manager */}
                <div className="pt-gutter-sm border-t border-outline/80 flex flex-col gap-gutter-sm">
                  <div className="flex items-start gap-gutter-md">
                    {/* Framed QRIS Preview Thumbnail */}
                    <div className="w-20 h-20 rounded-default border border-outline bg-surface-tint/40 p-1.5 shrink-0 flex items-center justify-center overflow-hidden">
                      {qrisPreviewUrl ? (
                        <img
                          src={qrisPreviewUrl}
                          alt="Thumbnail QRIS Statis Grup"
                          className="w-full h-full object-contain rounded-xs"
                        />
                      ) : (
                        <span className="text-[11px] font-label text-on-surface-variant text-center leading-tight">
                          Belum Ada QRIS
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-2">
                      {isAdmin && (
                        <>
                          <input
                            ref={qrisInputRef}
                            type="file"
                            accept="image/jpeg,image/png"
                            onChange={handleQrisFileChange}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => qrisInputRef.current?.click()}
                            className="inline-flex items-center justify-center gap-1.5 rounded-default border border-primary bg-surface text-primary hover:bg-surface-tint px-3 py-2 font-label text-label-sm transition-colors self-start cursor-pointer"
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
                              <rect width="5" height="5" x="3" y="3" rx="1" />
                              <rect width="5" height="5" x="16" y="3" rx="1" />
                              <rect width="5" height="5" x="3" y="16" rx="1" />
                              <path d="M21 16h-3a2 2 0 0 0-2 2v3" />
                            </svg>
                            <span>Ganti Gambar QRIS</span>
                          </button>
                        </>
                      )}
                      <p className="font-body text-label-sm text-on-surface-variant text-pretty leading-relaxed">
                        Gambar QRIS statis ditampilkan ke seluruh anggota tanpa potongan biaya (Rp0).
                      </p>
                    </div>
                  </div>
                </div>

                {/* Bottom Right Solid Royal Blue CTA (Khusus Admin) */}
                {isAdmin && (
                  <div className="pt-gutter-sm flex justify-end">
                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="inline-flex items-center justify-center gap-1.5 rounded-default bg-primary text-on-primary hover:bg-primary-deep px-5 py-2.5 font-label text-label-lg shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <span>
                        {savingSettings ? "Menyimpan..." : "Simpan Perubahan"}
                      </span>
                    </button>
                  </div>
                )}
              </form>
            </section>
          </aside>
        </main>
      </div>
    </div>
  );
}
