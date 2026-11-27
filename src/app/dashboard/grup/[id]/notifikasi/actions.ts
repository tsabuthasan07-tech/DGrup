"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface NotificationActionResult {
  success: boolean;
  message: string;
}

/**
 * 1. Tandai satu notifikasi milik user sebagai Terbaca
 */
export async function markNotificationAsRead(
  idKelompok: number,
  notificationId: number
): Promise<NotificationActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Sesi berakhir. Silakan masuk kembali." };
  }

  const { error } = await supabase
    .from("notifikasi")
    .update({ status_baca: "Terbaca" })
    .eq("id_notifikasi", notificationId)
    .eq("id_pengguna", user.id);

  if (error) {
    return {
      success: false,
      message: `Gagal menandai notifikasi: ${error.message}`,
    };
  }

  revalidatePath(`/dashboard/grup/${idKelompok}/notifikasi`);
  revalidatePath(`/dashboard/grup/${idKelompok}`);
  return { success: true, message: "Notifikasi ditandai sudah dibaca." };
}

/**
 * 2. Tandai seluruh notifikasi belum dibaca milik user sebagai Terbaca
 */
export async function markAllNotificationsAsRead(
  groupId: number
): Promise<NotificationActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Sesi berakhir. Silakan masuk kembali." };
  }

  const { error } = await supabase
    .from("notifikasi")
    .update({ status_baca: "Terbaca" })
    .eq("id_pengguna", user.id)
    .eq("status_baca", "Belum");

  if (error) {
    return {
      success: false,
      message: `Gagal menandai semua notifikasi: ${error.message}`,
    };
  }

  revalidatePath(`/dashboard/grup/${groupId}/notifikasi`);
  revalidatePath(`/dashboard/grup/${groupId}`);
  return {
    success: true,
    message: "Semua notifikasi berhasil ditandai terbaca.",
  };
}
