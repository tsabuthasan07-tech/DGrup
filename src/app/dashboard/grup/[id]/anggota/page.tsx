import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import GroupMembersSettingsView, {
  type ActiveMemberRow,
  type MembersGroupSwitcherItem,
  type PendingJoinRequestRow,
} from "@/components/GroupMembersSettingsView";

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "DG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function MembersSettingsSkeleton() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] p-gutter-sm sm:p-gutter-lg">
      <div className="max-w-[1280px] mx-auto bg-surface rounded-xl border border-outline/80 p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-lg animate-pulse">
        <div className="h-14 border-b border-outline/80" />
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,62%)_minmax(0,1fr)] gap-gutter-lg">
          <div className="flex flex-col gap-gutter-lg">
            <div className="h-44 rounded-lg bg-surface-tint" />
            <div className="h-80 rounded-lg bg-surface-tint" />
          </div>
          <div className="flex flex-col gap-gutter-lg">
            <div className="h-52 rounded-lg bg-surface-tint" />
            <div className="h-72 rounded-lg bg-surface-tint" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function GroupMembersPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<MembersSettingsSkeleton />}>
      <GroupMembersContent params={params} />
    </Suspense>
  );
}

async function GroupMembersContent({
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

  // 3. Query paralel: detail grup, switcher grup aktif, seluruh keanggotaan grup, program_kas (untuk hitung antrean verifikasi), notifikasi
  const [groupRes, userGroupsRes, allMembersRes, programsRes, notifRes] =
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
        .select(
          `
          id_kelompok,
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
          status_persetujuan,
          tanggal_gabung,
          pengguna ( nama_lengkap, nim, no_hp, email )
        `
        )
        .eq("id_kelompok", groupId)
        .in("status_persetujuan", ["Aktif", "Menunggu"])
        .order("id_keanggotaan", { ascending: true }),
      supabase
        .from("program_kas")
        .select("id_program")
        .eq("id_kelompok", groupId),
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

  // Resolusi URL QRIS statis dari bucket `qris-grup`
  let qrisUrl: string | null = null;
  if (groupData.url_qris_statis) {
    if (groupData.url_qris_statis.startsWith("http")) {
      qrisUrl = groupData.url_qris_statis;
    } else {
      const { data: signed } = await supabase.storage
        .from("qris-grup")
        .createSignedUrl(groupData.url_qris_statis, 3600);
      if (signed?.signedUrl) {
        qrisUrl = signed.signedUrl;
      } else {
        const { data: pub } = supabase.storage
          .from("qris-grup")
          .getPublicUrl(groupData.url_qris_statis);
        qrisUrl = pub.publicUrl;
      }
    }
  }

  // Group Switcher options
  const switcherGroups: MembersGroupSwitcherItem[] = [];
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

  // Hitung jumlah antrean verifikasi untuk badge menu Verifikasi
  let pendingVerificationCount = 0;
  const programIds = (programsRes.data || []).map((p) => p.id_program);
  if (programIds.length > 0) {
    const { count } = await supabase
      .from("transaksi")
      .select("id_transaksi", { count: "exact", head: true })
      .in("id_program", programIds)
      .in("status_verifikasi", ["Pending", "Menunggu Co-Admin"]);
    pendingVerificationCount = count || 0;
  }

  // Pisahkan Permintaan Gabung (`Menunggu`) dan Anggota Aktif (`Aktif`)
  const pendingRequests: PendingJoinRequestRow[] = [];
  const activeMembers: ActiveMemberRow[] = [];

  for (const row of allMembersRes.data || []) {
    const pObj = Array.isArray(row.pengguna) ? row.pengguna[0] : row.pengguna;
    const nama = pObj?.nama_lengkap || "Mahasiswa";

    if (row.status_persetujuan === "Menunggu") {
      pendingRequests.push({
        id_keanggotaan: row.id_keanggotaan,
        nama_lengkap: nama,
        inisial: getInitials(nama),
        nim: pObj?.nim || null,
        no_hp: pObj?.no_hp || null,
      });
    } else if (row.status_persetujuan === "Aktif") {
      activeMembers.push({
        id_keanggotaan: row.id_keanggotaan,
        id_pengguna: row.id_pengguna,
        nama_lengkap: nama,
        nim: pObj?.nim || null,
        no_hp: pObj?.no_hp || null,
        email: pObj?.email || "-",
        tanggal_gabung_label: new Date(row.tanggal_gabung).toLocaleDateString(
          "id-ID",
          {
            day: "numeric",
            month: "short",
            year: "numeric",
          }
        ),
        jabatan: row.jabatan,
      });
    }
  }

  // Urutkan anggota aktif: Admin Utama -> Co-Admin -> Anggota
  const roleOrder = { "Admin Utama": 0, "Co-Admin": 1, Anggota: 2 };
  activeMembers.sort((a, b) => roleOrder[a.jabatan] - roleOrder[b.jabatan]);

  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://d-grup.vercel.app"
  ).replace(/\/+$/, "");

  return (
    <GroupMembersSettingsView
      group={{
        id_kelompok: groupData.id_kelompok,
        nama_kelompok: groupData.nama_kelompok,
        jenis_kelompok: groupData.jenis_kelompok,
        kode_grup: groupData.kode_grup,
        qris_url: qrisUrl,
        inisial: getInitials(groupData.nama_kelompok),
      }}
      inviteBaseUrl={siteUrl}
      currentUserRole={currentMembership.jabatan}
      switcherGroups={switcherGroups}
      pendingRequests={pendingRequests}
      activeMembers={activeMembers}
      pendingVerificationCount={pendingVerificationCount}
      unreadNotifCount={(notifRes.data || []).length}
    />
  );
}
