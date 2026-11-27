import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import GroupPaymentView, {
  type PaymentGroupSwitcherItem,
  type PaymentHistoryItem,
  type PaymentProgramItem,
  type PaymentTagihanOption,
} from "@/components/GroupPaymentView";

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "DG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function PaymentPageSkeleton() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] p-gutter-sm sm:p-gutter-lg">
      <div className="max-w-[1280px] mx-auto bg-surface rounded-xl border border-outline/80 p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-lg animate-pulse">
        <div className="h-14 border-b border-outline/80" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
          <div className="lg:col-span-7 h-[560px] rounded-lg bg-surface-tint" />
          <div className="lg:col-span-5 h-[420px] rounded-lg bg-surface-tint" />
        </div>
      </div>
    </div>
  );
}

export default function GroupPaymentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PaymentPageSkeleton />}>
      <GroupPaymentContent params={params} />
    </Suspense>
  );
}

async function GroupPaymentContent({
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

  // 3. Query paralel: detail grup, admin utama (bendahara), grup lain (switcher), program_kas, notifikasi
  const [groupRes, adminRes, userGroupsRes, programsRes, notifRes] =
    await Promise.all([
      supabase
        .from("kelompok_kas")
        .select(
          "id_kelompok, nama_kelompok, jenis_kelompok, kode_grup, url_qris_statis"
        )
        .eq("id_kelompok", groupId)
        .single(),
      supabase
        .from("keanggotaan")
        .select("pengguna ( nama_lengkap )")
        .eq("id_kelompok", groupId)
        .eq("jabatan", "Admin Utama")
        .eq("status_persetujuan", "Aktif")
        .limit(1)
        .maybeSingle(),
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
        .select("id_program, nama_program, jenis_program, status_program")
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

  // Nama Bendahara / Admin Utama
  const adminPengguna = adminRes.data?.pengguna
    ? Array.isArray(adminRes.data.pengguna)
      ? adminRes.data.pengguna[0]
      : adminRes.data.pengguna
    : null;
  const namaBendahara = adminPengguna?.nama_lengkap || "Admin Utama";

  // Resolusi URL gambar QRIS dari bucket `qris-grup`
  let qrisUrl: string | null = null;
  if (groupData.url_qris_statis) {
    if (groupData.url_qris_statis.startsWith("http")) {
      qrisUrl = groupData.url_qris_statis;
    } else {
      const { data: signedQris } = await supabase.storage
        .from("qris-grup")
        .createSignedUrl(groupData.url_qris_statis, 3600);
      if (signedQris?.signedUrl) {
        qrisUrl = signedQris.signedUrl;
      } else {
        const { data: pubQris } = supabase.storage
          .from("qris-grup")
          .getPublicUrl(groupData.url_qris_statis);
        qrisUrl = pubQris.publicUrl;
      }
    }
  }

  // Group Switcher options
  const switcherGroups: PaymentGroupSwitcherItem[] = [];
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

  const tagihanOptions: PaymentTagihanOption[] = [];
  const historyItems: PaymentHistoryItem[] = [];
  let totalLunas = 0;
  let totalBelumBayar = 0;
  let pendingVerificationCount = 0;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (programIds.length > 0) {
    const [userTagihanRes, userTrxRes, groupPendingRes] = await Promise.all([
      supabase
        .from("tagihan")
        .select(
          "id_tagihan, id_program, nominal, periode, status_tagihan, tanggal_jatuh_tempo"
        )
        .eq("id_keanggotaan", currentMembership.id_keanggotaan)
        .in("id_program", programIds)
        .order("tanggal_jatuh_tempo", { ascending: true }),
      supabase
        .from("transaksi")
        .select(
          "id_transaksi, id_program, id_tagihan, nominal, mode_pembayaran, status_verifikasi, keterangan, catatan_penolakan, url_bukti_bayar, tanggal_transaksi, created_at"
        )
        .eq("id_pengguna", user.id)
        .in("id_program", programIds)
        .order("created_at", { ascending: false }),
      supabase
        .from("transaksi")
        .select("id_transaksi")
        .in("id_program", programIds)
        .in("status_verifikasi", ["Pending", "Menunggu Co-Admin"]),
    ]);

    pendingVerificationCount = (groupPendingRes.data || []).length;

    const tagihanMap = new Map<number, { periode: string }>();

    for (const t of userTagihanRes.data || []) {
      tagihanMap.set(t.id_tagihan, { periode: t.periode });

      const due = new Date(t.tanggal_jatuh_tempo);
      due.setHours(0, 0, 0, 0);
      const diffDays = Math.round(
        (due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      );

      let dueLabel = t.tanggal_jatuh_tempo;
      if (t.status_tagihan === "Ditolak") {
        dueLabel = "Perlu Unggah Ulang";
      } else if (diffDays === 1) {
        dueLabel = "Besok Jatuh Tempo H-1";
      } else if (diffDays === 0) {
        dueLabel = "Jatuh Tempo Hari Ini";
      } else if (diffDays < 0) {
        dueLabel = `Lewat ${Math.abs(diffDays)} Hari`;
      }

      if (t.status_tagihan === "Lunas") {
        totalLunas += Number(t.nominal) || 0;
      } else if (
        t.status_tagihan === "Belum" ||
        t.status_tagihan === "Masa Tenggang" ||
        t.status_tagihan === "Ditolak"
      ) {
        totalBelumBayar += Number(t.nominal) || 0;
        tagihanOptions.push({
          id_tagihan: t.id_tagihan,
          id_program: t.id_program,
          periode: t.periode,
          nominal: Number(t.nominal) || 0,
          status_tagihan: t.status_tagihan,
          due_label: dueLabel,
        });
      }
    }

    for (const trx of userTrxRes.data || []) {
      const prog = programMap.get(trx.id_program);
      const tag = trx.id_tagihan ? tagihanMap.get(trx.id_tagihan) : null;
      const fileName = trx.url_bukti_bayar
        ? trx.url_bukti_bayar.split("/").pop() || "bukti-bayar.jpg"
        : null;

      // Jika transaksi sudah disetujui tetapi tidak terhubung ke tagihan, tetap tambahkan ke totalLunas
      if (trx.status_verifikasi === "Disetujui" && !trx.id_tagihan) {
        totalLunas += Number(trx.nominal) || 0;
      }

      historyItems.push({
        id_transaksi: trx.id_transaksi,
        id_program: trx.id_program,
        id_tagihan: trx.id_tagihan,
        jenis_program: prog?.jenis_program || "Kas Rutin",
        judul: `${prog?.nama_program || "Program Kas"}${
          tag ? ` ${tag.periode}` : ""
        }`,
        nominal: Number(trx.nominal) || 0,
        tanggal_label: new Date(trx.tanggal_transaksi).toLocaleDateString(
          "id-ID",
          {
            day: "numeric",
            month: "short",
            year: "numeric",
          }
        ),
        mode_pembayaran: trx.mode_pembayaran,
        file_name: fileName,
        status_verifikasi: trx.status_verifikasi,
        catatan_penolakan: trx.catatan_penolakan,
      });
    }
  }

  const programs: PaymentProgramItem[] = rawPrograms.map((p) => ({
    id_program: p.id_program,
    nama_program: p.nama_program,
    jenis_program: p.jenis_program,
  }));

  return (
    <GroupPaymentView
      group={{
        id_kelompok: groupData.id_kelompok,
        nama_kelompok: groupData.nama_kelompok,
        jenis_kelompok: groupData.jenis_kelompok,
        kode_grup: groupData.kode_grup,
        inisial: getInitials(groupData.nama_kelompok),
        nama_bendahara: namaBendahara,
        qris_url: qrisUrl,
      }}
      currentUserRole={currentMembership.jabatan}
      switcherGroups={switcherGroups}
      programs={programs}
      tagihanOptions={tagihanOptions}
      historyItems={historyItems}
      summary={{
        total_lunas: totalLunas,
        total_belum_bayar: totalBelumBayar,
      }}
      pendingVerificationCount={pendingVerificationCount}
      unreadNotifCount={(notifRes.data || []).length}
    />
  );
}
