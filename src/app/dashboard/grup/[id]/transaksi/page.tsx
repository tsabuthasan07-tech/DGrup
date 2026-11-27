import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import GroupTransactionsView, {
  type MonthlyArchiveSummary,
  type TransactionAuditRow,
  type TransactionGroupSwitcherItem,
  type TransactionProgramOption,
} from "@/components/GroupTransactionsView";

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "DG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function TransactionsSkeleton() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] p-gutter-sm sm:p-gutter-lg">
      <div className="max-w-[1280px] mx-auto bg-surface rounded-xl border border-outline/80 p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-lg animate-pulse">
        <div className="h-14 border-b border-outline/80" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-md bg-surface-tint" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,68%)_minmax(0,1fr)] gap-gutter-lg">
          <div className="h-96 rounded-lg bg-surface-tint" />
          <div className="h-96 rounded-lg bg-surface-tint" />
        </div>
      </div>
    </div>
  );
}

export default function GroupTransactionsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<TransactionsSkeleton />}>
      <GroupTransactionsContent params={params} />
    </Suspense>
  );
}

async function GroupTransactionsContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // 1. Wajib Next.js 16 (cacheComponents: true)
  await connection();
  const { id } = await params;
  const groupId = Number(id);

  if (!Number.isInteger(groupId) || groupId <= 0) {
    redirect("/dashboard");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // 2. Pastikan user adalah anggota aktif di grup `[id]`
  const { data: currentMembership } = await supabase
    .from("keanggotaan")
    .select("jabatan, status_persetujuan")
    .eq("id_kelompok", groupId)
    .eq("id_pengguna", user.id)
    .eq("status_persetujuan", "Aktif")
    .maybeSingle();

  if (!currentMembership) {
    redirect("/dashboard");
  }

  // 3. Query paralel: detail grup, grup switcher, program_kas, notifikasi, jumlah anggota aktif
  const [groupRes, userGroupsRes, programsRes, notifRes, membersCountRes] =
    await Promise.all([
      supabase
        .from("kelompok_kas")
        .select("id_kelompok, nama_kelompok, jenis_kelompok, kode_grup")
        .eq("id_kelompok", groupId)
        .single(),
      supabase
        .from("keanggotaan")
        .select(
          `
          id_kelompok,
          kelompok_kas ( id_kelompok, nama_kelompok, jenis_kelompok )
        `
        )
        .eq("id_pengguna", user.id)
        .eq("status_persetujuan", "Aktif"),
      supabase
        .from("program_kas")
        .select("id_program, nama_program, jenis_program")
        .eq("id_kelompok", groupId)
        .order("id_program", { ascending: true }),
      supabase
        .from("notifikasi")
        .select("id_notifikasi")
        .eq("id_pengguna", user.id)
        .eq("status_baca", "Belum"),
      supabase
        .from("keanggotaan")
        .select("id_keanggotaan", { count: "exact", head: true })
        .eq("id_kelompok", groupId)
        .eq("status_persetujuan", "Aktif"),
    ]);

  if (!groupRes.data) {
    redirect("/dashboard");
  }

  const groupData = groupRes.data;

  // Group Switcher options
  const switcherGroups: TransactionGroupSwitcherItem[] = [];
  for (const row of userGroupsRes.data || []) {
    const kObj = Array.isArray(row.kelompok_kas)
      ? row.kelompok_kas[0]
      : row.kelompok_kas;
    if (!kObj) continue;
    switcherGroups.push({
      id_kelompok: kObj.id_kelompok,
      nama_kelompok: kObj.nama_kelompok,
      jenis_kelompok: kObj.jenis_kelompok,
      inisial: getInitials(kObj.nama_kelompok),
    });
  }

  const rawPrograms = programsRes.data || [];
  const programIds = rawPrograms.map((p) => p.id_program);
  const programMap = new Map(rawPrograms.map((p) => [p.id_program, p]));

  const transactions: TransactionAuditRow[] = [];
  let totalPemasukan = 0;
  let totalPengeluaran = 0;
  let countPengeluaran = 0;
  let saldoKasRutinAktif = 0;
  const methodTotals = { QRIS: 0, Tunai: 0, Transfer: 0 };
  let pendingVerificationCount = 0;

  // Map untuk Arsip Saldo Bulanan dinamis: key "YYYY-MM"
  const monthlyMap = new Map<
    string,
    {
      month_key: string;
      month_label: string;
      kas_rutin: number;
      cicilan_pribadi: number;
      kegiatan: number;
    }
  >();

  if (programIds.length > 0) {
    const { data: rawTrx } = await supabase
      .from("transaksi")
      .select(
        `
        id_transaksi,
        id_program,
        nominal,
        mode_pembayaran,
        status_verifikasi,
        keterangan,
        tanggal_transaksi,
        kategori ( jenis_kategori ),
        pengguna!transaksi_id_pengguna_fkey ( nama_lengkap ),
        verifikator1:pengguna!transaksi_id_verifikator_1_fkey ( nama_lengkap ),
        verifikator2:pengguna!transaksi_id_verifikator_2_fkey ( nama_lengkap ),
        tagihan ( periode )
      `
      )
      .in("id_program", programIds)
      .order("tanggal_transaksi", { ascending: false });

    for (const trx of rawTrx || []) {
      if (
        trx.status_verifikasi === "Pending" ||
        trx.status_verifikasi === "Menunggu Co-Admin"
      ) {
        pendingVerificationCount += 1;
        continue;
      }

      if (trx.status_verifikasi !== "Disetujui") continue;

      const prog = programMap.get(trx.id_program);
      const katObj = Array.isArray(trx.kategori)
        ? trx.kategori[0]
        : trx.kategori;
      const userObj = Array.isArray(trx.pengguna)
        ? trx.pengguna[0]
        : trx.pengguna;
      const v1Obj = Array.isArray(trx.verifikator1)
        ? trx.verifikator1[0]
        : trx.verifikator1;
      const v2Obj = Array.isArray(trx.verifikator2)
        ? trx.verifikator2[0]
        : trx.verifikator2;
      const tagObj = Array.isArray(trx.tagihan) ? trx.tagihan[0] : trx.tagihan;

      const arusKas: "Masuk" | "Keluar" =
        katObj?.jenis_kategori === "Keluar" ? "Keluar" : "Masuk";
      const nominal = Number(trx.nominal) || 0;
      const jenisProgram = prog?.jenis_program || "Kas Rutin";

      // Hitung KPI
      if (arusKas === "Masuk") {
        totalPemasukan += nominal;
        methodTotals[trx.mode_pembayaran] += nominal;
      } else {
        totalPengeluaran += nominal;
        countPengeluaran += 1;
      }

      const delta = arusKas === "Masuk" ? nominal : -nominal;
      if (jenisProgram === "Kas Rutin") {
        saldoKasRutinAktif += delta;
      }

      // Format Tanggal & Bulan
      const trxDate = new Date(trx.tanggal_transaksi);
      const monthKey = trx.tanggal_transaksi.slice(0, 7); // YYYY-MM
      const monthLabel = trxDate.toLocaleDateString("id-ID", {
        month: "long",
        year: "numeric",
      });
      const tanggalFormatted = trxDate.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });

      // Akumulasi Arsip Bulanan
      const mEntry = monthlyMap.get(monthKey) || {
        month_key: monthKey,
        month_label: monthLabel,
        kas_rutin: 0,
        cicilan_pribadi: 0,
        kegiatan: 0,
      };
      if (jenisProgram === "Kas Rutin") mEntry.kas_rutin += delta;
      else if (jenisProgram === "Barang Pribadi") mEntry.cicilan_pribadi += delta;
      else mEntry.kegiatan += delta;
      monthlyMap.set(monthKey, mEntry);

      // Judul & Subjudul Baris
      let judul = `${prog?.nama_program || "Program Kas"}${
        tagObj?.periode ? ` ${tagObj.periode}` : ""
      }`;
      let subjek = userObj?.nama_lengkap || "Anggota";

      if (arusKas === "Keluar" && trx.keterangan) {
        const parts = trx.keterangan.split("|").map((s) => s.trim());
        judul = parts[0] || judul;
        subjek = parts[1] || subjek;
      }

      // Nama Pencatat / Verifikator
      let verifikatorLabel = v1Obj?.nama_lengkap || userObj?.nama_lengkap || "Admin";
      if (v1Obj?.nama_lengkap && v2Obj?.nama_lengkap) {
        const first1 = v1Obj.nama_lengkap.split(" ")[0];
        const first2 = v2Obj.nama_lengkap.split(" ")[0];
        verifikatorLabel = `${first1} & ${first2}`;
      } else if (trx.mode_pembayaran === "Tunai" && arusKas === "Masuk") {
        verifikatorLabel = "Dicek 2 Admin";
      }

      transactions.push({
        id_transaksi: trx.id_transaksi,
        tanggal_iso: trx.tanggal_transaksi,
        tanggal_formatted: tanggalFormatted,
        month_key: monthKey,
        month_label: monthLabel,
        judul,
        subjek,
        nama_program: prog?.nama_program || "Program Kas",
        jenis_program: jenisProgram,
        arus_kas: arusKas,
        mode_pembayaran: trx.mode_pembayaran,
        verifikator: verifikatorLabel,
        nominal,
      });
    }
  }

  // Susun Arsip Saldo Bulanan terurut dari bulan terbaru
  const monthlyArchives: MonthlyArchiveSummary[] = Array.from(
    monthlyMap.values()
  ).sort((a, b) => b.month_key.localeCompare(a.month_key));

  const programOptions: TransactionProgramOption[] = rawPrograms.map((p) => ({
    id_program: p.id_program,
    nama_program: p.nama_program,
    jenis_program: p.jenis_program,
  }));

  return (
    <GroupTransactionsView
      group={{
        id_kelompok: groupData.id_kelompok,
        nama_kelompok: groupData.nama_kelompok,
        jenis_kelompok: groupData.jenis_kelompok,
        kode_grup: groupData.kode_grup,
        inisial: getInitials(groupData.nama_kelompok),
      }}
      currentUserRole={currentMembership.jabatan}
      switcherGroups={switcherGroups}
      programs={programOptions}
      transactions={transactions}
      kpi={{
        total_pemasukan: totalPemasukan,
        total_pengeluaran: totalPengeluaran,
        count_pengeluaran: countPengeluaran,
        saldo_kas_rutin: saldoKasRutinAktif,
        method_totals: methodTotals,
      }}
      monthlyArchives={monthlyArchives}
      pendingVerificationCount={pendingVerificationCount}
      unreadNotifCount={(notifRes.data || []).length}
      totalActiveMembers={membersCountRes.count || 0}
    />
  );
}
