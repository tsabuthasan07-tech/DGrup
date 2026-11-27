"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

type JenisProgram = Database["public"]["Enums"]["jenis_program_enum"];
type StatusProgram = Database["public"]["Enums"]["status_program_enum"];

export interface ProgramActionResult {
  success: boolean;
  message: string;
}

async function getAdminMembership(idKelompok: number) {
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
 * Server Action 1: Buat Program Kas / Cicilan Barang Baru (+ Buat Program Kas)
 */
export async function createProgramKas(
  idKelompok: number,
  formData: FormData
): Promise<ProgramActionResult> {
  const { supabase, user, isAdmin } = await getAdminMembership(idKelompok);
  if (!user || !isAdmin) {
    return {
      success: false,
      message: "Hanya Admin Utama atau Co-Admin yang dapat membuat program kas.",
    };
  }

  const namaProgram = String(formData.get("nama_program") || "").trim();
  const jenisRaw = String(formData.get("jenis_program") || "Kas Rutin").trim();
  const statusRaw = String(formData.get("status_program") || "Berjalan").trim();
  const targetDana = Number(formData.get("target_dana") || 0);
  const nominalPerTermin = Number(formData.get("nominal_per_termin") || 0);
  const jumlahTermin = Math.min(
    24,
    Math.max(0, Math.floor(Number(formData.get("jumlah_termin") || 0)))
  );
  const tanggalMulai =
    String(formData.get("tanggal_mulai") || "").trim() ||
    new Date().toISOString().slice(0, 10);

  if (namaProgram.length < 3) {
    return { success: false, message: "Nama program minimal harus 3 karakter." };
  }

  const validJenis: JenisProgram[] = ["Kas Rutin", "Barang Pribadi", "Kegiatan"];
  const jenisProgram: JenisProgram = validJenis.includes(jenisRaw as JenisProgram)
    ? (jenisRaw as JenisProgram)
    : "Kas Rutin";

  const validStatus: StatusProgram[] = ["Berjalan", "Rencana", "Selesai"];
  const statusProgram: StatusProgram = validStatus.includes(
    statusRaw as StatusProgram
  )
    ? (statusRaw as StatusProgram)
    : "Berjalan";

  // 1. Insert program kas baru
  const { data: newProgram, error: progErr } = await supabase
    .from("program_kas")
    .insert({
      id_kelompok: idKelompok,
      nama_program: namaProgram,
      jenis_program: jenisProgram,
      status_program: statusProgram,
      target_dana: Number.isFinite(targetDana) && targetDana >= 0 ? targetDana : 0,
      tanggal_mulai: tanggalMulai,
    })
    .select("id_program")
    .single();

  if (progErr || !newProgram) {
    return {
      success: false,
      message: progErr?.message || "Gagal menyimpan program kas baru.",
    };
  }

  // 2. Jika status Berjalan dan jumlah termin + nominal diisi, terbitkan termin otomatis untuk anggota aktif
  if (
    statusProgram === "Berjalan" &&
    jumlahTermin > 0 &&
    nominalPerTermin > 0
  ) {
    const { data: members } = await supabase
      .from("keanggotaan")
      .select("id_keanggotaan")
      .eq("id_kelompok", idKelompok)
      .eq("status_persetujuan", "Aktif");

    if (members && members.length > 0) {
      const baseDate = new Date(tanggalMulai);
      const tagihanRows: Database["public"]["Tables"]["tagihan"]["Insert"][] = [];

      for (let i = 1; i <= jumlahTermin; i++) {
        const dueDate = new Date(baseDate);
        dueDate.setDate(dueDate.getDate() + (i - 1) * 7);
        const dueStr = dueDate.toISOString().slice(0, 10);
        const periodeLabel =
          jenisProgram === "Barang Pribadi" ? `M-${i}` : `Termin-${i}`;

        for (const m of members) {
          tagihanRows.push({
            id_keanggotaan: m.id_keanggotaan,
            id_program: newProgram.id_program,
            nominal: nominalPerTermin,
            periode: periodeLabel,
            tanggal_jatuh_tempo: dueStr,
            status_tagihan: "Belum",
          });
        }
      }

      if (tagihanRows.length > 0) {
        await supabase.from("tagihan").insert(tagihanRows);
      }
    }
  }

  revalidatePath(`/dashboard/grup/${idKelompok}/program`);
  revalidatePath(`/dashboard/grup/${idKelompok}`);
  return {
    success: true,
    message: `Program "${namaProgram}" berhasil dibuat.`,
  };
}

/**
 * Server Action 2: Terbitkan Termin Tagihan Baru (+ Terbitkan Tagihan)
 */
export async function publishBillingTerm(
  idKelompok: number,
  formData: FormData
): Promise<ProgramActionResult> {
  const { supabase, user, isAdmin } = await getAdminMembership(idKelompok);
  if (!user || !isAdmin) {
    return {
      success: false,
      message: "Hanya Admin Utama atau Co-Admin yang dapat menerbitkan tagihan.",
    };
  }

  const idProgram = Number(formData.get("id_program") || 0);
  const periode = String(formData.get("periode") || "").trim();
  const nominal = Number(formData.get("nominal") || 0);
  const tanggalJatuhTempo = String(
    formData.get("tanggal_jatuh_tempo") || ""
  ).trim();

  if (!idProgram || !periode || nominal <= 0 || !tanggalJatuhTempo) {
    return {
      success: false,
      message:
        "Lengkapi nama termin/periode, nominal tagihan, dan tanggal jatuh tempo.",
    };
  }

  // Ambil seluruh anggota aktif di grup ini
  const { data: members, error: memErr } = await supabase
    .from("keanggotaan")
    .select("id_keanggotaan")
    .eq("id_kelompok", idKelompok)
    .eq("status_persetujuan", "Aktif");

  if (memErr || !members || members.length === 0) {
    return {
      success: false,
      message: "Belum ada anggota aktif di grup ini untuk diterbitkan tagihan.",
    };
  }

  // Cegah duplikat tagihan untuk (id_program, periode, id_keanggotaan) yang sama
  const { data: existingTerms } = await supabase
    .from("tagihan")
    .select("id_keanggotaan")
    .eq("id_program", idProgram)
    .eq("periode", periode);

  const existingMemberIds = new Set(
    (existingTerms || []).map((t) => t.id_keanggotaan)
  );

  const rowsToInsert: Database["public"]["Tables"]["tagihan"]["Insert"][] =
    members
      .filter((m) => !existingMemberIds.has(m.id_keanggotaan))
      .map((m) => ({
        id_keanggotaan: m.id_keanggotaan,
        id_program: idProgram,
        nominal,
        periode,
        tanggal_jatuh_tempo: tanggalJatuhTempo,
        status_tagihan: "Belum",
      }));

  if (rowsToInsert.length === 0) {
    return {
      success: false,
      message: `Tagihan untuk termin "${periode}" sudah diterbitkan bagi seluruh anggota aktif.`,
    };
  }

  const { error: insErr } = await supabase.from("tagihan").insert(rowsToInsert);
  if (insErr) {
    return {
      success: false,
      message: `Gagal menerbitkan tagihan: ${insErr.message}`,
    };
  }

  revalidatePath(`/dashboard/grup/${idKelompok}/program`);
  revalidatePath(`/dashboard/grup/${idKelompok}`);
  return {
    success: true,
    message: `Tagihan termin "${periode}" berhasil diterbitkan untuk ${rowsToInsert.length} anggota.`,
  };
}
