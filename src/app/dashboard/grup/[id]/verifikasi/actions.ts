"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface VerificationActionResult {
  success: boolean;
  message: string;
}

async function getAdminContext(idKelompok: number) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { supabase, user: null, isAdmin: false };
  }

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

/**
 * Server Action 1: ACC (Setujui) Pembayaran dengan Maker-Checker 2 Admin untuk Tunai
 */
export async function approvePayment(
  idKelompok: number,
  paymentId: number
): Promise<VerificationActionResult> {
  const { supabase, user, isAdmin } = await getAdminContext(idKelompok);
  if (!user || !isAdmin) {
    return {
      success: false,
      message: "Hanya Admin Utama atau Co-Admin yang dapat memverifikasi pembayaran.",
    };
  }

  const { data: trx, error: fetchErr } = await supabase
    .from("transaksi")
    .select(
      "id_transaksi, mode_pembayaran, status_verifikasi, id_verifikator_1, id_tagihan"
    )
    .eq("id_transaksi", paymentId)
    .maybeSingle();

  if (fetchErr || !trx) {
    return { success: false, message: "Data pembayaran tidak ditemukan." };
  }

  if (trx.status_verifikasi === "Disetujui") {
    return { success: false, message: "Pembayaran ini sudah disetujui sebelumnya." };
  }

  if (trx.mode_pembayaran === "Tunai") {
    // Logika Maker-Checker 2 Admin
    if (!trx.id_verifikator_1) {
      // Tahap 1: Catat Admin 1 -> status Menunggu Co-Admin
      const { error: updErr } = await supabase
        .from("transaksi")
        .update({
          id_verifikator_1: user.id,
          status_verifikasi: "Menunggu Co-Admin",
        })
        .eq("id_transaksi", paymentId);

      if (updErr) {
        return {
          success: false,
          message: `Gagal menyimpan ACC tahap 1: ${updErr.message}`,
        };
      }

      revalidatePath(`/dashboard/grup/${idKelompok}/verifikasi`);
      revalidatePath(`/dashboard/grup/${idKelompok}`);
      return {
        success: true,
        message:
          "Verifikasi Tahap 1/2 selesai! Menunggu ACC Admin ke-2 (Co-Admin) agar status berubah Lunas.",
      };
    }

    // Tahap 2: Pastikan admin ke-2 berbeda dengan Admin 1
    if (trx.id_verifikator_1 === user.id) {
      return {
        success: false,
        message:
          "ACC Tahap ke-2 harus dilakukan oleh Co-Admin / Admin lain yang berbeda dengan pencatat awal (Maker-Checker).",
      };
    }

    const { error: updErr } = await supabase
      .from("transaksi")
      .update({
        id_verifikator_2: user.id,
        status_verifikasi: "Disetujui",
      })
      .eq("id_transaksi", paymentId);

    if (updErr) {
      return {
        success: false,
        message: `Gagal menyelesaikan ACC tahap 2: ${updErr.message}`,
      };
    }

    if (trx.id_tagihan) {
      await supabase
        .from("tagihan")
        .update({ status_tagihan: "Lunas" })
        .eq("id_tagihan", trx.id_tagihan);
    }

    revalidatePath(`/dashboard/grup/${idKelompok}/verifikasi`);
    revalidatePath(`/dashboard/grup/${idKelompok}`);
    revalidatePath(`/dashboard/grup/${idKelompok}/program`);
    revalidatePath(`/dashboard/grup/${idKelompok}/bayar`);
    return {
      success: true,
      message:
        "ACC Tahap 2/2 berhasil! Status pembayaran berubah Lunas dan saldo kas diperbarui.",
    };
  }

  // Untuk QRIS / Transfer: langsung ubah status menjadi Disetujui (Lunas)
  const { error: updErr } = await supabase
    .from("transaksi")
    .update({
      id_verifikator_1: trx.id_verifikator_1 || user.id,
      status_verifikasi: "Disetujui",
    })
    .eq("id_transaksi", paymentId);

  if (updErr) {
    return {
      success: false,
      message: `Gagal menyetujui pembayaran: ${updErr.message}`,
    };
  }

  if (trx.id_tagihan) {
    await supabase
      .from("tagihan")
      .update({ status_tagihan: "Lunas" })
      .eq("id_tagihan", trx.id_tagihan);
  }

  revalidatePath(`/dashboard/grup/${idKelompok}/verifikasi`);
  revalidatePath(`/dashboard/grup/${idKelompok}`);
  revalidatePath(`/dashboard/grup/${idKelompok}/program`);
  revalidatePath(`/dashboard/grup/${idKelompok}/bayar`);
  return {
    success: true,
    message: "Pembayaran QRIS disetujui (Lunas) dan kuitansi siap dikirim.",
  };
}

/**
 * Server Action 2: Tolak Pembayaran & Minta Unggah Ulang (Wajib Alasan Penolakan)
 */
export async function rejectPayment(
  idKelompok: number,
  paymentId: number,
  reason: string
): Promise<VerificationActionResult> {
  const { supabase, user, isAdmin } = await getAdminContext(idKelompok);
  if (!user || !isAdmin) {
    return {
      success: false,
      message: "Hanya Admin Utama atau Co-Admin yang dapat menolak pembayaran.",
    };
  }

  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    return {
      success: false,
      message: "Catatan alasan penolakan wajib diisi sebelum menolak pembayaran.",
    };
  }

  const { data: trx } = await supabase
    .from("transaksi")
    .select("id_transaksi, id_tagihan")
    .eq("id_transaksi", paymentId)
    .maybeSingle();

  if (!trx) {
    return { success: false, message: "Data pembayaran tidak ditemukan." };
  }

  const { error: updErr } = await supabase
    .from("transaksi")
    .update({
      status_verifikasi: "Ditolak",
      catatan_penolakan: trimmedReason,
    })
    .eq("id_transaksi", paymentId);

  if (updErr) {
    return {
      success: false,
      message: `Gagal menolak pembayaran: ${updErr.message}`,
    };
  }

  if (trx.id_tagihan) {
    await supabase
      .from("tagihan")
      .update({ status_tagihan: "Ditolak" })
      .eq("id_tagihan", trx.id_tagihan);
  }

  revalidatePath(`/dashboard/grup/${idKelompok}/verifikasi`);
  revalidatePath(`/dashboard/grup/${idKelompok}`);
  revalidatePath(`/dashboard/grup/${idKelompok}/program`);
  revalidatePath(`/dashboard/grup/${idKelompok}/bayar`);
  return {
    success: true,
    message:
      "Pembayaran ditolak dan alasan penolakan telah dikirim ke halaman Bayar anggota.",
  };
}
