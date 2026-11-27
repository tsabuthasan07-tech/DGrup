"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

type JenisKelompok = Database["public"]["Enums"]["jenis_kelompok_enum"];

export interface ActionResponse {
  success: boolean;
  message: string;
  id_kelompok?: number;
  kode_grup?: string;
}

/**
 * Membuat kode undangan unik (contoh: KLS-4K9X2)
 */
function generateInviteCode(kategori: JenisKelompok): string {
  const prefix =
    kategori === "Kelas" ? "KLS" : kategori === "Organisasi" ? "ORG" : "ACR";
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 5; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${prefix}-${suffix}`;
}

/**
 * Ekstrak kode grup secara otomatis jika user menempelkan URL penuh atau kode langsung
 */
function extractInviteCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return "";

  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      const url = new URL(trimmed);
      const codeParam =
        url.searchParams.get("kode") ||
        url.searchParams.get("code") ||
        url.searchParams.get("invite");
      if (codeParam) return codeParam.trim().toUpperCase();

      const segments = url.pathname.split("/").filter(Boolean);
      const lastSeg = segments[segments.length - 1];
      if (lastSeg) return lastSeg.trim().toUpperCase();
    }
  } catch {
    // Abaikan jika bukan URL valid, lanjutkan ekstraksi string biasa
  }

  if (trimmed.includes("/")) {
    const parts = trimmed.split("/").filter(Boolean);
    const lastPart = parts[parts.length - 1];
    if (lastPart) {
      return lastPart.split("?")[0].trim().toUpperCase();
    }
  }

  return trimmed.toUpperCase();
}

/**
 * Pastikan record pengguna ada di tabel `pengguna` sebelum membuat/bergabung grup
 */
async function ensurePenggunaExists() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { supabase, user: null };

  const { data: existingProfile } = await supabase
    .from("pengguna")
    .select("id_pengguna")
    .eq("id_pengguna", user.id)
    .maybeSingle();

  if (!existingProfile) {
    const meta = user.user_metadata || {};
    const fallbackName =
      typeof meta.nama_lengkap === "string" && meta.nama_lengkap.trim()
        ? meta.nama_lengkap.trim()
        : user.email?.split("@")[0] || "Mahasiswa DGrup";

    await supabase.from("pengguna").insert({
      id_pengguna: user.id,
      email: user.email || "",
      nama_lengkap: fallbackName,
      nim: typeof meta.nim === "string" ? meta.nim : null,
      no_hp: typeof meta.no_hp === "string" ? meta.no_hp : null,
    });
  }

  return { supabase, user };
}

/**
 * Server Action: Buat Grup Kas Baru
 */
export async function createGroup(formData: FormData): Promise<ActionResponse> {
  const { supabase, user } = await ensurePenggunaExists();
  if (!user) {
    return {
      success: false,
      message: "Sesi Anda telah berakhir. Silakan masuk kembali.",
    };
  }

  const namaKelompok = String(formData.get("nama_kelompok") || "").trim();
  const jenisKelompokRaw = String(formData.get("jenis_kelompok") || "Kelas").trim();
  const deskripsi = String(formData.get("deskripsi") || "").trim();

  if (!namaKelompok || namaKelompok.length < 3) {
    return {
      success: false,
      message: "Nama grup minimal harus 3 karakter.",
    };
  }

  const validKategori: JenisKelompok[] = ["Kelas", "Organisasi", "Acara"];
  const jenisKelompok: JenisKelompok = validKategori.includes(
    jenisKelompokRaw as JenisKelompok
  )
    ? (jenisKelompokRaw as JenisKelompok)
    : "Kelas";

  // Buat kode undangan unik
  let kodeGrup = generateInviteCode(jenisKelompok);
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: checkCode } = await supabase
      .from("kelompok_kas")
      .select("id_kelompok")
      .eq("kode_grup", kodeGrup)
      .maybeSingle();

    if (!checkCode) break;
    kodeGrup = generateInviteCode(jenisKelompok);
  }

  // 1. Insert ke tabel `kelompok_kas`
  const { data: newGroup, error: groupError } = await supabase
    .from("kelompok_kas")
    .insert({
      nama_kelompok: namaKelompok,
      jenis_kelompok: jenisKelompok,
      deskripsi: deskripsi || null,
      kode_grup: kodeGrup,
      created_by: user.id,
    })
    .select("id_kelompok, kode_grup")
    .single();

  if (groupError || !newGroup) {
    return {
      success: false,
      message: groupError?.message || "Gagal membuat grup kas baru.",
    };
  }

  // 2. Masukkan pembuat grup sebagai `Admin Utama` dengan status `Aktif`
  const { error: memberError } = await supabase.from("keanggotaan").insert({
    id_kelompok: newGroup.id_kelompok,
    id_pengguna: user.id,
    jabatan: "Admin Utama",
    status_persetujuan: "Aktif",
  });

  if (memberError) {
    return {
      success: false,
      message: `Grup terbuat tetapi gagal menambahkan keanggotaan admin: ${memberError.message}`,
    };
  }

  // 3. Buat 1 pos program kas rutin awal secara otomatis agar grup siap digunakan
  await supabase.from("program_kas").insert({
    id_kelompok: newGroup.id_kelompok,
    nama_program: "Kas Rutin",
    jenis_program: "Kas Rutin",
    status_program: "Berjalan",
    target_dana: 0,
  });

  revalidatePath("/dashboard");

  return {
    success: true,
    message: `Grup "${namaKelompok}" berhasil dibuat dengan kode undangan ${newGroup.kode_grup}.`,
    id_kelompok: newGroup.id_kelompok,
    kode_grup: newGroup.kode_grup,
  };
}

/**
 * Server Action: Ajukan Bergabung ke Grup via Kode / Link Undangan
 */
export async function joinGroup(formData: FormData): Promise<ActionResponse> {
  const { supabase, user } = await ensurePenggunaExists();
  if (!user) {
    return {
      success: false,
      message: "Sesi Anda telah berakhir. Silakan masuk kembali.",
    };
  }

  const rawCode = String(formData.get("kode_undangan") || "");
  const kodeGrup = extractInviteCode(rawCode);

  if (!kodeGrup) {
    return {
      success: false,
      message: "Masukkan kode grup atau tempel link undangan terlebih dahulu.",
    };
  }

  // 1. Cari grup berdasarkan kode_grup (case-insensitive)
  const { data: targetGroup, error: findError } = await supabase
    .from("kelompok_kas")
    .select("id_kelompok, nama_kelompok, kode_grup")
    .ilike("kode_grup", kodeGrup)
    .maybeSingle();

  if (findError || !targetGroup) {
    return {
      success: false,
      message: `Grup dengan kode undangan "${kodeGrup}" tidak ditemukan. Periksa kembali kode Anda.`,
    };
  }

  // 2. Cek apakah user sudah pernah bergabung atau sedang menunggu persetujuan
  const { data: existingMembership } = await supabase
    .from("keanggotaan")
    .select("id_keanggotaan, status_persetujuan")
    .eq("id_kelompok", targetGroup.id_kelompok)
    .eq("id_pengguna", user.id)
    .maybeSingle();

  if (existingMembership) {
    if (existingMembership.status_persetujuan === "Aktif") {
      return {
        success: false,
        message: `Anda sudah menjadi anggota aktif di grup "${targetGroup.nama_kelompok}".`,
      };
    }
    if (existingMembership.status_persetujuan === "Menunggu") {
      return {
        success: false,
        message: `Permintaan bergabung Anda ke "${targetGroup.nama_kelompok}" masih menunggu persetujuan Admin.`,
      };
    }

    // Jika sebelumnya Ditolak, izinkan mengajukan ulang
    const { error: updateErr } = await supabase
      .from("keanggotaan")
      .update({
        status_persetujuan: "Menunggu",
        tanggal_gabung: new Date().toISOString().slice(0, 10),
      })
      .eq("id_keanggotaan", existingMembership.id_keanggotaan);

    if (updateErr) {
      return {
        success: false,
        message: `Gagal mengajukan ulang keanggotaan: ${updateErr.message}`,
      };
    }

    revalidatePath("/dashboard");
    return {
      success: true,
      message: `Permintaan bergabung ulang ke "${targetGroup.nama_kelompok}" berhasil dikirim dan menunggu ACC Admin.`,
      id_kelompok: targetGroup.id_kelompok,
    };
  }

  // 3. Simpan permintaan keanggotaan baru dengan status `Menunggu` dan jabatan `Anggota`
  const { error: insertError } = await supabase.from("keanggotaan").insert({
    id_kelompok: targetGroup.id_kelompok,
    id_pengguna: user.id,
    jabatan: "Anggota",
    status_persetujuan: "Menunggu",
  });

  if (insertError) {
    return {
      success: false,
      message: `Gagal mengirim permintaan bergabung: ${insertError.message}`,
    };
  }

  revalidatePath("/dashboard");

  return {
    success: true,
    message: `Permintaan bergabung ke "${targetGroup.nama_kelompok}" berhasil diajukan! Menunggu ACC Admin Utama.`,
    id_kelompok: targetGroup.id_kelompok,
  };
}

/**
 * Server Action: Tandai Semua Notifikasi Sebagai Terbaca
 */
export async function markNotificationsRead(): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return;

  await supabase
    .from("notifikasi")
    .update({ status_baca: "Terbaca" })
    .eq("id_pengguna", user.id)
    .eq("status_baca", "Belum");

  revalidatePath("/dashboard");
}

/**
 * Server Action: Keluar (Logout)
 */
export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
