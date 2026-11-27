"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "@/app/dashboard/grup/[id]/notifikasi/actions";
import type { Database } from "@/types/database.types";

type JenisKelompok = Database["public"]["Enums"]["jenis_kelompok_enum"];
type Jabatan = Database["public"]["Enums"]["jabatan_enum"];

export interface NotifGroupSwitcherItem {
  id_kelompok: number;
  nama_kelompok: string;
  jenis_kelompok: JenisKelompok;
  inisial: string;
}

export interface WaReminderItem {
  id_tagihan: number;
  nama_anggota: string;
  inisial: string;
  no_hp: string | null;
  nama_tagihan: string;
  nominal: number;
  status_label: string;
  is_overdue: boolean;
}

export interface InAppNotificationItem {
  id_notifikasi: number;
  judul: string;
  isi_pesan: string;
  is_unread: boolean;
  waktu_relatif: string;
}

interface GroupNotificationsViewProps {
  group: {
    id_kelompok: number;
    nama_kelompok: string;
    jenis_kelompok: JenisKelompok;
    inisial: string;
  };
  currentUserRole: Jabatan;
  switcherGroups: NotifGroupSwitcherItem[];
  waReminders: WaReminderItem[];
  notifications: InAppNotificationItem[];
  paymentLink: string;
  pendingVerificationCount: number;
  totalActiveMembers: number;
}

function formatRupiah(nominal: number): string {
  return (
    "Rp " +
    new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 0,
    }).format(nominal)
  );
}

/**
 * Normalisasi nomor WA Indonesia (08... -> 628...)
 */
function normalizeWaNumber(raw: string | null): string {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  return "62" + digits;
}

