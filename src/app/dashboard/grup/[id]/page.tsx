import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import GroupDashboardView, {
  type BillingPeriodItem,
  type GroupMemberItem,
  type GroupProgramSummary,
  type GroupSwitcherItem,
  type PendingVerificationItem,
} from "@/components/GroupDashboardView";

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "DG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getRelativeTimeId(isoDate: string, nowMs: number): string {
  const diffMin = Math.max(
    1,
    Math.floor((nowMs - new Date(isoDate).getTime()) / 60000)
  );
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} hari lalu`;
}

function GroupDashboardSkeleton() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] p-gutter-sm sm:p-gutter-lg">
      <div className="max-w-[1280px] mx-auto bg-surface rounded-xl border border-outline/80 p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-lg animate-pulse">
        <div className="h-14 border-b border-outline/80" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
          <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
            <div className="h-64 rounded-md bg-primary-container/50" />
            <div className="h-80 rounded-md bg-surface-tint" />
          </div>
          <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
            <div className="h-52 rounded-md bg-surface-tint" />
            <div className="h-72 rounded-md bg-surface-tint" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function GroupDashboardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<GroupDashboardSkeleton />}>
      <GroupDashboardContent params={params} />
    </Suspense>
  );
}

async function GroupDashboardContent({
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

  // 2. Verifikasi apakah user anggota aktif grup `[id]`
  const { data: currentMembership } = await supabase
    .from("keanggotaan")
    .select("id_keanggotaan, jabatan, status_persetujuan")
    .eq("id_kelompok", groupId)
    .eq("id_pengguna", user.id)
    .eq("status_persetujuan", "Aktif")
    .maybeSingle();

  if (!currentMembership) {
    redirect("/dashboard");
  }

  // 3. Ambil detail grup aktif, profil user, dan daftar grup aktif lain untuk Group Switcher
  const [groupRes, profileRes, userGroupsRes, membersRes, programsRes, notifRes] =
    await Promise.all([
      supabase
        .from("kelompok_kas")
        .select(
          "id_kelompok, nama_kelompok, jenis_kelompok, kode_grup, deskripsi, url_qris_statis, tanggal_dibentuk"
        )
        .eq("id_kelompok", groupId)
        .single(),
      supabase
        .from("pengguna")
        .select("id_pengguna, nama_lengkap, email, nim, no_hp")
        .eq("id_pengguna", user.id)
        .maybeSingle(),
      supabase
        .from("keanggotaan")
        .select(
          `
          id_kelompok,
          jabatan,
          kelompok_kas ( id_kelompok, nama_kelompok, jenis_kelompok )
        `
        )
        .eq("id_pengguna", user.id)
        .eq("status_persetujuan", "Aktif"),
      supabase
        .from("keanggotaan")
        .select(
          `
          id_keanggotaan,
          id_pengguna,
          jabatan,
          pengguna ( id_pengguna, nama_lengkap, nim, no_hp, email )
        `
        )
        .eq("id_kelompok", groupId)
        .eq("status_persetujuan", "Aktif"),
      supabase
        .from("program_kas")
        .select(
          "id_program, nama_program, jenis_program, status_program, target_dana, tanggal_mulai"
        )
        .eq("id_kelompok", groupId)
        .order("id_program", { ascending: true }),
      supabase
        .from("notifikasi")
        .select("id_notifikasi")
        .eq("id_pengguna", user.id)
        .eq("status_baca", "Belum"),
    ]);

  if (!groupRes.data) {
    redirect("/dashboard");
  }

  const groupData = groupRes.data;

  // Resolusi URL publik/signed untuk gambar QRIS jika ada
  let qrisImageUrl: string | null = null;
  if (groupData.url_qris_statis) {
    if (groupData.url_qris_statis.startsWith("http")) {
      qrisImageUrl = groupData.url_qris_statis;
    } else {
      const { data: signedQris } = await supabase.storage
        .from("qris-grup")
        .createSignedUrl(groupData.url_qris_statis, 3600);
      if (signedQris?.signedUrl) {
        qrisImageUrl = signedQris.signedUrl;
      } else {
        const { data: pubQris } = supabase.storage
          .from("qris-grup")
          .getPublicUrl(groupData.url_qris_statis);
        qrisImageUrl = pubQris.publicUrl;
      }
    }
  }

  const namaLengkapUser =
    profileRes.data?.nama_lengkap ||
    user.email?.split("@")[0] ||
    "Mahasiswa";
  const namaDepanUser = namaLengkapUser.trim().split(/\s+/)[0] || "Mahasiswa";

  // Daftar Group Switcher
  const switcherGroups: GroupSwitcherItem[] = [];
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
      jabatan: row.jabatan,
    });
  }

  // Daftar Anggota Aktif
  const members: GroupMemberItem[] = [];
  const memberByKeanggotaanId = new Map<number, GroupMemberItem>();
  for (const m of membersRes.data || []) {
    const pObj = Array.isArray(m.pengguna) ? m.pengguna[0] : m.pengguna;
    const nama = pObj?.nama_lengkap || "Anggota";
    const item: GroupMemberItem = {
      id_keanggotaan: m.id_keanggotaan,
      id_pengguna: m.id_pengguna,
      nama_lengkap: nama,
      inisial: getInitials(nama),
      jabatan: m.jabatan,
      nim: pObj?.nim || null,
      no_hp: pObj?.no_hp || null,
    };
    members.push(item);
    memberByKeanggotaanId.set(m.id_keanggotaan, item);
  }

  const rawPrograms = programsRes.data || [];
  const programIds = rawPrograms.map((p) => p.id_program);
  const programMap = new Map(rawPrograms.map((p) => [p.id_program, p]));

  // 4. Ambil transaksi (untuk saldo per program & antrean verifikasi) dan tagihan grup
  const programSaldoMap = new Map<number, number>();
  const pendingVerifications: PendingVerificationItem[] = [];
  const billingPeriods: BillingPeriodItem[] = [];

  const now = new Date();
  const nowMs = now.getTime();
  const todayMidnight = new Date(now);
  todayMidnight.setHours(0, 0, 0, 0);

  if (programIds.length > 0) {
    const [trxRes, tagihanRes] = await Promise.all([
      supabase
        .from("transaksi")
        .select(
          `
          id_transaksi,
          id_program,
          id_pengguna,
          id_tagihan,
          nominal,
          mode_pembayaran,
          status_verifikasi,
          keterangan,
          url_bukti_bayar,
          created_at,
          kategori ( jenis_kategori ),
          pengguna!transaksi_id_pengguna_fkey ( nama_lengkap )
        `
        )
        .in("id_program", programIds)
        .order("created_at", { ascending: false }),
      supabase
        .from("tagihan")
        .select(
          "id_tagihan, id_keanggotaan, id_program, nominal, periode, status_tagihan, tanggal_jatuh_tempo"
        )
        .in("id_program", programIds)
        .order("tanggal_jatuh_tempo", { ascending: true }),
    ]);

    // Proses Transaksi -> Saldo & Antrean Verifikasi
    for (const trx of trxRes.data || []) {
      if (trx.status_verifikasi === "Disetujui") {
        const katObj = Array.isArray(trx.kategori)
          ? trx.kategori[0]
          : trx.kategori;
        const delta =
          katObj?.jenis_kategori === "Keluar"
            ? -Number(trx.nominal)
            : Number(trx.nominal);
        programSaldoMap.set(
          trx.id_program,
          (programSaldoMap.get(trx.id_program) || 0) + delta
        );
      } else if (
        trx.status_verifikasi === "Pending" ||
        trx.status_verifikasi === "Menunggu Co-Admin"
      ) {
        const pObj = Array.isArray(trx.pengguna)
          ? trx.pengguna[0]
          : trx.pengguna;
        const namaPengaju = pObj?.nama_lengkap || "Anggota";
        const prog = programMap.get(trx.id_program);

        // Signed URL untuk pratinjau bukti bayar dari bucket `bukti-bayar`
        let buktiSignedUrl: string | null = null;
        if (trx.url_bukti_bayar) {
          if (trx.url_bukti_bayar.startsWith("http")) {
            buktiSignedUrl = trx.url_bukti_bayar;
          } else {
            const { data: signed } = await supabase.storage
              .from("bukti-bayar")
              .createSignedUrl(trx.url_bukti_bayar, 3600);
            buktiSignedUrl = signed?.signedUrl || null;
          }
        }

        const methodLabel =
          trx.mode_pembayaran === "Tunai"
            ? trx.status_verifikasi === "Menunggu Co-Admin"
              ? "Tunai — Cek 2 Admin 1/2"
              : "Tunai — Cek 2 Admin 0/2"
            : trx.mode_pembayaran === "QRIS"
            ? "QRIS Statis"
            : "Transfer Bank";

        pendingVerifications.push({
          id_transaksi: trx.id_transaksi,
          nama_pengaju: namaPengaju,
          inisial_pengaju: getInitials(namaPengaju),
          nama_program: prog?.nama_program || "Program Kas",
          keterangan: trx.keterangan || prog?.nama_program || "Setoran Kas",
          mode_pembayaran: trx.mode_pembayaran,
          method_label: methodLabel,
          status_verifikasi: trx.status_verifikasi,
          nominal: Number(trx.nominal) || 0,
          waktu_relatif: getRelativeTimeId(trx.created_at, nowMs),
          bukti_url: buktiSignedUrl,
        });
      }
    }

    // Proses Tagihan -> Kelompokkan per (id_program + periode) untuk Matriks Jadwal Tagihan
    const periodMap = new Map<
      string,
      {
        id_program: number;
        nama_program: string;
        jenis_program: "Kas Rutin" | "Barang Pribadi" | "Kegiatan";
        periode: string;
        nominal: number;
        tanggal_jatuh_tempo: string;
        total_anggota: number;
        lunas_count: number;
        unpaid_members: GroupMemberItem[];
        user_tagihan_id: number | null;
        user_tagihan_status: string | null;
      }
    >();

    for (const t of tagihanRes.data || []) {
      const prog = programMap.get(t.id_program);
      if (!prog) continue;
      const key = `${t.id_program}::${t.periode}`;
      const existing = periodMap.get(key) || {
        id_program: t.id_program,
        nama_program: prog.nama_program,
        jenis_program: prog.jenis_program,
        periode: t.periode,
        nominal: Number(t.nominal) || 0,
        tanggal_jatuh_tempo: t.tanggal_jatuh_tempo,
        total_anggota: 0,
        lunas_count: 0,
        unpaid_members: [],
        user_tagihan_id: null,
        user_tagihan_status: null,
      };

      existing.total_anggota += 1;
      if (t.status_tagihan === "Lunas") {
        existing.lunas_count += 1;
      } else {
        const mem = memberByKeanggotaanId.get(t.id_keanggotaan);
        if (mem) {
          existing.unpaid_members.push(mem);
        }
      }

      if (t.id_keanggotaan === currentMembership.id_keanggotaan) {
        existing.user_tagihan_id = t.id_tagihan;
        existing.user_tagihan_status = t.status_tagihan;
      }

      periodMap.set(key, existing);
    }

    for (const [key, item] of periodMap.entries()) {
      const dueDate = new Date(item.tanggal_jatuh_tempo);
      const dueMidnight = new Date(dueDate);
      dueMidnight.setHours(0, 0, 0, 0);
      const diffDays = Math.round(
        (dueMidnight.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
      );

      let badgeStatus: string;
      let statusTone: "emerald" | "amber" | "blue" | "neutral";
      if (item.total_anggota > 0 && item.lunas_count === item.total_anggota) {
        badgeStatus = "Tercapai";
        statusTone = "emerald";
      } else if (diffDays === 1) {
        badgeStatus = "H-1 Besok";
        statusTone = "amber";
      } else if (diffDays === 0) {
        badgeStatus = "Hari Ini";
        statusTone = "amber";
      } else if (diffDays < 0) {
        badgeStatus = `Lewat ${Math.abs(diffDays)} Hari`;
        statusTone = "amber";
      } else if (diffDays <= 7) {
        badgeStatus = `H-${diffDays}`;
        statusTone = "blue";
      } else {
        badgeStatus = "Terjadwal";
        statusTone = "neutral";
      }

      billingPeriods.push({
        key,
        id_program: item.id_program,
        nama_program: item.nama_program,
        jenis_program: item.jenis_program,
        periode: item.periode,
        nominal: item.nominal,
        tanggal_jatuh_tempo: item.tanggal_jatuh_tempo,
        month_index: dueDate.getMonth(),
        year: dueDate.getFullYear(),
        total_anggota: item.total_anggota,
        lunas_count: item.lunas_count,
        badge_status: badgeStatus,
        status_tone: statusTone,
        unpaid_members: item.unpaid_members,
        user_tagihan_id: item.user_tagihan_id,
        user_tagihan_status: item.user_tagihan_status,
      });
    }
  }

  const programs: GroupProgramSummary[] = rawPrograms.map((p) => ({
    id_program: p.id_program,
    nama_program: p.nama_program,
    jenis_program: p.jenis_program,
    status_program: p.status_program,
    target_dana: Number(p.target_dana) || 0,
    saldo: programSaldoMap.get(p.id_program) || 0,
  }));

  return (
    <GroupDashboardView
      group={{
        id_kelompok: groupData.id_kelompok,
        nama_kelompok: groupData.nama_kelompok,
        jenis_kelompok: groupData.jenis_kelompok,
        kode_grup: groupData.kode_grup,
        deskripsi: groupData.deskripsi,
        qris_url: qrisImageUrl,
        inisial: getInitials(groupData.nama_kelompok),
      }}
      currentUser={{
        id_pengguna: user.id,
        nama_lengkap: namaLengkapUser,
        nama_depan: namaDepanUser,
        jabatan: currentMembership.jabatan,
      }}
      switcherGroups={switcherGroups}
      members={members}
      programs={programs}
      billingPeriods={billingPeriods}
      pendingVerifications={pendingVerifications}
      unreadNotifCount={(notifRes.data || []).length}
      initialMonth={now.getMonth()}
      initialYear={now.getFullYear()}
    />
  );
}
