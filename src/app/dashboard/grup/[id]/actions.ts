"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

type JenisProgram = Database["public"]["Enums"]["jenis_program_enum"];
type ModePembayaran = Database["public"]["Enums"]["mode_pembayaran_enum"];

export interface GroupActionResult {
  success: boolean;
  message: string;
  csvContent?: string;
  fileName?: string;
}

/**
 * Helper: cek user login & keanggotaan aktif pada grup
 */
async function getActiveMembership(idKelompok: number) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { supabase, user: null, membership: null };
  }

  const { data: membership } = await supabase
    .from("keanggotaan")
    .select("id_keanggotaan, jabatan, status_persetujuan")
    .eq("id_kelompok", idKelompok)
    .eq("id_pengguna", user.id)
    .eq("status_persetujuan", "Aktif")
    .maybeSingle();

  return { supabase, user, membership };
}

/**
 * Helper: ambil atau buat kategori "Masuk" default untuk transaksi setoran
 */
async function getOrCreateMasukCategoryId(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<number | null> {
  const { data: existing } = await supabase
    .from("kategori")
    .select("id_kategori")
    .eq("jenis_kategori", "Masuk")
    .limit(1)
    .maybeSingle();

  if (existing) return existing.id_kategori;

  const { data: created } = await supabase
    .from("kategori")
    .insert({
      nama_kategori: "Setoran Kas & Cicilan",
      jenis_kategori: "Masuk",
    })
    .select("id_kategori")
    .single();

  return created?.id_kategori ?? null;
}

/**
 * 1. Server Action: Buat Program Kas / Cicilan Baru (+ Program Kas)
 */
export async function createProgramKas(
  idKelompok: number,
  formData: FormData
): Promise<GroupActionResult> {
  const { supabase, user, membership } = await getActiveMembership(idKelompok);
  if (!user || !membership) {
    return { success: false, message: "Akses ditolak. Silakan masuk kembali." };
  }

  if (
    membership.jabatan !== "Admin Utama" &&
    membership.jabatan !== "Co-Admin"
  ) {
    return {
      success: false,
      message: "Hanya Admin Utama atau Co-Admin yang dapat menambah program kas.",
    };
  }

  const namaProgram = String(formData.get("nama_program") || "").trim();
  const jenisProgramRaw = String(
    formData.get("jenis_program") || "Kas Rutin"
  ).trim();
  const targetDana = Number(formData.get("target_dana") || 0);
  const nominalTagihan = Number(formData.get("nominal_tagihan") || 0);
  const periodeAwal = String(formData.get("periode") || "").trim();
  const jatuhTempo = String(formData.get("tanggal_jatuh_tempo") || "").trim();

  if (namaProgram.length < 3) {
    return { success: false, message: "Nama program minimal 3 karakter." };
  }

  const validJenis: JenisProgram[] = ["Kas Rutin", "Barang Pribadi", "Kegiatan"];
  const jenisProgram: JenisProgram = validJenis.includes(
    jenisProgramRaw as JenisProgram
  )
    ? (jenisProgramRaw as JenisProgram)
    : "Kas Rutin";

  const { data: newProgram, error: progErr } = await supabase
    .from("program_kas")
    .insert({
      id_kelompok: idKelompok,
      nama_program: namaProgram,
      jenis_program: jenisProgram,
      target_dana: Number.isFinite(targetDana) && targetDana >= 0 ? targetDana : 0,
      status_program: "Berjalan",
    })
    .select("id_program")
    .single();

  if (progErr || !newProgram) {
    return {
      success: false,
      message: progErr?.message || "Gagal membuat program kas baru.",
    };
  }

  // Jika admin mengisi nominal tagihan & tanggal jatuh tempo, buat tagihan otomatis untuk semua anggota aktif
  if (nominalTagihan > 0 && jatuhTempo) {
    const { data: members } = await supabase
      .from("keanggotaan")
      .select("id_keanggotaan")
      .eq("id_kelompok", idKelompok)
      .eq("status_persetujuan", "Aktif");

    if (members && members.length > 0) {
      const periodeLabel = periodeAwal || "Periode 1";
      const tagihanRows = members.map((m) => ({
        id_keanggotaan: m.id_keanggotaan,
        id_program: newProgram.id_program,
        nominal: nominalTagihan,
        periode: periodeLabel,
        tanggal_jatuh_tempo: jatuhTempo,
        status_tagihan: "Belum" as const,
      }));

      await supabase.from("tagihan").insert(tagihanRows);
    }
  }

  revalidatePath(`/dashboard/grup/${idKelompok}`);
  return {
    success: true,
    message: `Program "${namaProgram}" berhasil ditambahkan.`,
  };
}

/**
 * 2. Server Action: Unggah Gambar QRIS Grup ke bucket `qris-grup`
 */
export async function uploadGroupQris(
  idKelompok: number,
  formData: FormData
): Promise<GroupActionResult> {
  const { supabase, user, membership } = await getActiveMembership(idKelompok);
  if (!user || !membership) {
    return { success: false, message: "Akses ditolak." };
  }

  if (
    membership.jabatan !== "Admin Utama" &&
    membership.jabatan !== "Co-Admin"
  ) {
    return {
      success: false,
      message: "Hanya Admin yang dapat mengubah QRIS grup.",
    };
  }

  const file = formData.get("qris_file");
  if (!(file instanceof File) || file.size === 0) {
    return { success: false, message: "Pilih file gambar QRIS terlebih dahulu." };
  }

  const ext = file.name.split(".").pop()?.toLowerCase() || "png";
  const filePath = `grup-${idKelompok}/qris-${Date.now()}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from("qris-grup")
    .upload(filePath, file, { upsert: true });

  if (uploadErr) {
    return {
      success: false,
      message: `Gagal mengunggah gambar QRIS: ${uploadErr.message}`,
    };
  }

  const { error: updateErr } = await supabase
    .from("kelompok_kas")
    .update({ url_qris_statis: filePath })
    .eq("id_kelompok", idKelompok);

  if (updateErr) {
    return {
      success: false,
      message: `Gagal menyimpan path QRIS: ${updateErr.message}`,
    };
  }

  revalidatePath(`/dashboard/grup/${idKelompok}`);
  return {
    success: true,
    message: "Gambar QRIS grup berhasil diperbarui.",
  };
}

/**
 * 3. Server Action: Unggah Bukti Pembayaran (Bayar / Unggah Bukti)
 */
export async function submitPaymentProof(
  idKelompok: number,
  formData: FormData
): Promise<GroupActionResult> {
  const { supabase, user, membership } = await getActiveMembership(idKelompok);
  if (!user || !membership) {
    return { success: false, message: "Akses ditolak. Silakan masuk kembali." };
  }

  const idProgram = Number(formData.get("id_program") || 0);
  const idTagihanRaw = Number(formData.get("id_tagihan") || 0);
  const idTagihan = idTagihanRaw > 0 ? idTagihanRaw : null;
  const nominal = Number(formData.get("nominal") || 0);
  const modeRaw = String(formData.get("mode_pembayaran") || "QRIS").trim();
  const keterangan = String(formData.get("keterangan") || "").trim();
  const file = formData.get("bukti_file");

  if (!idProgram || nominal <= 0) {
    return {
      success: false,
      message: "Pilih program kas dan masukkan nominal pembayaran yang valid.",
    };
  }

  const validModes: ModePembayaran[] = ["QRIS", "Transfer", "Tunai"];
  const modePembayaran: ModePembayaran = validModes.includes(
    modeRaw as ModePembayaran
  )
    ? (modeRaw as ModePembayaran)
    : "QRIS";

  let buktiPath: string | null = null;
  if (file instanceof File && file.size > 0) {
    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const filePath = `grup-${idKelompok}/${user.id}-${Date.now()}.${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from("bukti-bayar")
      .upload(filePath, file, { upsert: true });

    if (uploadErr) {
      return {
        success: false,
        message: `Gagal mengunggah bukti bayar: ${uploadErr.message}`,
      };
    }
    buktiPath = filePath;
  }

  const idKategori = await getOrCreateMasukCategoryId(supabase);
  if (!idKategori) {
    return {
      success: false,
      message: "Kategori transaksi belum tersedia di database.",
    };
  }

  const { error: trxErr } = await supabase.from("transaksi").insert({
    id_program: idProgram,
    id_pengguna: user.id,
    id_kategori: idKategori,
    id_tagihan: idTagihan,
    nominal,
    mode_pembayaran: modePembayaran,
    status_verifikasi: "Pending",
    keterangan: keterangan || `Setoran ${modePembayaran}`,
    url_bukti_bayar: buktiPath,
  });

  if (trxErr) {
    return {
      success: false,
      message: `Gagal mencatat setoran: ${trxErr.message}`,
    };
  }

  if (idTagihan) {
    await supabase
      .from("tagihan")
      .update({ status_tagihan: "Menunggu Verifikasi" })
      .eq("id_tagihan", idTagihan);
  }

  revalidatePath(`/dashboard/grup/${idKelompok}`);
  return {
    success: true,
    message: "Bukti setoran berhasil dikirim dan masuk ke antrean verifikasi admin.",
  };
}

/**
 * 4. Server Action: Catat Pembayaran Tunai oleh Admin (Skema Cek 2 Admin)
 */
export async function recordCashPayment(
  idKelompok: number,
  formData: FormData
): Promise<GroupActionResult> {
  const { supabase, user, membership } = await getActiveMembership(idKelompok);
  if (!user || !membership) {
    return { success: false, message: "Akses ditolak." };
  }

  if (
    membership.jabatan !== "Admin Utama" &&
    membership.jabatan !== "Co-Admin"
  ) {
    return {
      success: false,
      message: "Hanya Admin yang dapat mencatat pembayaran tunai.",
    };
  }

  const targetUserId = String(formData.get("id_pengguna") || "").trim();
  const idProgram = Number(formData.get("id_program") || 0);
  const idTagihanRaw = Number(formData.get("id_tagihan") || 0);
  const idTagihan = idTagihanRaw > 0 ? idTagihanRaw : null;
  const nominal = Number(formData.get("nominal") || 0);
  const keterangan = String(formData.get("keterangan") || "").trim();

  if (!targetUserId || !idProgram || nominal <= 0) {
    return {
      success: false,
      message: "Lengkapi anggota, program kas, dan nominal pembayaran tunai.",
    };
  }

  const idKategori = await getOrCreateMasukCategoryId(supabase);
  if (!idKategori) {
    return {
      success: false,
      message: "Kategori transaksi belum tersedia di database.",
    };
  }

  // Skema verifikasi 2 admin: admin pencatat menjadi verifikator 1, menunggu ACC Co-Admin / Admin lain
  const { error: trxErr } = await supabase.from("transaksi").insert({
    id_program: idProgram,
    id_pengguna: targetUserId,
    id_kategori: idKategori,
    id_tagihan: idTagihan,
    nominal,
    mode_pembayaran: "Tunai",
    status_verifikasi: "Menunggu Co-Admin",
    id_verifikator_1: user.id,
    keterangan: keterangan || "Pembayaran Tunai (Cek 2 Admin 1/2)",
  });

  if (trxErr) {
    return {
      success: false,
      message: `Gagal mencatat setoran tunai: ${trxErr.message}`,
    };
  }

  if (idTagihan) {
    await supabase
      .from("tagihan")
      .update({ status_tagihan: "Menunggu Verifikasi" })
      .eq("id_tagihan", idTagihan);
  }

  revalidatePath(`/dashboard/grup/${idKelompok}`);
  return {
    success: true,
    message:
      "Pembayaran tunai tercatat (Cek 2 Admin 1/2) dan menunggu konfirmasi admin kedua.",
  };
}

/**
 * 5. Server Action: ACC (Setujui) Pembayaran pada Panel Verifikasi
 */
export async function approvePayment(
  idKelompok: number,
  idTransaksi: number
): Promise<GroupActionResult> {
  const { supabase, user, membership } = await getActiveMembership(idKelompok);
  if (!user || !membership) {
    return { success: false, message: "Akses ditolak." };
  }

  if (
    membership.jabatan !== "Admin Utama" &&
    membership.jabatan !== "Co-Admin"
  ) {
    return {
      success: false,
      message: "Hanya Admin Utama atau Co-Admin yang dapat menyetujui setoran.",
    };
  }

  const { data: trx, error: fetchErr } = await supabase
    .from("transaksi")
    .select(
      "id_transaksi, mode_pembayaran, status_verifikasi, id_verifikator_1, id_tagihan"
    )
    .eq("id_transaksi", idTransaksi)
    .maybeSingle();

  if (fetchErr || !trx) {
    return { success: false, message: "Transaksi tidak ditemukan." };
  }

  let nextStatus: Database["public"]["Enums"]["status_verifikasi_enum"] =
    "Disetujui";
  const updatePayload: Database["public"]["Tables"]["transaksi"]["Update"] = {};

  if (trx.mode_pembayaran === "Tunai") {
    if (trx.status_verifikasi === "Pending") {
      // Tahap 1 dari 2 untuk Tunai
      nextStatus = "Menunggu Co-Admin";
      updatePayload.status_verifikasi = nextStatus;
      updatePayload.id_verifikator_1 = user.id;
    } else {
      // Tahap 2 dari 2 untuk Tunai -> Disetujui penuh
      nextStatus = "Disetujui";
      updatePayload.status_verifikasi = nextStatus;
      updatePayload.id_verifikator_2 = user.id;
    }
  } else {
    // QRIS / Transfer langsung disetujui penuh
    nextStatus = "Disetujui";
    updatePayload.status_verifikasi = nextStatus;
    updatePayload.id_verifikator_1 = trx.id_verifikator_1 || user.id;
  }

  const { error: updErr } = await supabase
    .from("transaksi")
    .update(updatePayload)
    .eq("id_transaksi", idTransaksi);

  if (updErr) {
    return {
      success: false,
      message: `Gagal menyetujui transaksi: ${updErr.message}`,
    };
  }

  if (nextStatus === "Disetujui" && trx.id_tagihan) {
    await supabase
      .from("tagihan")
      .update({ status_tagihan: "Lunas" })
      .eq("id_tagihan", trx.id_tagihan);
  }

  revalidatePath(`/dashboard/grup/${idKelompok}`);
  return {
    success: true,
    message:
      nextStatus === "Menunggu Co-Admin"
        ? "Verifikasi tahap 1/2 berhasil. Menunggu ACC admin kedua."
        : "Setoran berhasil disetujui (ACC) dan saldo kas diperbarui.",
  };
}

/**
 * 6. Server Action: Tolak Pembayaran pada Panel Verifikasi
 */
export async function rejectPayment(
  idKelompok: number,
  idTransaksi: number,
  catatan?: string
): Promise<GroupActionResult> {
  const { supabase, user, membership } = await getActiveMembership(idKelompok);
  if (!user || !membership) {
    return { success: false, message: "Akses ditolak." };
  }

  if (
    membership.jabatan !== "Admin Utama" &&
    membership.jabatan !== "Co-Admin"
  ) {
    return {
      success: false,
      message: "Hanya Admin Utama atau Co-Admin yang dapat menolak setoran.",
    };
  }

  const { data: trx } = await supabase
    .from("transaksi")
    .select("id_transaksi, id_tagihan")
    .eq("id_transaksi", idTransaksi)
    .maybeSingle();

  if (!trx) {
    return { success: false, message: "Transaksi tidak ditemukan." };
  }

  const { error: updErr } = await supabase
    .from("transaksi")
    .update({
      status_verifikasi: "Ditolak",
      catatan_penolakan: catatan?.trim() || "Bukti pembayaran tidak valid / ditolak admin.",
    })
    .eq("id_transaksi", idTransaksi);

  if (updErr) {
    return {
      success: false,
      message: `Gagal menolak transaksi: ${updErr.message}`,
    };
  }

  if (trx.id_tagihan) {
    await supabase
      .from("tagihan")
      .update({ status_tagihan: "Ditolak" })
      .eq("id_tagihan", trx.id_tagihan);
  }

  revalidatePath(`/dashboard/grup/${idKelompok}`);
  return {
    success: true,
    message: "Pengajuan setoran telah ditolak.",
  };
}

/**
 * 7. Server Action: Ekspor Laporan Kas Grup (.csv ramah Excel / .xlsx)
 */
export async function exportGroupReport(
  idKelompok: number
): Promise<GroupActionResult> {
  const { supabase, user, membership } = await getActiveMembership(idKelompok);
  if (!user || !membership) {
    return { success: false, message: "Akses ditolak." };
  }

  const { data: group } = await supabase
    .from("kelompok_kas")
    .select("nama_kelompok, kode_grup")
    .eq("id_kelompok", idKelompok)
    .maybeSingle();

  const { data: programs } = await supabase
    .from("program_kas")
    .select("id_program, nama_program, jenis_program")
    .eq("id_kelompok", idKelompok);

  const programIds = (programs || []).map((p) => p.id_program);
  const programMap = new Map(
    (programs || []).map((p) => [p.id_program, p])
  );

  let rows: string[][] = [
    [
      "Tanggal",
      "Program Kas",
      "Jenis Program",
      "Nama Anggota",
      "Kategori",
      "Metode",
      "Nominal (Rp)",
      "Status Verifikasi",
      "Keterangan",
    ],
  ];

  if (programIds.length > 0) {
    const { data: transactions } = await supabase
      .from("transaksi")
      .select(
        `
        tanggal_transaksi,
        id_program,
        nominal,
        mode_pembayaran,
        status_verifikasi,
        keterangan,
        pengguna!transaksi_id_pengguna_fkey ( nama_lengkap ),
        kategori ( nama_kategori, jenis_kategori )
      `
      )
      .in("id_program", programIds)
      .order("tanggal_transaksi", { ascending: false });

    for (const t of transactions || []) {
      const prog = programMap.get(t.id_program);
      const userObj = Array.isArray(t.pengguna) ? t.pengguna[0] : t.pengguna;
      const katObj = Array.isArray(t.kategori) ? t.kategori[0] : t.kategori;

      rows.push([
        t.tanggal_transaksi,
        prog?.nama_program || "-",
        prog?.jenis_program || "-",
        userObj?.nama_lengkap || "-",
        katObj ? `${katObj.nama_kategori} (${katObj.jenis_kategori})` : "Masuk",
        t.mode_pembayaran,
        String(t.nominal),
        t.status_verifikasi,
        (t.keterangan || "").replace(/[\r\n]+/g, " "),
      ]);
    }
  }

  const csvBody = rows
    .map((r) =>
      r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
    )
    .join("\r\n");

  // Tambahkan UTF-8 BOM agar Excel langsung membaca karakter & kolom dengan rapi
  const csvContent = "\uFEFF" + csvBody;
  const slug = (group?.nama_kelompok || `grup-${idKelompok}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
  const fileName = `laporan-kas-${slug}.csv`;

  return {
    success: true,
    message: "Laporan kas siap diunduh.",
    csvContent,
    fileName,
  };
}