export default function GroupNotificationsView({
  group,
  currentUserRole,
  switcherGroups,
  waReminders,
  notifications,
  paymentLink,
  pendingVerificationCount,
  totalActiveMembers,
}: GroupNotificationsViewProps) {
  const isAdmin =
    currentUserRole === "Admin Utama" || currentUserRole === "Co-Admin";

  // Topbar states
  const [globalSearch, setGlobalSearch] = useState("");
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);

  // WA Recap Copy state
  const [copiedRecap, setCopiedRecap] = useState(false);

  // Notification Feed Filter & Action states
  const [notifFilter, setNotifFilter] = useState<"all" | "unread">("all");
  const [busyNotifId, setBusyNotifId] = useState<number | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const unreadCount = useMemo(
    () => notifications.filter((n) => n.is_unread).length,
    [notifications]
  );

  // Filter daftar pengingat WA berdasarkan search bar
  const filteredReminders = useMemo(() => {
    const q = globalSearch.toLowerCase().trim();
    if (!q) return waReminders;
    return waReminders.filter(
      (r) =>
        r.nama_anggota.toLowerCase().includes(q) ||
        r.nama_tagihan.toLowerCase().includes(q)
    );
  }, [waReminders, globalSearch]);

  // Filter daftar notifikasi in-app
  const filteredNotifications = useMemo(() => {
    const q = globalSearch.toLowerCase().trim();
    return notifications.filter((n) => {
      if (notifFilter === "unread" && !n.is_unread) return false;
      if (q) {
        return (
          n.judul.toLowerCase().includes(q) ||
          n.isi_pesan.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [notifications, notifFilter, globalSearch]);

  // Susun teks pratinjau pesan rekap grup WA secara dinamis
  const groupRecapText = useMemo(() => {
    if (waReminders.length === 0) return "";
    const daftarNama = waReminders
      .map(
        (r, i) =>
          `${i + 1}. ${r.nama_anggota} (${r.nama_tagihan} - ${formatRupiah(r.nominal)})`
      )
      .join(", ");
    return `Halo teman-teman ${group.nama_kelompok}, mengingatkan tagihan yang mendekati / melewati jatuh tempo. Daftar belum lunas: ${daftarNama}. Bayar & unggah bukti di: ${paymentLink}`;
  }, [waReminders, group.nama_kelompok, paymentLink]);

  // Salin pesan rekap grup WA ke clipboard
  const handleCopyRecap = () => {
    if (!groupRecapText) return;
    navigator.clipboard.writeText(groupRecapText);
    setCopiedRecap(true);
    setTimeout(() => setCopiedRecap(false), 2200);
  };

  // Buka tautan wa.me untuk anggota tertentu
  const handleSendPersonalWa = (item: WaReminderItem) => {
    const waNumber = normalizeWaNumber(item.no_hp);
    const pesan = `Halo ${item.nama_anggota}, pengingat tagihan *${item.nama_tagihan}* sebesar *${formatRupiah(item.nominal)}* (${item.status_label}) di grup *${group.nama_kelompok}*. Silakan lakukan pembayaran & unggah bukti di: ${paymentLink}`;
    const url = waNumber
      ? `https://wa.me/${waNumber}?text=${encodeURIComponent(pesan)}`
      : `https://wa.me/?text=${encodeURIComponent(pesan)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  // Tandai 1 notifikasi terbaca
  const handleReadSingle = async (item: InAppNotificationItem) => {
    if (!item.is_unread || busyNotifId === item.id_notifikasi) return;
    setBusyNotifId(item.id_notifikasi);
    try {
      await markNotificationAsRead(group.id_kelompok, item.id_notifikasi);
    } finally {
      setBusyNotifId(null);
    }
  };

  // Tandai semua notifikasi terbaca
  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsAsRead(group.id_kelompok);
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="bg-[#F8FAFC] text-on-surface font-body antialiased min-h-screen p-gutter-sm sm:p-gutter-lg">
      {/* Rounded White App Shell */}
      <div className="max-w-[1280px] mx-auto bg-surface rounded-xl border border-outline/80 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.06)] p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-lg">
        {/* 1. CONSISTENT DGRUP TOP NAVIGATION BAR (Notification Bell Highlighted in Royal Blue) */}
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

          {/* Right: Search, Highlighted Active Notification Bell (bg-primary), Group Switcher */}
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

            {/* Highlighted Active Notification Bell */}
            <Link
              href={`/dashboard/grup/${group.id_kelompok}/notifikasi`}
              aria-label="Notifikasi aktif"
              aria-current="page"
              className="relative w-9 h-9 rounded-full bg-primary text-on-primary shadow-sm inline-flex items-center justify-center"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2Zm6-6v-5a6 6 0 1 0-12 0v5l-2 2v1h16v-1l-2-2Z" />
              </svg>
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
                      href={`/dashboard/grup/${g.id_kelompok}/notifikasi`}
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

        {/* 2. MAIN CONTENT: 2-Column untuk Admin, Full-Width untuk Anggota */}
        <main
          className={
            isAdmin
              ? "grid grid-cols-1 lg:grid-cols-[minmax(0,52%)_minmax(0,1fr)] gap-gutter-lg items-start"
              : "flex flex-col gap-gutter-lg"
          }
        >
          {/* LEFT COLUMN (52%, Khusus Admin): Pengingat Tagihan WhatsApp (Rp0) */}
          {isAdmin && (
            <section className="rounded-lg border border-outline bg-surface overflow-hidden flex flex-col">
              {/* Royal Blue Accent Header Strip */}
              <div className="bg-primary text-on-primary p-gutter-md sm:p-gutter-lg flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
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
                    <path d="m3 11 18-5v12L3 14v-3z" />
                    <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
                  </svg>
                  <h1 className="font-headline text-title-lg text-on-primary">
                    Pengingat Tagihan WhatsApp (Rp0)
                  </h1>
                </div>
                <p className="font-body text-label-sm text-on-primary text-pretty leading-relaxed">
                  Deteksi otomatis tagihan H-1 (besok jatuh tempo) dan masa tenggang. Gratis via tautan wa.me.
                </p>
              </div>

              <div className="p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
                {waReminders.length === 0 ? (
                  /* Empty State Hijau Bersih jika tidak ada tagihan jatuh tempo */
                  <div className="rounded-md bg-[#ECFDF5] border border-[#A7F3D0] p-6 text-center flex flex-col items-center gap-2">
                    <span className="w-11 h-11 rounded-full bg-[#059669] text-white inline-flex items-center justify-center">
                      <svg
                        width="22"
                        height="22"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    </span>
                    <h2 className="font-title text-title-md text-[#065F46]">
                      Semua Tagihan Aman &amp; Terkendali
                    </h2>
                    <p className="font-body text-label-sm text-[#065F46]/90 max-w-md">
                      Tidak ada tagihan H-1 (besok jatuh tempo) maupun tagihan yang melewati masa tenggang saat ini.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Prominent Action Banner */}
                    <div className="rounded-md bg-surface-tint border border-primary-container p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
                      <p className="font-title text-title-md text-on-primary-container text-pretty">
                        {waReminders.length} Tagihan Anggota Belum Lunas (H-1 / Masa Tenggang)
                      </p>
                      <button
                        type="button"
                        onClick={handleCopyRecap}
                        className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-default bg-primary text-on-primary hover:bg-primary-deep px-3.5 py-2.5 font-label text-label-sm shadow-sm transition-colors cursor-pointer"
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
                          {copiedRecap
                            ? "Tersalin!"
                            : "Salin Pesan Rekap Grup WA"}
                        </span>
                      </button>
                    </div>

                    {/* Collapsible Message Preview Box */}
                    <details
                      open
                      className="rounded-md border border-outline bg-surface-tint/40"
                    >
                      <summary className="cursor-pointer px-gutter-md py-3 font-label text-label-sm text-on-surface flex items-center justify-between select-none rounded-md">
                        <span>Pratinjau Pesan Rekap Grup WhatsApp</span>
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="text-on-surface-variant"
                          aria-hidden="true"
                        >
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </summary>
                      <div className="px-gutter-md pb-gutter-md pt-1 border-t border-outline/60">
                        <p className="font-body text-label-sm text-on-surface leading-relaxed text-pretty">
                          &ldquo;{groupRecapText}&rdquo;
                        </p>
                      </div>
                    </details>

                    {/* Individual Unpaid Member List */}
                    <div className="flex flex-col divide-y divide-outline/70 border border-outline rounded-md overflow-hidden">
                      {filteredReminders.map((item) => (
                        <div
                          key={item.id_tagihan}
                          className="p-3.5 bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container shrink-0 inline-flex items-center justify-center font-label text-label-sm">
                              {item.inisial}
                            </span>
                            <div className="flex flex-col min-w-0">
                              <span className="font-title text-title-md text-on-surface truncate">
                                {item.nama_anggota}
                              </span>
                              <span className="font-body text-label-sm text-on-surface-variant tabular-nums truncate">
                                {item.nama_tagihan} •{" "}
                                {formatRupiah(item.nominal)}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`rounded-full px-2.5 py-1 font-label text-label-sm tabular-nums ${
                                item.is_overdue
                                  ? "bg-[#FEF2F2] text-[#B91C1C]"
                                  : "bg-[#FFFBEB] text-[#92400E]"
                              }`}
                            >
                              {item.status_label}
                            </span>

                            <button
                              type="button"
                              onClick={() => handleSendPersonalWa(item)}
                              className="inline-flex items-center gap-1.5 rounded-default border border-primary bg-surface text-primary hover:bg-surface-tint px-3 py-1.5 font-label text-label-sm transition-colors cursor-pointer"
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
                                <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
                              </svg>
                              <span>Kirim WA</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </section>
          )}

          {/* RIGHT COLUMN (48% atau Full-Width untuk Anggota): Notifikasi Terbaru */}
          <aside className="rounded-lg border border-outline bg-surface p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
            {/* Header */}
            <div className="flex flex-col gap-gutter-sm pb-gutter-sm border-b border-outline/80">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-headline text-title-lg text-on-surface">
                  Notifikasi Terbaru
                </h2>
                <button
                  type="button"
                  disabled={unreadCount === 0 || markingAll}
                  onClick={handleMarkAllRead}
                  className="font-label text-label-sm text-primary hover:text-primary-deep rounded-sm px-1 py-0.5 disabled:opacity-50 cursor-pointer"
                >
                  {markingAll ? "Menyimpan..." : "Tandai semua terbaca"}
                </button>
              </div>

              <div
                role="tablist"
                aria-label="Filter Notifikasi"
                className="flex items-center gap-1.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={notifFilter === "all"}
                  onClick={() => setNotifFilter("all")}
                  className={`rounded-full px-3 py-1.5 font-label text-label-sm transition-colors cursor-pointer ${
                    notifFilter === "all"
                      ? "bg-primary text-on-primary shadow-sm"
                      : "bg-surface-tint border border-outline text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Semua
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={notifFilter === "unread"}
                  onClick={() => setNotifFilter("unread")}
                  className={`rounded-full px-3 py-1.5 font-label text-label-sm tabular-nums transition-colors cursor-pointer ${
                    notifFilter === "unread"
                      ? "bg-primary text-on-primary shadow-sm"
                      : "bg-surface-tint border border-outline text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Belum Dibaca ({unreadCount})
                </button>
              </div>
            </div>

            {/* Stacked Notification Items */}
            {filteredNotifications.length === 0 ? (
              <div className="py-10 px-4 text-center rounded-md border border-dashed border-outline bg-surface-tint/30 flex flex-col items-center gap-2">
                <p className="font-title text-title-md text-on-surface">
                  Belum Ada Notifikasi
                </p>
                <p className="font-body text-label-sm text-on-surface-variant max-w-sm">
                  {notifFilter === "unread"
                    ? "Semua notifikasi Anda sudah dibaca."
                    : "Pemberitahuan mengenai ACC pembayaran, kuitansi, dan aktivitas grup akan muncul di sini."}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-gutter-sm">
                {filteredNotifications.map((item) => (
                  <article
                    key={item.id_notifikasi}
                    onClick={() => handleReadSingle(item)}
                    className={`rounded-md border p-gutter-md flex flex-col gap-1 transition-colors ${
                      item.is_unread
                        ? "border-primary-container bg-surface-tint cursor-pointer hover:bg-primary-container/40"
                        : "border-outline bg-surface"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          item.is_unread ? "bg-primary" : "bg-outline"
                        }`}
                      />
                      <h3 className="font-title text-title-md text-on-surface">
                        {item.judul}
                      </h3>
                    </div>
                    <p className="font-body text-label-sm text-on-surface-variant text-pretty leading-relaxed">
                      {item.isi_pesan}
                    </p>
                    <span
                      className={`font-label text-label-sm ${
                        item.is_unread ? "text-primary" : "text-on-surface-variant"
                      }`}
                    >
                      {busyNotifId === item.id_notifikasi
                        ? "Menandai terbaca..."
                        : item.waktu_relatif}
                    </span>
                  </article>
                ))}
              </div>
            )}
          </aside>
        </main>
      </div>
    </div>
  );
}
