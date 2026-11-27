"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface PaymentActionResult {
  success: boolean;
  message: string;
}

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/jpg"];

async function getActiveUserMembership(idKelompok: number) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { supabase, user: null, membership: null };

  const { data: membership } = await supabase
    .from("keanggotaan")
    .select("id_keanggotaan, jabatan, status_persetujuan")
    .eq("id_kelompok", idKelompok)
    .eq("id_pengguna", user.id)
    .eq("status_persetujuan", "Aktif")
    .maybeSingle();

  return { supabase, user, membership };
}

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
 * Server Action 1: Kirim Bukti Pembayaran QRIS Statis Grup
 */
export async function submitQrisPayment(
  idKelompok: number,
  formData: FormData
): Promise<PaymentActionResult> {
  const { supabase, user, membership } = await getActiveUserMembership(idKelompok);
  if (!user || !membership) {
    return {
      success: false,
      message: "Sesi berakhir atau Anda bukan anggota aktif grup ini.",
    };
  }

  const idProgram = Number(formData.get("id_program") || 0);
  const idTagihanRaw = Number(formData.get("id_tagihan") || 0);
  const idTagihan = idTagihanRaw > 0 ? idTagihanRaw : null;
  const nominal = Number(formData.get("nominal") || 0);
  const catatan = String(formData.get("catatan") || "").trim();
  const file = formData.get("bukti_file");

  if (!idProgram || nominal <= 0) {
    return {
      success: false,
      message: "Pilih program dan periode tagihan dengan nominal yang valid.",
    };
  }

  if (!(file instanceof File) || file.size === 0) {
    return {
      success: false,
      message: "Harap unggah screenshot bukti bayar QRIS (JPG/PNG, maks. 2 MB).",
    };
  }

  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    return {
      success: false,
      message: "Format file tidak didukung. Gunakan gambar JPG atau PNG.",
    };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      success: false,
      message: "Ukuran file terlalu besar. Maksimal 2 MB.",
    };
  }

  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const safeFilePath = `grup-${idKelompok}/${user.id}-${Date.now()}.${ext}`;

  // 1. Unggah bukti bayar ke bucket Supabase Storage `bukti-bayar`
  const { error: uploadErr } = await supabase.storage
    .from("bukti-bayar")
    .upload(safeFilePath, file, { upsert: true });

  if (uploadErr) {
    return {
      success: false,
      message: `Gagal mengunggah bukti bayar: ${uploadErr.message}`,
    };
  }

  // 2. Pastikan kategori transaksi "Masuk" tersedia
  const idKategori = await getOrCreateMasukCategoryId(supabase);
  if (!idKategori) {
    return {
      success: false,
      message: "Kategori transaksi belum tersedia di database.",
    };
  }

  // 3. Simpan transaksi berstatus menunggu verifikasi admin (`Pending`)
  const { error: trxErr } = await supabase.from("transaksi").insert({
    id_program: idProgram,
    id_pengguna: user.id,
    id_kategori: idKategori,
    id_tagihan: idTagihan,
    nominal,
    mode_pembayaran: "QRIS",
    status_verifikasi: "Pending",
    keterangan: catatan || "Pembayaran QRIS Statis Grup",
    url_bukti_bayar: safeFilePath,
  });

  if (trxErr) {
    return {
      success: false,
      message: `Gagal menyimpan setoran QRIS: ${trxErr.message}`,
    };
  }

  // 4. Perbarui status tagihan terkait jika ada
  if (idTagihan) {
    await supabase
      .from("tagihan")
      .update({ status_tagihan: "Menunggu Verifikasi" })
      .eq("id_tagihan", idTagihan)
      .eq("id_keanggotaan", membership.id_keanggotaan);
  }

  revalidatePath(`/dashboard/grup/${idKelompok}/bayar`);
  revalidatePath(`/dashboard/grup/${idKelompok}`);
  return {
    success: true,
    message:
      "Bukti pembayaran QRIS berhasil dikirim! Menunggu verifikasi Admin.",
  };
}

/**
 * Server Action 2: Ajukan Konfirmasi Setoran Tunai (Maker-Checker 2 Admin)
 */
export async function submitCashPayment(
  idKelompok: number,
  formData: FormData
): Promise<PaymentActionResult> {
  const { supabase, user, membership } = await getActiveUserMembership(idKelompok);
  if (!user || !membership) {
    return {
      success: false,
      message: "Sesi berakhir atau Anda bukan anggota aktif grup ini.",
    };
  }

  const idProgram = Number(formData.get("id_program") || 0);
  const idTagihanRaw = Number(formData.get("id_tagihan") || 0);
  const idTagihan = idTagihanRaw > 0 ? idTagihanRaw : null;
  const nominal = Number(formData.get("nominal") || 0);
  const catatan = String(formData.get("catatan") || "").trim();

  if (!idProgram || nominal <= 0) {
    return {
      success: false,
      message: "Pilih program dan periode tagihan dengan nominal yang valid.",
    };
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
    mode_pembayaran: "Tunai",
    status_verifikasi: "Pending",
    keterangan: catatan || "Pengajuan Setoran Tunai (Cek 2 Admin)",
  });

  if (trxErr) {
    return {
      success: false,
      message: `Gagal mengajukan setoran tunai: ${trxErr.message}`,
    };
  }

  if (idTagihan) {
    await supabase
      .from("tagihan")
      .update({ status_tagihan: "Menunggu Verifikasi" })
      .eq("id_tagihan", idTagihan)
      .eq("id_keanggotaan", membership.id_keanggotaan);
  }

  revalidatePath(`/dashboard/grup/${idKelompok}/bayar`);
  revalidatePath(`/dashboard/grup/${idKelompok}`);
  return {
    success: true,
    message:
      "Pengajuan setoran tunai berhasil dikirim! Akan dicek oleh 2 Admin (Maker-Checker).",
  };
}
