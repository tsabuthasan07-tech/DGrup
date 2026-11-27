"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

type JenisKelompok = Database["public"]["Enums"]["jenis_kelompok_enum"];

export interface MembersActionResult {
  success: boolean;
  message: string;
  newCode?: string;
}

const MAX_QRIS_SIZE = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/jpg"];

async function getMemberRoleContext(idKelompok: number) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { supabase, user: null, jabatan: null };

  const { data: membership } = await supabase
    .from("keanggotaan")
    .select("id_keanggotaan, jabatan, status_persetujuan")
    .eq("id_kelompok", idKelompok)
    .eq("id_pengguna", user.id)
    .eq("status_persetujuan", "Aktif")
    .maybeSingle();

  return {
    supabase,
    user,
    jabatan: membership?.jabatan || null,
    myMembershipId: membership?.id_keanggotaan || null,
  };
}

function generateNewCode(jenis: JenisKelompok): string {
  const prefix =
    jenis === "Kelas" ? "KLS" : jenis === "Organisasi" ? "ORG" : "ACR";
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 5; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${prefix}-${suffix}`;
}

/**
 * 1. Setujui Permintaan Gabung Grup (Khusus Admin Utama & Co-Admin)
 */
export async function approveJoinRequest(
  idKelompok: number,
  memberId: number
): Promise<MembersActionResult> {
  const { supabase, user, jabatan } = await getMemberRoleContext(idKelompok);
  if (!user || (jabatan !== "Admin Utama" && jabatan !== "Co-Admin")) {
    return {
      success: false,
      message: "Hanya Admin Utama atau Co-Admin yang dapat menyetujui anggota.",
    };
  }

  const { error } = await supabase
    .from("keanggotaan")
    .update({ status_persetujuan: "Aktif" })
    .eq("id_keanggotaan", memberId)
    .eq("id_kelompok", idKelompok);

  if (error) {
    return {
      success: false,
      message: `Gagal menyetujui permintaan: ${error.message}`,
    };
  }

  revalidatePath(`/dashboard/grup/${idKelompok}/anggota`);
  revalidatePath(`/dashboard/grup/${idKelompok}`);
  return {
    success: true,
    message: "Permintaan bergabung disetujui! Anggota kini aktif di grup.",
  };
}

/**
 * 2. Tolak Permintaan Gabung Grup (Khusus Admin Utama & Co-Admin)
 */
export async function rejectJoinRequest(
  idKelompok: number,
  memberId: number
): Promise<MembersActionResult> {
  const { supabase, user, jabatan } = await getMemberRoleContext(idKelompok);
  if (!user || (jabatan !== "Admin Utama" && jabatan !== "Co-Admin")) {
    return {
      success: false,
      message: "Hanya Admin Utama atau Co-Admin yang dapat menolak permintaan.",
    };
  }

  const { error } = await supabase
    .from("keanggotaan")
    .update({ status_persetujuan: "Ditolak" })
    .eq("id_keanggotaan", memberId)
    .eq("id_kelompok", idKelompok);

  if (error) {
    return {
      success: false,
      message: `Gagal menolak permintaan: ${error.message}`,
    };
  }

  revalidatePath(`/dashboard/grup/${idKelompok}/anggota`);
  return {
    success: true,
    message: "Permintaan bergabung telah ditolak.",
  };
}

/**
 * 3. Ubah Peran Anggota (Co-Admin <-> Anggota) — Khusus Admin Utama
 */
export async function updateMemberRole(
  idKelompok: number,
  memberId: number,
  role: "Co-Admin" | "Anggota"
): Promise<MembersActionResult> {
  const { supabase, user, jabatan, myMembershipId } =
    await getMemberRoleContext(idKelompok);
  if (!user || jabatan !== "Admin Utama") {
    return {
      success: false,
      message: "Hanya Admin Utama yang dapat mengubah peran anggota.",
    };
  }

  if (myMembershipId === memberId) {
    return {
      success: false,
      message: "Admin Utama tidak dapat menurunkan peran dirinya sendiri.",
    };
  }

  // Pastikan target bukan Admin Utama
  const { data: target } = await supabase
    .from("keanggotaan")
    .select("jabatan")
    .eq("id_keanggotaan", memberId)
    .eq("id_kelompok", idKelompok)
    .maybeSingle();

  if (!target) {
    return { success: false, message: "Data anggota tidak ditemukan." };
  }

  if (target.jabatan === "Admin Utama") {
    return {
      success: false,
      message: "Peran Admin Utama tidak dapat diubah dari sini.",
    };
  }

  const { error } = await supabase
    .from("keanggotaan")
    .update({ jabatan: role })
    .eq("id_keanggotaan", memberId)
    .eq("id_kelompok", idKelompok);

  if (error) {
    return {
      success: false,
      message: `Gagal memperbarui peran anggota: ${error.message}`,
    };
  }

  revalidatePath(`/dashboard/grup/${idKelompok}/anggota`);
  revalidatePath(`/dashboard/grup/${idKelompok}/verifikasi`);
  return {
    success: true,
    message:
      role === "Co-Admin"
        ? "Anggota berhasil diangkat menjadi Co-Admin (Maker-Checker)."
        : "Co-Admin berhasil diturunkan menjadi Anggota biasa.",
  };
}

/**
 * 4. Buat Ulang Kode Undangan Grup (Khusus Admin Utama & Co-Admin)
 */
export async function regenerateInviteCode(
  groupId: number
): Promise<MembersActionResult> {
  const { supabase, user, jabatan } = await getMemberRoleContext(groupId);
  if (!user || (jabatan !== "Admin Utama" && jabatan !== "Co-Admin")) {
    return {
      success: false,
      message: "Hanya Admin Utama atau Co-Admin yang dapat membuat ulang kode.",
    };
  }

  const { data: group } = await supabase
    .from("kelompok_kas")
    .select("jenis_kelompok")
    .eq("id_kelompok", groupId)
    .single();

  const jenis: JenisKelompok = group?.jenis_kelompok || "Kelas";
  let newCode = generateNewCode(jenis);

  for (let i = 0; i < 3; i++) {
    const { data: clash } = await supabase
      .from("kelompok_kas")
      .select("id_kelompok")
      .eq("kode_grup", newCode)
      .maybeSingle();
    if (!clash) break;
    newCode = generateNewCode(jenis);
  }

  const { error } = await supabase
    .from("kelompok_kas")
    .update({ kode_grup: newCode })
    .eq("id_kelompok", groupId);

  if (error) {
    return {
      success: false,
      message: `Gagal memperbarui kode undangan: ${error.message}`,
    };
  }

  revalidatePath(`/dashboard/grup/${groupId}/anggota`);
  revalidatePath(`/dashboard/grup/${groupId}`);
  return {
    success: true,
    message: `Kode undangan baru berhasil dibuat: ${newCode}`,
    newCode,
  };
}

/**
 * 5. Simpan Pengaturan Info Grup & Gambar QRIS Statis (Khusus Admin Utama & Co-Admin)
 */
export async function updateGroupSettings(
  idKelompok: number,
  formData: FormData
): Promise<MembersActionResult> {
  const { supabase, user, jabatan } = await getMemberRoleContext(idKelompok);
  if (!user || (jabatan !== "Admin Utama" && jabatan !== "Co-Admin")) {
    return {
      success: false,
      message: "Hanya Admin Utama atau Co-Admin yang dapat mengubah pengaturan grup.",
    };
  }

  const namaKelompok = String(formData.get("nama_kelompok") || "").trim();
  const jenisRaw = String(formData.get("jenis_kelompok") || "Kelas").trim();
  const qrisFile = formData.get("qris_file");

  if (namaKelompok.length < 3) {
    return {
      success: false,
      message: "Nama grup minimal harus 3 karakter.",
    };
  }

  const validJenis: JenisKelompok[] = ["Kelas", "Organisasi", "Acara"];
  const jenisKelompok: JenisKelompok = validJenis.includes(
    jenisRaw as JenisKelompok
  )
    ? (jenisRaw as JenisKelompok)
    : "Kelas";

  const updatePayload: Database["public"]["Tables"]["kelompok_kas"]["Update"] = {
    nama_kelompok: namaKelompok,
    jenis_kelompok: jenisKelompok,
  };

  if (qrisFile instanceof File && qrisFile.size > 0) {
    if (!ALLOWED_MIME.includes(qrisFile.type)) {
      return {
        success: false,
        message: "Format gambar QRIS harus JPG atau PNG.",
      };
    }
    if (qrisFile.size > MAX_QRIS_SIZE) {
      return {
        success: false,
        message: "Ukuran gambar QRIS maksimal 2 MB.",
      };
    }

    const ext = qrisFile.name.split(".").pop()?.toLowerCase() || "png";
    const filePath = `grup-${idKelompok}/qris-${Date.now()}.${ext}`;
    const { error: uploadErr } = await supabase.storage
      .from("qris-grup")
      .upload(filePath, qrisFile, { upsert: true });

    if (uploadErr) {
      return {
        success: false,
        message: `Gagal mengunggah gambar QRIS: ${uploadErr.message}`,
      };
    }

    updatePayload.url_qris_statis = filePath;
  }

  const { error: updateErr } = await supabase
    .from("kelompok_kas")
    .update(updatePayload)
    .eq("id_kelompok", idKelompok);

  if (updateErr) {
    return {
      success: false,
      message: `Gagal menyimpan perubahan grup: ${updateErr.message}`,
    };
  }

  revalidatePath(`/dashboard/grup/${idKelompok}/anggota`);
  revalidatePath(`/dashboard/grup/${idKelompok}/bayar`);
  revalidatePath(`/dashboard/grup/${idKelompok}`);
  return {
    success: true,
    message: "Perubahan info grup & QRIS statis berhasil disimpan.",
  };
}
