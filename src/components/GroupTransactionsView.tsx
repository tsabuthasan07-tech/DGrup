"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { recordExpense } from "@/app/dashboard/grup/[id]/transaksi/actions";
import type { Database } from "@/types/database.types";

type JenisKelompok = Database["public"]["Enums"]["jenis_kelompok_enum"];
type Jabatan = Database["public"]["Enums"]["jabatan_enum"];
type JenisProgram = Database["public"]["Enums"]["jenis_program_enum"];
type ModePembayaran = Database["public"]["Enums"]["mode_pembayaran_enum"];

export interface TransactionGroupSwitcherItem {
  id_kelompok: number;
  nama_kelompok: string;
  jenis_kelompok: JenisKelompok;
  inisial: string;
}

export interface TransactionProgramOption {
  id_program: number;
  nama_program: string;
  jenis_program: JenisProgram;
}

export interface TransactionAuditRow {
  id_transaksi: number;
  tanggal_iso: string;
  tanggal_formatted: string;
  month_key: string;
  month_label: string;
  judul: string;
  subjek: string;
  nama_program: string;
  jenis_program: JenisProgram;
  arus_kas: "Masuk" | "Keluar";
  mode_pembayaran: ModePembayaran;
  verifikator: string;
  nominal: number;
}

export interface MonthlyArchiveSummary {
  month_key: string;
  month_label: string;
  kas_rutin: number;
  cicilan_pribadi: number;
  kegiatan: number;
}

interface GroupTransactionsViewProps {
  group: {
    id_kelompok: number;
    nama_kelompok: string;
    jenis_kelompok: JenisKelompok;
    kode_grup: string;
    inisial: string;
  };
  currentUserRole: Jabatan;
  switcherGroups: TransactionGroupSwitcherItem[];
  programs: TransactionProgramOption[];
  transactions: TransactionAuditRow[];
  kpi: {
    total_pemasukan: number;
    total_pengeluaran: number;
    count_pengeluaran: number;
    saldo_kas_rutin: number;
    method_totals: {
      QRIS: number;
      Tunai: number;
      Transfer: number;
    };
  };
  monthlyArchives: MonthlyArchiveSummary[];
  pendingVerificationCount: number;
  unreadNotifCount: number;
  totalActiveMembers: number;
}

type ExportFundType = "kas-bersama" | "cicilan-pribadi" | "semua";
type ExportPeriodType = "minggu" | "bulan";

function formatRupiah(nominal: number): string {
  return (
    "Rp " +
    new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 0,
    }).format(nominal)
  );
}

function formatRupiahCompact(nominal: number): string {
  if (nominal >= 1_000_000) {
    const jt = nominal / 1_000_000;
    return `Rp ${Number.isInteger(jt) ? jt : jt.toFixed(2).replace(/\.?0+$/, "").replace(".", ",")}jt`;
  }
  if (nominal >= 1_000) {
    return `Rp ${Math.round(nominal / 1_000)}rb`;
  }
  return `Rp ${nominal}`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function getColumnLetter(colIdx: number): string {
  let letter = "";
  let n = colIdx + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

/**
 * Generator file .xlsx (OOXML ZIP Store) murni client-side tanpa dependensi eksternal
 */
function buildXlsxBlob(rows: (string | number)[][], sheetName: string): Blob {
  const encoder = new TextEncoder();

  const sheetRowsXml = rows
    .map((row, rIdx) => {
      const cellsXml = row
        .map((cell, cIdx) => {
          const ref = `${getColumnLetter(cIdx)}${rIdx + 1}`;
          if (typeof cell === "number") {
            return `<c r="${ref}" t="n"><v>${cell}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(String(cell))}</t></is></c>`;
        })
        .join("");
      return `<row r="${rIdx + 1}">${cellsXml}</row>`;
    })
    .join("");

  const files: { name: string; data: Uint8Array }[] = [
    {
      name: "[Content_Types].xml",
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
          `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
          `<Default Extension="xml" ContentType="application/xml"/>` +
          `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
          `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
          `</Types>`
      ),
    },
    {
      name: "_rels/.rels",
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
          `</Relationships>`
      ),
    },
    {
      name: "xl/workbook.xml",
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
          `<sheets><sheet name="${escapeXml(sheetName.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets>` +
          `</workbook>`
      ),
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
          `</Relationships>`
      ),
    },
    {
      name: "xl/worksheets/sheet1.xml",
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
          `<sheetData>${sheetRowsXml}</sheetData>` +
          `</worksheet>`
      ),
    },
  ];

  // CRC32 table
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[i] = c >>> 0;
  }
  const crc32 = (buf: Uint8Array) => {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const nameBytes = encoder.encode(f.name);
    const crc = crc32(f.data);
    const size = f.data.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true); // store
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, f.data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  const centralSize = centralParts.reduce((a, b) => a + b.length, 0);
  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob(
    [
      ...(localParts as BlobPart[]),
      ...(centralParts as BlobPart[]),
      endRecord as BlobPart,
    ],
    {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }
  );
}

