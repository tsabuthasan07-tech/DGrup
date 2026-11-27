import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import DashboardView, {
  type DashboardGroupItem,
  type DashboardUserProfile,
  type MemberAvatarItem,
  type NotificationItem,
  type PosSaldoSummary,
  type TagihanAlertSummary,
} from "@/components/DashboardView";

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "DG";
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function DashboardSkeleton() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <div className="h-18 bg-surface border-b border-outline" />
      <main className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-page-margin py-8 flex flex-col gap-gutter-xl animate-pulse">
        <div className="h-10 w-64 rounded-default bg-outline/70" />
        <div className="h-24 rounded-md bg-surface-tint border-2 border-dashed border-primary/30" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-72 rounded-lg bg-surface border border-outline" />
          ))}
        </div>
      </main>
    </div>
  );
}

// Shell statis: bagian dinamis di-stream lewat <Suspense> (wajib untuk cacheComponents)
export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  // Tandai render dinamis sebelum membaca cookies/sesi Supabase
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // 2. Ambil profil user dari tabel `pengguna` (jika belum tersinkron, buat/ambil dari user_metadata)
  const { data: existingProfile } = await supabase
    .from("pengguna")
    .select("id_pengguna, nama_lengkap, email, nim")
    .eq("id_pengguna", user.id)
    .maybeSingle();

  let profileRow = existingProfile;

  if (!profileRow) {
    const meta = user.user_metadata || {};
    const fallbackName =
      typeof meta.nama_lengkap === "string" && meta.nama_lengkap.trim()
        ? meta.nama_lengkap.trim()
        : user.email?.split("@")[0] || "Mahasiswa DGrup";
    const fallbackNim = typeof meta.nim === "string" ? meta.nim : null;
    const fallbackHp = typeof meta.no_hp === "string" ? meta.no_hp : null;

    const { data: insertedProfile } = await supabase
      .from("pengguna")
      .insert({
        id_pengguna: user.id,
        email: user.email || "",
        nama_lengkap: fallbackName,
        nim: fallbackNim,
        no_hp: fallbackHp,
      })
      .select("id_pengguna, nama_lengkap, email, nim")
      .maybeSingle();

    profileRow = insertedProfile || {
      id_pengguna: user.id,
      nama_lengkap: fallbackName,
      email: user.email || "",
      nim: fallbackNim,
    };
  }

  const userProfile: DashboardUserProfile = {
    id_pengguna: profileRow.id_pengguna,
    nama_lengkap: profileRow.nama_lengkap,
    email: profileRow.email,
    nim: profileRow.nim,
    inisial: getInitials(profileRow.nama_lengkap),
  };

  // 3. Ambil notifikasi milik pengguna
  const { data: rawNotifikasi } = await supabase
    .from("notifikasi")
    .select("id_notifikasi, isi_pesan, status_baca, tanggal_kirim")
    .eq("id_pengguna", user.id)
    .order("tanggal_kirim", { ascending: false })
    .limit(15);

  const notifications: NotificationItem[] = (rawNotifikasi || []).map((n) => ({
    id_notifikasi: n.id_notifikasi,
    isi_pesan: n.isi_pesan,
    status_baca: n.status_baca,
    tanggal_kirim: n.tanggal_kirim,
  }));

  // 4. Ambil seluruh keanggotaan grup yang diikuti user beserta detail `kelompok_kas`
  const { data: rawMemberships } = await supabase
    .from("keanggotaan")
    .select(
      `
      id_keanggotaan,
      id_kelompok,
      jabatan,
      status_persetujuan,
      tanggal_gabung,
      kelompok_kas (
        id_kelompok,
        nama_kelompok,
        deskripsi,
        jenis_kelompok,
        kode_grup,
        tanggal_dibentuk
      )
    `
    )
    .eq("id_pengguna", user.id)
    .neq("status_persetujuan", "Ditolak")
    .order("id_keanggotaan", { ascending: false });

  const memberships = rawMemberships || [];
  const activeGroupIds = memberships
    .filter((m) => m.status_persetujuan === "Aktif")
    .map((m) => m.id_kelompok);
  const activeMembershipIds = memberships
    .filter((m) => m.status_persetujuan === "Aktif")
    .map((m) => m.id_keanggotaan);

  // Maps untuk menyimpan rincian anggota, pos saldo program_kas, dan tagihan
  const groupMembersMap = new Map<
    number,
    { count: number; avatars: MemberAvatarItem[] }
  >();
  const groupProgramsMap = new Map<number, PosSaldoSummary[]>();
  const membershipTagihanMap = new Map<number, TagihanAlertSummary>();

  if (activeGroupIds.length > 0) {
    // 4a. Ambil anggota aktif dari grup-grup tersebut untuk jumlah anggota & deretan inisial avatar
    const { data: allGroupMembers } = await supabase
      .from("keanggotaan")
      .select(
        `
        id_kelompok,
        id_pengguna,
        pengguna (
          id_pengguna,
          nama_lengkap
        )
      `
      )
      .in("id_kelompok", activeGroupIds)
      .eq("status_persetujuan", "Aktif");

    for (const row of allGroupMembers || []) {
      const existing = groupMembersMap.get(row.id_kelompok) || {
        count: 0,
        avatars: [],
      };
      existing.count += 1;

      const pObj = Array.isArray(row.pengguna) ? row.pengguna[0] : row.pengguna;
      const nama = pObj?.nama_lengkap || "Anggota";
      if (existing.avatars.length < 4) {
        existing.avatars.push({
          id_pengguna: row.id_pengguna,
          nama_lengkap: nama,
          inisial: getInitials(nama),
        });
      }
      groupMembersMap.set(row.id_kelompok, existing);
    }

    // 4b. Ambil program_kas dari grup-grup aktif
    const { data: allPrograms } = await supabase
      .from("program_kas")
      .select(
        "id_program, id_kelompok, nama_program, jenis_program, target_dana, status_program"
      )
      .in("id_kelompok", activeGroupIds);

    const programsList = allPrograms || [];
    const programIds = programsList.map((p) => p.id_program);

    // Hitung saldo nyata per program_kas dari transaksi yang sudah `Disetujui`
    const programSaldoMap = new Map<number, number>();

    if (programIds.length > 0) {
      const { data: approvedTrx } = await supabase
        .from("transaksi")
        .select(
          `
          id_program,
          nominal,
          kategori (
            jenis_kategori
          )
        `
        )
        .in("id_program", programIds)
        .eq("status_verifikasi", "Disetujui");

      for (const trx of approvedTrx || []) {
        const katObj = Array.isArray(trx.kategori)
          ? trx.kategori[0]
          : trx.kategori;
        const jenis = katObj?.jenis_kategori || "Masuk";
        const prevSaldo = programSaldoMap.get(trx.id_program) || 0;
        const delta = jenis === "Keluar" ? -Number(trx.nominal) : Number(trx.nominal);
        programSaldoMap.set(trx.id_program, prevSaldo + delta);
      }

      // Jika terdapat arsip_saldo_bulanan terbaru namun belum ada transaksi berjalan, gunakan sebagai fallback tambahan bila diperlukan
    }

    for (const prog of programsList) {
      const list = groupProgramsMap.get(prog.id_kelompok) || [];
      list.push({
        id_program: prog.id_program,
        nama_program: prog.nama_program,
        jenis_program: prog.jenis_program,
        saldo: programSaldoMap.get(prog.id_program) || 0,
        target_dana: Number(prog.target_dana) || 0,
      });
      groupProgramsMap.set(prog.id_kelompok, list);
    }

    // 4c. Ambil tagihan user yang belum lunas (`Belum`, `Masa Tenggang`, `Ditolak`)
    if (activeMembershipIds.length > 0) {
      const { data: rawTagihan } = await supabase
        .from("tagihan")
        .select(
          "id_tagihan, id_keanggotaan, nominal, periode, status_tagihan, tanggal_jatuh_tempo"
        )
        .in("id_keanggotaan", activeMembershipIds)
        .in("status_tagihan", ["Belum", "Masa Tenggang", "Ditolak"])
        .order("tanggal_jatuh_tempo", { ascending: true });

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      for (const t of rawTagihan || []) {
        const existingAlert = membershipTagihanMap.get(t.id_keanggotaan) || {
          jumlah_tagihan_aktif: 0,
          total_nominal_tagihan: 0,
          periode_terdekat: null,
          status_terdekat: null,
          label_jatuh_tempo: null,
        };
        existingAlert.jumlah_tagihan_aktif += 1;
        existingAlert.total_nominal_tagihan += Number(t.nominal) || 0;
        if (!existingAlert.periode_terdekat) {
          existingAlert.periode_terdekat = t.periode;
          existingAlert.status_terdekat = t.status_tagihan;

          // Label jatuh tempo dihitung di server agar tidak terjadi hydration mismatch
          const due = new Date(t.tanggal_jatuh_tempo);
          due.setHours(0, 0, 0, 0);
          const diffDays = Math.round(
            (due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
          );
          existingAlert.label_jatuh_tempo =
            diffDays > 0
              ? `H-${diffDays}`
              : diffDays === 0
              ? "Hari Ini"
              : `Lewat ${Math.abs(diffDays)} Hari`;
        }
        membershipTagihanMap.set(t.id_keanggotaan, existingAlert);
      }
    }
  }

  // 5. Susun daftar DashboardGroupItem untuk dikirim ke Client Component
  const groups: DashboardGroupItem[] = [];

  for (const m of memberships) {
    const kObj = Array.isArray(m.kelompok_kas)
      ? m.kelompok_kas[0]
      : m.kelompok_kas;
    if (!kObj) continue;

    const memberStats = groupMembersMap.get(m.id_kelompok) || {
      count: m.status_persetujuan === "Aktif" ? 1 : 0,
      avatars:
        m.status_persetujuan === "Aktif"
          ? [
              {
                id_pengguna: userProfile.id_pengguna,
                nama_lengkap: userProfile.nama_lengkap,
                inisial: userProfile.inisial,
              },
            ]
          : [],
    };

    const posList = groupProgramsMap.get(m.id_kelompok) || [];
    const totalSaldoGrup = posList.reduce((acc, item) => acc + item.saldo, 0);
    const tagihanAlert = membershipTagihanMap.get(m.id_keanggotaan) || null;

    groups.push({
      id_keanggotaan: m.id_keanggotaan,
      id_kelompok: kObj.id_kelompok,
      nama_kelompok: kObj.nama_kelompok,
      deskripsi: kObj.deskripsi,
      jenis_kelompok: kObj.jenis_kelompok,
      kode_grup: kObj.kode_grup,
      tanggal_dibentuk: kObj.tanggal_dibentuk,
      jabatan: m.jabatan,
      status_persetujuan: m.status_persetujuan,
      tanggal_gabung: m.tanggal_gabung,
      jumlah_anggota_aktif: memberStats.count,
      anggota_avatars: memberStats.avatars,
      pos_saldo: posList,
      total_saldo_grup: totalSaldoGrup,
      tagihan_alert: tagihanAlert,
    });
  }

  return (
    <DashboardView
      userProfile={userProfile}
      groups={groups}
      notifications={notifications}
    />
  );
}
