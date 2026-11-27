"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

type ModePembayaran = Database["public"]["Enums"]["mode_pembayaran_enum"];

export interface TransactionActionResult {
  success: boolean;
  message: string;
}

async function getAdminContext(idKelompok: number) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { supabase, user: null, isAdmin: false };

  const { data: membership } = await supabase
    .from("keanggotaan")
    .select("jabatan, status_persetujuan")
    .eq("id_kelompok", idKelompok)
    .eq("id_pengguna", user.id)
    .eq("status_persetujuan", "Aktif")
    .maybeSingle();

  const isAdmin =
    membership?.jabatan === "Admin Utama" ||
    membership?.jabatan === "Co-Admin";

  return { supabase, user, isAdmin };
}

async function getOrCreateKeluarCategoryId(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<number | null> {
  const { data: existing } = await supabase
    .from("kategori")
    .select("id_kategori")
    .eq("jenis_kategori", "Keluar")
    .limit(1)
    .maybeSingle();

  if (existing) return existing.id_kategori;

  const { data: created } = await supabase
    .from("kategori")
    .insert({
      nama_kategori: "Pengeluaran & DP Vendor",
      jenis_kategori: "Keluar",
    })
    .select("id_kategori")
    .single();

  return created?.id_kategori ?? null;
}

/**
 * Server Action: Catat Pengeluaran (DP Vendor / Operasional) — Khusus Admin & Co-Admin
 */
export async function recordExpense(
  idKelompok: number,
  formData: FormData
): Promise<TransactionActionResult> {
  const { supabase, user, isAdmin } = await getAdminContext(idKelompok);
  if (!user || !isAdmin) {
    return {
      success: false,
      message: "Hanya Admin Utama atau Co-Admin yang dapat mencatat pengeluaran.",
    };
  }

  const judul = String(formData.get("judul") || "").trim();
  const idProgram = Number(formData.get("id_program") || 0);
  const nominal = Number(formData.get("nominal") || 0);
  const modeRaw = String(formData.get("mode_pembayaran") || "Transfer").trim();
  const tanggal =
    String(formData.get("tanggal_transaksi") || "").trim() ||
    new Date().toISOString().slice(0, 10);
  const vendor = String(formData.get("vendor") || "").trim();
  const notaFile = formData.get("nota_file");

  if (!judul || !idProgram || nominal <= 0) {
    return {
      success: false,
      message: "Lengkapi judul pengeluaran, program kas, dan nominal yang valid.",
    };
  }

  const validModes: ModePembayaran[] = ["Transfer", "Tunai", "QRIS"];
  const modePembayaran: ModePembayaran = validModes.includes(
    modeRaw as ModePembayaran
  )
    ? (modeRaw as ModePembayaran)
    : "Transfer";

  let notaPath: string | null = null;
  if (notaFile instanceof File && notaFile.size > 0) {
    const ext = notaFile.name.split(".").pop()?.toLowerCase() || "jpg";
    const filePath = `grup-${idKelompok}/nota-${Date.now()}.${ext}`;
    const { error: uploadErr } = await supabase.storage
      .from("bukti-bayar")
      .upload(filePath, notaFile, { upsert: true });

    if (uploadErr) {
      return {
        success: false,
        message: `Gagal mengunggah foto nota: ${uploadErr.message}`,
      };
    }
    notaPath = filePath;
  }

  const idKategori = await getOrCreateKeluarCategoryId(supabase);
  if (!idKategori) {
    return {
      success: false,
      message: "Kategori pengeluaran belum tersedia di database.",
    };
  }

  const keteranganFinal = vendor ? `${judul} | ${vendor}` : judul;

  const { error: insertErr } = await supabase.from("transaksi").insert({
    id_program: idProgram,
    id_pengguna: user.id,
    id_kategori: idKategori,
    nominal,
    mode_pembayaran: modePembayaran,
    status_verifikasi: "Disetujui",
    id_verifikator_1: user.id,
    tanggal_transaksi: tanggal,
    keterangan: keteranganFinal,
    url_bukti_bayar: notaPath,
  });

  if (insertErr) {
    return {
      success: false,
      message: `Gagal mencatat pengeluaran: ${insertErr.message}`,
    };
  }

  revalidatePath(`/dashboard/grup/${idKelompok}/transaksi`);
  revalidatePath(`/dashboard/grup/${idKelompok}`);
  revalidatePath(`/dashboard/grup/${idKelompok}/program`);
  return {
    success: true,
    message: `Pengeluaran "${judul}" sebesar Rp ${nominal.toLocaleString("id-ID")} berhasil dicatat.`,
  };
}
