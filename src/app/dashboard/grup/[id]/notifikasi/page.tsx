import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import GroupNotificationsView, {
  type InAppNotificationItem,
  type NotifGroupSwitcherItem,
  type WaReminderItem,
} from "@/components/GroupNotificationsView";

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
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Kemarin";
  return `${diffDays} hari lalu`;
}

function NotificationsSkeleton() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] p-gutter-sm sm:p-gutter-lg">
      <div className="max-w-[1280px] mx-auto bg-surface rounded-xl border border-outline/80 p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-lg animate-pulse">
        <div className="h-14 border-b border-outline/80" />
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,52%)_minmax(0,1fr)] gap-gutter-lg">
          <div className="h-[460px] rounded-lg bg-surface-tint" />
          <div className="h-[460px] rounded-lg bg-surface-tint" />
        </div>
      </div>
    </div>
  );
}

export default function GroupNotificationsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<NotificationsSkeleton />}>
      <GroupNotificationsContent params={params} />
    </Suspense>
  );
}

async function GroupNotificationsContent({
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

  const isAdmin =
    currentMembership.jabatan === "Admin Utama" ||
    currentMembership.jabatan === "Co-Admin";

  // 3. Query paralel: detail grup, switcher grup, program_kas, notifikasi user, jumlah anggota aktif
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
        .eq("id_kelompok", groupId),
      supabase
        .from("notifikasi")
        .select("id_notifikasi, isi_pesan, status_baca, tanggal_kirim")
        .eq("id_pengguna", user.id)
        .order("tanggal_kirim", { ascending: false })
        .limit(30),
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
  const switcherGroups: NotifGroupSwitcherItem[] = [];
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

  let pendingVerificationCount = 0;
  const waReminders: WaReminderItem[] = [];

  const now = new Date();
  const nowMs = now.getTime();
  const todayMidnight = new Date(now);
  todayMidnight.setHours(0, 0, 0, 0);

  if (programIds.length > 0) {
    const { count } = await supabase
      .from("transaksi")
      .select("id_transaksi", { count: "exact", head: true })
      .in("id_program", programIds)
      .in("status_verifikasi", ["Pending", "Menunggu Co-Admin"]);
    pendingVerificationCount = count || 0;

    // Khusus Admin Utama & Co-Admin: ambil tagihan belum lunas yang H-1 atau lewat jatuh tempo / masa tenggang
    if (isAdmin) {
      const { data: unpaidTagihan } = await supabase
        .from("tagihan")
        .select(
          `
          id_tagihan,
          id_program,
          nominal,
          periode,
          status_tagihan,
          tanggal_jatuh_tempo,
          keanggotaan (
            pengguna ( nama_lengkap, no_hp )
          )
        `
        )
        .in("id_program", programIds)
        .in("status_tagihan", ["Belum", "Masa Tenggang", "Ditolak"])
        .order("tanggal_jatuh_tempo", { ascending: true });

      for (const t of unpaidTagihan || []) {
        const due = new Date(t.tanggal_jatuh_tempo);
        due.setHours(0, 0, 0, 0);
        const diffDays = Math.round(
          (due.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
        );

        // Hanya tampilkan H-1 (besok jatuh tempo), hari ini, atau lewat jatuh tempo / masa tenggang
        if (diffDays > 1 && t.status_tagihan !== "Masa Tenggang") {
          continue;
        }

        const kObj = Array.isArray(t.keanggotaan)
          ? t.keanggotaan[0]
          : t.keanggotaan;
        const pObj = kObj?.pengguna
          ? Array.isArray(kObj.pengguna)
            ? kObj.pengguna[0]
            : kObj.pengguna
          : null;
        const prog = programMap.get(t.id_program);
        const nama = pObj?.nama_lengkap || "Anggota";

        let statusLabel = "Besok H-1";
        let isOverdue = false;
        if (diffDays === 0) {
          statusLabel = "Jatuh Tempo Hari Ini";
        } else if (diffDays < 0) {
          statusLabel = `Masa Tenggang +${Math.abs(diffDays)} Hari`;
          isOverdue = true;
        } else if (t.status_tagihan === "Masa Tenggang") {
          statusLabel = "Masa Tenggang";
          isOverdue = true;
        }

        waReminders.push({
          id_tagihan: t.id_tagihan,
          nama_anggota: nama,
          inisial: getInitials(nama),
          no_hp: pObj?.no_hp || null,
          nama_tagihan: `${prog?.nama_program || "Program Kas"} ${t.periode}`,
          nominal: Number(t.nominal) || 0,
          status_label: statusLabel,
          is_overdue: isOverdue,
        });
      }
    }
  }

  // Susun daftar notifikasi in-app
  const notifications: InAppNotificationItem[] = (notifRes.data || []).map(
    (n) => {
      // Pisahkan judul & isi jika pesan mengandung pemisah " — " atau "\n"
      const parts = n.isi_pesan.split(/\s—\s|\n/);
      const judul =
        parts.length > 1 ? parts[0].trim() : "Pemberitahuan Sistem DGrup";
      const isi =
        parts.length > 1 ? parts.slice(1).join(" ").trim() : n.isi_pesan;

      return {
        id_notifikasi: n.id_notifikasi,
        judul,
        isi_pesan: isi,
        is_unread: n.status_baca === "Belum",
        waktu_relatif: getRelativeTimeId(n.tanggal_kirim, nowMs),
      };
    }
  );

  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://d-grup.vercel.app"
  ).replace(/\/+$/, "");
  const paymentLink = `${siteUrl}/dashboard/grup/${groupId}/bayar`;

  return (
    <GroupNotificationsView
      group={{
        id_kelompok: groupData.id_kelompok,
        nama_kelompok: groupData.nama_kelompok,
        jenis_kelompok: groupData.jenis_kelompok,
        inisial: getInitials(groupData.nama_kelompok),
      }}
      currentUserRole={currentMembership.jabatan}
      switcherGroups={switcherGroups}
      waReminders={waReminders}
      notifications={notifications}
      paymentLink={paymentLink}
      pendingVerificationCount={pendingVerificationCount}
      totalActiveMembers={membersCountRes.count || 0}
    />
  );
}
