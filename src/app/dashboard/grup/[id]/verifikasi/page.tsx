import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import GroupVerificationView, {
  type VerificationGroupSwitcherItem,
  type VerificationQueueItem,
} from "@/components/GroupVerificationView";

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

function VerificationPageSkeleton() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] p-gutter-sm sm:p-gutter-lg">
      <div className="max-w-[1280px] mx-auto bg-surface rounded-xl border border-outline/80 p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-lg animate-pulse">
        <div className="h-14 border-b border-outline/80" />
        <div className="h-16 rounded-md bg-surface-tint" />
        <div className="grid grid-cols-1 lg:grid-cols-[38%_1fr] gap-4">
          <div className="h-[460px] rounded-lg bg-surface-tint" />
          <div className="h-[460px] rounded-lg bg-surface-tint" />
        </div>
      </div>
    </div>
  );
}

export default function GroupVerificationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<VerificationPageSkeleton />}>
      <GroupVerificationContent params={params} />
    </Suspense>
  );
}

async function GroupVerificationContent({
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

  // 2. Pastikan user adalah Admin Utama atau Co-Admin di grup `[id]`
  const { data: currentMembership } = await supabase
    .from("keanggotaan")
    .select("jabatan, status_persetujuan")
    .eq("id_kelompok", groupId)
    .eq("id_pengguna", user.id)
    .eq("status_persetujuan", "Aktif")
    .maybeSingle();

  if (
    !currentMembership ||
    (currentMembership.jabatan !== "Admin Utama" &&
      currentMembership.jabatan !== "Co-Admin")
  ) {
    redirect(`/dashboard/grup/${groupId}`);
  }

  // 3. Query paralel: detail grup, daftar admin grup, grup switcher, program_kas, notifikasi, total anggota
  const [groupRes, adminsRes, userGroupsRes, programsRes, notifRes, membersCountRes] =
    await Promise.all([
      supabase
        .from("kelompok_kas")
        .select("id_kelompok, nama_kelompok, jenis_kelompok, kode_grup")
        .eq("id_kelompok", groupId)
        .single(),
      supabase
        .from("keanggotaan")
        .select("jabatan, pengguna ( id_pengguna, nama_lengkap )")
        .eq("id_kelompok", groupId)
        .in("jabatan", ["Admin Utama", "Co-Admin"])
        .eq("status_persetujuan", "Aktif"),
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
        .eq("id_kelompok", groupId),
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

  // Daftar nama Admin Utama & Co-Admin untuk badge Mode Co-Admin
  const adminNames: string[] = [];
  const adminNameById = new Map<string, string>();
  for (const row of adminsRes.data || []) {
    const pObj = Array.isArray(row.pengguna) ? row.pengguna[0] : row.pengguna;
    if (pObj?.nama_lengkap) {
      adminNames.push(pObj.nama_lengkap);
      adminNameById.set(pObj.id_pengguna, pObj.nama_lengkap);
    }
  }

  // Group Switcher options
  const switcherGroups: VerificationGroupSwitcherItem[] = [];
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

  const queueItems: VerificationQueueItem[] = [];
  const nowMs = Date.now();

  if (programIds.length > 0) {
    const { data: rawTrx } = await supabase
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
        id_verifikator_1,
        id_verifikator_2,
        keterangan,
        catatan_penolakan,
        url_bukti_bayar,
        tanggal_transaksi,
        created_at,
        pengguna!transaksi_id_pengguna_fkey ( nama_lengkap, nim ),
        tagihan ( periode )
      `
      )
      .in("id_program", programIds)
      .order("created_at", { ascending: false });

    for (const trx of rawTrx || []) {
      const pObj = Array.isArray(trx.pengguna)
        ? trx.pengguna[0]
        : trx.pengguna;
      const tObj = Array.isArray(trx.tagihan) ? trx.tagihan[0] : trx.tagihan;
      const prog = programMap.get(trx.id_program);

      const namaPengirim = pObj?.nama_lengkap || "Anggota";
      const nimPengirim = pObj?.nim || null;
      const namaTagihan = `${prog?.nama_program || "Program Kas"}${
        tObj?.periode ? ` ${tObj.periode}` : ""
      }`;

      // Resolusi Signed URL foto bukti dari bucket `bukti-bayar`
      let buktiUrl: string | null = null;
      if (trx.url_bukti_bayar) {
        if (trx.url_bukti_bayar.startsWith("http")) {
          buktiUrl = trx.url_bukti_bayar;
        } else {
          const { data: signed } = await supabase.storage
            .from("bukti-bayar")
            .createSignedUrl(trx.url_bukti_bayar, 3600);
          buktiUrl = signed?.signedUrl || null;
        }
      }

      const createdDate = new Date(trx.created_at);
      const tanggalFormatted = createdDate.toLocaleString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });

      queueItems.push({
        id_transaksi: trx.id_transaksi,
        nama_pengirim: namaPengirim,
        inisial_pengirim: getInitials(namaPengirim),
        nim_pengirim: nimPengirim,
        nama_tagihan: namaTagihan,
        jenis_program: prog?.jenis_program || "Kas Rutin",
        nominal: Number(trx.nominal) || 0,
        mode_pembayaran: trx.mode_pembayaran,
        status_verifikasi: trx.status_verifikasi,
        waktu_relatif: getRelativeTimeId(trx.created_at, nowMs),
        tanggal_formatted: tanggalFormatted,
        bukti_url: buktiUrl,
        id_verifikator_1: trx.id_verifikator_1,
        nama_verifikator_1: trx.id_verifikator_1
          ? adminNameById.get(trx.id_verifikator_1) || "Admin 1"
          : null,
        keterangan: trx.keterangan,
        catatan_penolakan: trx.catatan_penolakan,
      });
    }
  }

  return (
    <GroupVerificationView
      group={{
        id_kelompok: groupData.id_kelompok,
        nama_kelompok: groupData.nama_kelompok,
        jenis_kelompok: groupData.jenis_kelompok,
        inisial: getInitials(groupData.nama_kelompok),
      }}
      currentAdminId={user.id}
      adminNames={adminNames}
      switcherGroups={switcherGroups}
      items={queueItems}
      unreadNotifCount={(notifRes.data || []).length}
      totalActiveMembers={membersCountRes.count || 0}
    />
  );
}
