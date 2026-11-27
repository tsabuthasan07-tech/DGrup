import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import GroupProgramView, {
  type GroupSwitcherOption,
  type MatrixCellStatus,
  type ProgramMatrixMemberRow,
  type ProgramWithMatrix,
} from "@/components/GroupProgramView";

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "DG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function ProgramPageSkeleton() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] p-gutter-sm sm:p-gutter-lg">
      <div className="max-w-[1280px] mx-auto bg-surface rounded-xl border border-outline/80 p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-lg animate-pulse">
        <div className="h-14 border-b border-outline/80" />
        <div className="h-12 w-72 rounded-default bg-surface-tint" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-44 rounded-md bg-surface-tint" />
          ))}
        </div>
        <div className="h-80 rounded-md bg-surface-tint" />
      </div>
    </div>
  );
}

export default function GroupProgramPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<ProgramPageSkeleton />}>
      <GroupProgramContent params={params} />
    </Suspense>
  );
}

async function GroupProgramContent({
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

  // 2. Pastikan user anggota aktif di grup `[id]`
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

  // 3. Query paralel: detail grup, switcher grup aktif, anggota aktif, program_kas, notifikasi
  const [groupRes, userGroupsRes, membersRes, programsRes, notifRes] =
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
          pengguna ( id_pengguna, nama_lengkap, nim, no_hp )
        `
        )
        .eq("id_kelompok", groupId)
        .eq("status_persetujuan", "Aktif")
        .order("id_keanggotaan", { ascending: true }),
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

  // Group Switcher options
  const switcherGroups: GroupSwitcherOption[] = [];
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

  // Daftar anggota aktif
  const activeMembers = (membersRes.data || []).map((m) => {
    const pObj = Array.isArray(m.pengguna) ? m.pengguna[0] : m.pengguna;
    return {
      id_keanggotaan: m.id_keanggotaan,
      id_pengguna: m.id_pengguna,
      nama_lengkap: pObj?.nama_lengkap || "Anggota",
      nim: pObj?.nim || null,
      no_hp: pObj?.no_hp || null,
    };
  });

  const rawPrograms = programsRes.data || [];
  const programIds = rawPrograms.map((p) => p.id_program);

  const programSaldoMap = new Map<number, number>();
  let pendingVerificationCount = 0;

  // Struktur termin & tagihan per program
  const termsByProgram = new Map<
    number,
    Map<string, { periode: string; nominal: number; tanggal_jatuh_tempo: string }>
  >();
  const tagihanLookup = new Map<
    string,
    {
      status_tagihan: string;
      nominal: number;
      tanggal_jatuh_tempo: string;
    }
  >();

  if (programIds.length > 0) {
    const [trxRes, tagihanRes] = await Promise.all([
      supabase
        .from("transaksi")
        .select(
          `
          id_program,
          nominal,
          status_verifikasi,
          kategori ( jenis_kategori )
        `
        )
        .in("id_program", programIds),
      supabase
        .from("tagihan")
        .select(
          "id_tagihan, id_keanggotaan, id_program, nominal, periode, status_tagihan, tanggal_jatuh_tempo"
        )
        .in("id_program", programIds)
        .order("tanggal_jatuh_tempo", { ascending: true }),
    ]);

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
        pendingVerificationCount += 1;
      }
    }

    for (const t of tagihanRes.data || []) {
      if (!termsByProgram.has(t.id_program)) {
        termsByProgram.set(t.id_program, new Map());
      }
      const pTerms = termsByProgram.get(t.id_program)!;
      if (!pTerms.has(t.periode)) {
        pTerms.set(t.periode, {
          periode: t.periode,
          nominal: Number(t.nominal) || 0,
          tanggal_jatuh_tempo: t.tanggal_jatuh_tempo,
        });
      }

      tagihanLookup.set(`${t.id_program}::${t.id_keanggotaan}::${t.periode}`, {
        status_tagihan: t.status_tagihan,
        nominal: Number(t.nominal) || 0,
        tanggal_jatuh_tempo: t.tanggal_jatuh_tempo,
      });
    }
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Susun ProgramWithMatrix untuk setiap program
  const programsWithMatrix: ProgramWithMatrix[] = rawPrograms.map((prog) => {
    const termsMap = termsByProgram.get(prog.id_program);
    const terms = termsMap ? Array.from(termsMap.values()) : [];

    const memberRows: ProgramMatrixMemberRow[] = activeMembers.map((mem) => {
      let totalBayar = 0;
      let unpaidCount = 0;
      const cells: Record<string, MatrixCellStatus> = {};

      for (const term of terms) {
        const key = `${prog.id_program}::${mem.id_keanggotaan}::${term.periode}`;
        const t = tagihanLookup.get(key);

        if (!t) {
          cells[term.periode] = "Terjadwal";
          continue;
        }

        if (t.status_tagihan === "Lunas") {
          cells[term.periode] = "Lunas";
          totalBayar += t.nominal;
        } else if (t.status_tagihan === "Menunggu Verifikasi") {
          cells[term.periode] = "Verifikasi";
          unpaidCount += 1;
        } else {
          unpaidCount += 1;
          const due = new Date(t.tanggal_jatuh_tempo);
          due.setHours(0, 0, 0, 0);
          const diffDays = Math.round(
            (due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
          );

          if (diffDays < 0 || t.status_tagihan === "Ditolak") {
            cells[term.periode] = "Lewat Batas";
          } else if (diffDays <= 1 || t.status_tagihan === "Masa Tenggang") {
            cells[term.periode] = "Jatuh Tempo H-1";
          } else {
            cells[term.periode] = "Terjadwal";
          }
        }
      }

      const isFullyPaid = terms.length > 0 && unpaidCount === 0;

      return {
        id_keanggotaan: mem.id_keanggotaan,
        id_pengguna: mem.id_pengguna,
        nama_lengkap: mem.nama_lengkap,
        nim: mem.nim,
        no_hp: mem.no_hp,
        cells,
        total_bayar: totalBayar,
        is_fully_paid: isFullyPaid,
      };
    });

    const terkumpul = programSaldoMap.get(prog.id_program) || 0;
    const target = Number(prog.target_dana) || 0;
    const persentase =
      target > 0 ? Math.min(100, Math.round((terkumpul / target) * 100)) : 0;

    return {
      id_program: prog.id_program,
      nama_program: prog.nama_program,
      jenis_program: prog.jenis_program,
      status_program: prog.status_program,
      target_dana: target,
      terkumpul,
      persentase,
      tanggal_mulai: prog.tanggal_mulai,
      terms,
      member_rows: memberRows,
    };
  });

  return (
    <GroupProgramView
      group={{
        id_kelompok: groupData.id_kelompok,
        nama_kelompok: groupData.nama_kelompok,
        jenis_kelompok: groupData.jenis_kelompok,
        kode_grup: groupData.kode_grup,
        inisial: getInitials(groupData.nama_kelompok),
      }}
      currentUserRole={currentMembership.jabatan}
      switcherGroups={switcherGroups}
      programs={programsWithMatrix}
      pendingVerificationCount={pendingVerificationCount}
      unreadNotifCount={(notifRes.data || []).length}
      totalActiveMembers={activeMembers.length}
    />
  );
}