export default function GroupTransactionsView({
  group,
  currentUserRole,
  switcherGroups,
  programs,
  transactions,
  kpi,
  monthlyArchives,
  pendingVerificationCount,
  unreadNotifCount,
  totalActiveMembers,
}: GroupTransactionsViewProps) {
  const isAdmin =
    currentUserRole === "Admin Utama" || currentUserRole === "Co-Admin";

  // Navigation & Search
  const [globalSearch, setGlobalSearch] = useState("");
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);

  // Table Filters
  const [txSearch, setTxSearch] = useState("");
  const [filterProgram, setFilterProgram] = useState<string>("all");
  const [filterFlow, setFilterFlow] = useState<string>("all");
  const [filterMethod, setFilterMethod] = useState<string>("all");
  const [filterMonth, setFilterMonth] = useState<string>("all");

  // Export Panel States
  const [exportFund, setExportFund] = useState<ExportFundType>("semua");
  const [exportPeriod, setExportPeriod] = useState<ExportPeriodType>("bulan");

  // Modal Catat Pengeluaran
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [submittingExpense, setSubmittingExpense] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Filter tabel transaksi secara real-time
  const filteredTransactions = useMemo(() => {
    const q = (txSearch || globalSearch).toLowerCase().trim();
    return transactions.filter((tx) => {
      if (filterProgram !== "all" && tx.jenis_program !== filterProgram) {
        return false;
      }
      if (filterFlow !== "all" && tx.arus_kas !== filterFlow) {
        return false;
      }
      if (filterMethod !== "all" && tx.mode_pembayaran !== filterMethod) {
        return false;
      }
      if (filterMonth !== "all" && tx.month_key !== filterMonth) {
        return false;
      }
      if (q) {
        return (
          tx.judul.toLowerCase().includes(q) ||
          tx.subjek.toLowerCase().includes(q) ||
          tx.nama_program.toLowerCase().includes(q) ||
          tx.verifikator.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    transactions,
    txSearch,
    globalSearch,
    filterProgram,
    filterFlow,
    filterMethod,
    filterMonth,
  ]);

  // Handler Unduh File Excel (.xlsx) sesuai filter Jenis Dana & Periode
  const handleDownloadXlsx = () => {
    const subset = transactions.filter((tx) => {
      if (exportFund === "kas-bersama") {
        return tx.jenis_program === "Kas Rutin" || tx.jenis_program === "Kegiatan";
      }
      if (exportFund === "cicilan-pribadi") {
        return tx.jenis_program === "Barang Pribadi";
      }
      return true;
    });

    const headerRow = [
      "Periode",
      "Tanggal",
      "Program & Keterangan",
      "Kategori Dana",
      "Anggota / Vendor",
      "Arus Kas",
      "Metode",
      "Pencatat / Verifikator",
      "Nominal (Rp)",
    ];

    const dataRows: (string | number)[][] = [headerRow];
    let totalIn = 0;
    let totalOut = 0;

    for (const tx of subset) {
      const d = new Date(tx.tanggal_iso);
      const weekNum = Math.ceil(d.getDate() / 7);
      const periodeLabel =
        exportPeriod === "minggu"
          ? `Minggu ${weekNum} - ${tx.month_label}`
          : tx.month_label;

      if (tx.arus_kas === "Masuk") totalIn += tx.nominal;
      else totalOut += tx.nominal;

      dataRows.push([
        periodeLabel,
        tx.tanggal_formatted,
        tx.judul,
        tx.jenis_program,
        tx.subjek,
        tx.arus_kas,
        tx.mode_pembayaran,
        tx.verifikator,
        tx.arus_kas === "Masuk" ? tx.nominal : -tx.nominal,
      ]);
    }

    dataRows.push([]);
    dataRows.push(["RINGKASAN LPJ", group.nama_kelompok, "", "", "", "", "", "Total Pemasukan", totalIn]);
    dataRows.push(["", "", "", "", "", "", "", "Total Pengeluaran", totalOut]);
    dataRows.push(["", "", "", "", "", "", "", "Saldo Akhir", totalIn - totalOut]);

    const blob = buildXlsxBlob(dataRows, "Laporan LPJ");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = group.nama_kelompok.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    a.href = url;
    a.download = `LPJ-${slug}-${exportFund}-${exportPeriod}.xlsx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setFeedback({
      type: "success",
      message: `File Excel LPJ (${subset.length} transaksi) berhasil diunduh.`,
    });
  };

  // Handler Submit Modal Catat Pengeluaran
  const handleExpenseSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmittingExpense(true);
    setFeedback(null);
    try {
      const formData = new FormData(e.currentTarget);
      const res = await recordExpense(group.id_kelompok, formData);
      setFeedback({
        type: res.success ? "success" : "error",
        message: res.message,
      });
      if (res.success) {
        setIsExpenseModalOpen(false);
      }
    } finally {
      setSubmittingExpense(false);
    }
  };

  return (
    <div className="bg-[#F8FAFC] text-on-surface font-body antialiased min-h-screen p-gutter-sm sm:p-gutter-lg">
      {/* Rounded White App Shell */}
      <div className="max-w-[1280px] mx-auto bg-surface rounded-xl border border-outline/80 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.06)] p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-lg">
        {/* 1. CONSISTENT DGRUP TOP NAVIGATION BAR (Transaksi Active) */}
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

            <a
              href="#panel-ekspor-lpj"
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
            </a>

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
                      href={`/dashboard/grup/${g.id_kelompok}/transaksi`}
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
          {/* 2. TOP HEADER ROW */}
          <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-1">
              <h1 className="font-headline text-headline-md text-on-surface text-balance">
                Riwayat Transaksi &amp; Laporan LPJ
              </h1>
              <p className="font-body text-body-md text-on-surface-variant text-pretty">
                Catatan arus kas transparan, dipisahkan per program dan metode pembayaran.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setIsExpenseModalOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-default border border-primary bg-surface text-primary hover:bg-surface-tint px-4 py-2.5 font-label text-label-sm transition-colors cursor-pointer"
                >
                  <span>+ Catat Pengeluaran (DP Vendor)</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDownloadXlsx}
                className="inline-flex items-center justify-center gap-1.5 rounded-default bg-primary text-on-primary hover:bg-primary-deep px-4 py-2.5 font-label text-label-sm shadow-sm transition-colors cursor-pointer"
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
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" x2="12" y1="15" y2="3" />
                </svg>
                <span>Ekspor Excel (.xlsx)</span>
              </button>
            </div>
          </section>

          {/* 3. 4-COLUMN KPI SUMMARY CARDS ROW */}
          <section
            aria-label="Ringkasan Arus Kas"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
          >
            {/* Card 1: Total Pemasukan (ACC) */}
            <article className="rounded-md border border-outline bg-surface p-gutter-md flex flex-col justify-between gap-gutter-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Total Pemasukan (ACC)
                </span>
                <span className="bg-[#ECFDF5] text-[#065F46] w-8 h-8 rounded-default inline-flex items-center justify-center shrink-0">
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
                    <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
                    <polyline points="16 7 22 7 22 13" />
                  </svg>
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-headline-md text-on-surface tabular-nums">
                  {formatRupiah(kpi.total_pemasukan)}
                </span>
                <span className="bg-[#ECFDF5] text-[#065F46] rounded-full px-2 py-0.5 font-label text-label-sm">
                  ACC
                </span>
              </div>
            </article>

            {/* Card 2: Total Pengeluaran */}
            <article className="rounded-md border border-outline bg-surface p-gutter-md flex flex-col justify-between gap-gutter-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Total Pengeluaran
                </span>
                <span className="bg-[#FEF2F2] text-[#B91C1C] w-8 h-8 rounded-default inline-flex items-center justify-center shrink-0">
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
                    <polyline points="22 17 13.5 8.5 8.5 13.5 2 7" />
                    <polyline points="16 17 22 17 22 11" />
                  </svg>
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-headline-md text-on-surface tabular-nums">
                  {formatRupiah(kpi.total_pengeluaran)}
                </span>
                <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                  {kpi.count_pengeluaran} transaksi
                </span>
              </div>
            </article>

            {/* Card 3: Saldo Kas Rutin Aktif */}
            <article className="rounded-md border border-primary-container bg-surface-tint/60 p-gutter-md flex flex-col justify-between gap-gutter-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-on-primary-container">
                  Saldo Kas Rutin Aktif
                </span>
                <span className="w-8 h-8 rounded-default bg-primary text-on-primary inline-flex items-center justify-center shrink-0">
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
                    <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
                    <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
                  </svg>
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-headline-md text-primary tabular-nums">
                  {formatRupiah(kpi.saldo_kas_rutin)}
                </span>
                <span className="font-label text-label-sm text-on-primary-container">
                  Siap pakai
                </span>
              </div>
            </article>

            {/* Card 4: Rincian Metode Bayar */}
            <article className="rounded-md border border-outline bg-surface p-gutter-md flex flex-col justify-between gap-gutter-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Rincian Metode Bayar
                </span>
                <span className="w-8 h-8 rounded-default bg-surface-tint text-primary inline-flex items-center justify-center shrink-0">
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
                    <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
                    <path d="M22 12A10 10 0 0 0 12 2v10z" />
                  </svg>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-surface-tint border border-primary-container px-2.5 py-1 font-label text-label-sm text-on-primary-container tabular-nums">
                  QRIS: {formatRupiahCompact(kpi.method_totals.QRIS)}
                </span>
                <span className="rounded-full bg-surface-tint border border-outline px-2.5 py-1 font-label text-label-sm text-on-surface tabular-nums">
                  Tunai: {formatRupiahCompact(kpi.method_totals.Tunai)}
                </span>
                <span className="rounded-full bg-surface-tint border border-outline px-2.5 py-1 font-label text-label-sm text-on-surface tabular-nums">
                  Transfer: {formatRupiahCompact(kpi.method_totals.Transfer)}
                </span>
              </div>
            </article>
          </section>

          {/* 4. MAIN CONTENT GRID (Left 68% Transactions Table, Right 32% Export .xlsx & Archive) */}
          <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,68%)_minmax(0,1fr)] gap-gutter-lg items-start">
            {/* LEFT: Transactions Audit Table Card */}
            <div className="rounded-lg border border-outline bg-surface overflow-hidden flex flex-col">
              {/* Toolbar */}
              <div className="p-gutter-md border-b border-outline/80 flex flex-col gap-gutter-sm">
                <div className="flex flex-col sm:flex-row sm:items-center gap-gutter-sm">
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
                      value={txSearch}
                      onChange={(e) => setTxSearch(e.target.value)}
                      placeholder="Cari keterangan atau nama..."
                      aria-label="Cari keterangan atau nama"
                      className="w-full border-0 bg-transparent p-0 font-body text-label-sm text-on-surface placeholder:text-on-surface-variant/80 focus:ring-0 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-gutter-sm">
                    <select
                      value={filterProgram}
                      onChange={(e) => setFilterProgram(e.target.value)}
                      aria-label="Filter Program"
                      className="rounded-default border border-outline bg-surface px-3 py-2 font-label text-label-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="all">Semua Program</option>
                      <option value="Kas Rutin">Kas Rutin</option>
                      <option value="Barang Pribadi">Barang Pribadi</option>
                      <option value="Kegiatan">Kegiatan</option>
                    </select>

                    <select
                      value={filterFlow}
                      onChange={(e) => setFilterFlow(e.target.value)}
                      aria-label="Filter Arus Kas"
                      className="rounded-default border border-outline bg-surface px-3 py-2 font-label text-label-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="all">Masuk / Keluar</option>
                      <option value="Masuk">Masuk</option>
                      <option value="Keluar">Keluar</option>
                    </select>

                    <select
                      value={filterMethod}
                      onChange={(e) => setFilterMethod(e.target.value)}
                      aria-label="Filter Metode"
                      className="rounded-default border border-outline bg-surface px-3 py-2 font-label text-label-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="all">Semua Metode</option>
                      <option value="QRIS">QRIS</option>
                      <option value="Tunai">Tunai</option>
                      <option value="Transfer">Transfer</option>
                    </select>

                    <select
                      value={filterMonth}
                      onChange={(e) => setFilterMonth(e.target.value)}
                      aria-label="Filter Bulan"
                      className="rounded-default border border-outline bg-surface px-3 py-2 font-label text-label-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="all">Semua Bulan</option>
                      {monthlyArchives.map((m) => (
                        <option key={m.month_key} value={m.month_key}>
                          {m.month_label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Audit Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-tint/60 border-b border-outline">
                      <th
                        scope="col"
                        className="py-3 px-3 font-label text-label-sm text-on-surface-variant whitespace-nowrap"
                      >
                        Tanggal
                      </th>
                      <th
                        scope="col"
                        className="py-3 px-3 font-label text-label-sm text-on-surface-variant min-w-[230px] whitespace-nowrap"
                      >
                        Program &amp; Kategori
                      </th>
                      <th
                        scope="col"
                        className="py-3 px-3 font-label text-label-sm text-on-surface-variant whitespace-nowrap"
                      >
                        Arus Kas
                      </th>
                      <th
                        scope="col"
                        className="py-3 px-3 font-label text-label-sm text-on-surface-variant whitespace-nowrap"
                      >
                        Metode
                      </th>
                      <th
                        scope="col"
                        className="py-3 px-3 font-label text-label-sm text-on-surface-variant whitespace-nowrap"
                      >
                        Pencatat / Verifikator
                      </th>
                      <th
                        scope="col"
                        className="py-3 px-3 font-label text-label-sm text-on-surface-variant text-right whitespace-nowrap"
                      >
                        Nominal
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-outline/70">
                    {filteredTransactions.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-10 px-4 text-center font-body text-body-md text-on-surface-variant"
                        >
                          {transactions.length === 0
                            ? "Belum ada transaksi yang disetujui atau pengeluaran yang dicatat di grup ini."
                            : "Tidak ada transaksi yang cocok dengan filter pencarian."}
                        </td>
                      </tr>
                    ) : (
                      filteredTransactions.map((tx) => (
                        <tr
                          key={tx.id_transaksi}
                          className="hover:bg-surface-tint/40 transition-colors"
                        >
                          <td className="py-3.5 px-3 font-body text-label-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                            {tx.tanggal_formatted}
                          </td>

                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <div className="flex flex-col">
                              <span className="font-title text-title-md text-on-surface">
                                {tx.judul}
                              </span>
                              <span className="font-body text-label-sm text-on-surface-variant">
                                {tx.jenis_program} • {tx.subjek}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-label text-label-sm ${
                                tx.arus_kas === "Masuk"
                                  ? "bg-[#ECFDF5] text-[#065F46]"
                                  : "bg-[#FEF2F2] text-[#B91C1C]"
                              }`}
                            >
                              {tx.arus_kas}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span
                              className={`rounded-full px-2.5 py-0.5 font-label text-label-sm ${
                                tx.mode_pembayaran === "QRIS"
                                  ? "bg-surface-tint border border-primary-container text-primary"
                                  : "bg-surface-tint border border-outline text-on-surface"
                              }`}
                            >
                              {tx.mode_pembayaran}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 font-body text-label-sm text-on-surface whitespace-nowrap">
                            {tx.verifikator}
                          </td>

                          <td
                            className={`py-3.5 px-3 text-right font-title text-title-md tabular-nums whitespace-nowrap ${
                              tx.arus_kas === "Masuk"
                                ? "text-[#065F46]"
                                : "text-[#B91C1C]"
                            }`}
                          >
                            {tx.arus_kas === "Masuk" ? "+" : "-"}
                            {formatRupiah(tx.nominal)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* RIGHT: Export Excel (.xlsx) & Monthly Balance Archive Card */}
            <aside
              id="panel-ekspor-lpj"
              className="rounded-lg border border-outline bg-surface overflow-hidden flex flex-col"
            >
              {/* Soft Blue Top Header */}
              <div className="bg-surface-tint border-b border-primary-container p-gutter-md flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-default bg-primary text-on-primary inline-flex items-center justify-center shrink-0">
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
                    <rect width="18" height="18" x="3" y="3" rx="2" />
                    <path d="M3 9h18" />
                    <path d="M3 15h18" />
                    <path d="M9 3v18" />
                  </svg>
                </span>
                <h2 className="font-headline text-title-lg text-on-primary-container">
                  Ekspor Laporan LPJ (.xlsx)
                </h2>
              </div>

              <div className="p-gutter-md flex flex-col gap-gutter-lg">
                {/* Section A: Export Controls */}
                <div className="flex flex-col gap-gutter-md">
                  {/* Pilih Jenis Dana */}
                  <div className="flex flex-col gap-2">
                    <span className="font-label text-label-sm text-on-surface">
                      Pilih Jenis Dana
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Pilih Jenis Dana"
                      className="flex flex-wrap gap-1.5"
                    >
                      {(
                        [
                          { id: "kas-bersama" as ExportFundType, label: "Kas Bersama" },
                          {
                            id: "cicilan-pribadi" as ExportFundType,
                            label: "Cicilan Pribadi",
                          },
                          { id: "semua" as ExportFundType, label: "Semua Dana" },
                        ] as const
                      ).map((opt) => {
                        const selected = exportFund === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => setExportFund(opt.id)}
                            className={`rounded-full px-3 py-1.5 font-label text-label-sm transition-colors cursor-pointer ${
                              selected
                                ? "bg-primary text-on-primary shadow-sm"
                                : "border border-outline bg-surface-tint/50 text-on-surface-variant hover:text-on-surface"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Pengelompokan Periode */}
                  <div className="flex flex-col gap-2">
                    <span className="font-label text-label-sm text-on-surface">
                      Pengelompokan Periode
                    </span>
                    <div
                      role="tablist"
                      aria-label="Pengelompokan Periode"
                      className="grid grid-cols-2 gap-1.5 p-1 bg-surface-tint border border-outline rounded-default"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={exportPeriod === "minggu"}
                        onClick={() => setExportPeriod("minggu")}
                        className={`rounded-sm px-3 py-2 font-label text-label-sm transition-colors cursor-pointer ${
                          exportPeriod === "minggu"
                            ? "bg-primary text-on-primary shadow-sm"
                            : "text-on-surface-variant hover:text-on-surface"
                        }`}
                      >
                        Per Minggu
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={exportPeriod === "bulan"}
                        onClick={() => setExportPeriod("bulan")}
                        className={`rounded-sm px-3 py-2 font-label text-label-sm transition-colors cursor-pointer ${
                          exportPeriod === "bulan"
                            ? "bg-primary text-on-primary shadow-sm"
                            : "text-on-surface-variant hover:text-on-surface"
                        }`}
                      >
                        Per Bulan
                      </button>
                    </div>
                  </div>

                  {/* Full-Width Solid Royal Blue CTA */}
                  <button
                    type="button"
                    onClick={handleDownloadXlsx}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-default bg-primary text-on-primary hover:bg-primary-deep px-4 py-3 font-label text-label-sm shadow-sm transition-colors cursor-pointer"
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
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="7 10 12 15 17 10" />
                      <line x1="12" x2="12" y1="15" y2="3" />
                    </svg>
                    <span>Unduh File Excel (.xlsx)</span>
                  </button>
                </div>

                {/* Section B: Monthly Balance Archive */}
                <div className="pt-gutter-md border-t border-outline/80 flex flex-col gap-gutter-sm">
                  <h3 className="font-title text-title-md text-on-surface">
                    Arsip Saldo Bulan Lalu (Tersimpan di Web)
                  </h3>

                  {monthlyArchives.length === 0 ? (
                    <p className="font-body text-label-sm text-on-surface-variant">
                      Arsip saldo bulanan akan terbentuk otomatis setelah ada transaksi yang disetujui.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-gutter-sm">
                      {monthlyArchives.slice(0, 4).map((arch) => (
                        <div
                          key={arch.month_key}
                          className="rounded-default border border-outline bg-surface-tint/50 p-3 flex flex-col gap-1"
                        >
                          <p className="font-body text-label-sm text-on-surface tabular-nums leading-relaxed">
                            <strong>{arch.month_label}</strong> — Kas Rutin:{" "}
                            {formatRupiah(arch.kas_rutin)} • Cicilan Pribadi:{" "}
                            {formatRupiah(arch.cicilan_pribadi)}
                            {arch.kegiatan !== 0
                              ? ` • Kegiatan: ${formatRupiah(arch.kegiatan)}`
                              : ""}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </aside>
          </section>
        </main>
      </div>

      {/* MODAL: + CATAT PENGELUARAN (DP VENDOR) — KHUSUS ADMIN */}
      {isExpenseModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg bg-surface rounded-xl border border-outline shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-surface-tint border-b border-outline flex items-center justify-between">
              <h2 className="font-headline text-title-lg text-on-surface">
                Catat Pengeluaran (DP Vendor / Operasional)
              </h2>
              <button
                type="button"
                onClick={() => setIsExpenseModalOpen(false)}
                aria-label="Tutup"
                className="text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={handleExpenseSubmit}
              className="p-6 flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-lg text-on-surface">
                  Judul Pengeluaran
                </label>
                <input
                  name="judul"
                  type="text"
                  required
                  placeholder="Contoh: DP Awal Vendor Jaket / Pembelian ATK"
                  className="w-full px-3.5 py-2.5 rounded-default border border-outline focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-lg text-on-surface">
                    Pilih Program / Pos Kas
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
                    Nominal (Rp)
                  </label>
                  <input
                    name="nominal"
                    type="number"
                    min={1000}
                    required
                    placeholder="400000"
                    className="w-full px-3.5 py-2.5 rounded-default border border-outline tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-lg text-on-surface">
                    Metode Bayar
                  </label>
                  <select
                    name="mode_pembayaran"
                    className="w-full px-3.5 py-2.5 rounded-default border border-outline bg-surface"
                  >
                    <option value="Transfer">Transfer</option>
                    <option value="Tunai">Tunai</option>
                    <option value="QRIS">QRIS</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-lg text-on-surface">
                    Tanggal Transaksi
                  </label>
                  <input
                    name="tanggal_transaksi"
                    type="date"
                    required
                    defaultValue={new Date().toISOString().slice(0, 10)}
                    className="w-full px-3.5 py-2.5 rounded-default border border-outline"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-label-lg text-on-surface">
                  Keterangan / Nama Vendor
                </label>
                <input
                  name="vendor"
                  type="text"
                  placeholder="Contoh: Konveksi / Toko Kampus"
                  className="w-full px-3.5 py-2.5 rounded-default border border-outline"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm text-on-surface">
                  Foto Nota / Struk (Opsional)
                </label>
                <input
                  name="nota_file"
                  type="file"
                  accept="image/*"
                  className="w-full text-sm text-on-surface-variant file:mr-3 file:py-1.5 file:px-3 file:rounded-default file:border-0 file:bg-surface-tint file:text-primary file:font-semibold"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-outline">
                <button
                  type="button"
                  onClick={() => setIsExpenseModalOpen(false)}
                  className="px-4 py-2 rounded-default border border-outline font-label text-label-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingExpense}
                  className="px-5 py-2 rounded-default bg-primary hover:bg-primary-deep text-on-primary font-label text-label-lg disabled:opacity-60 cursor-pointer"
                >
                  {submittingExpense ? "Menyimpan..." : "Simpan Pengeluaran"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
