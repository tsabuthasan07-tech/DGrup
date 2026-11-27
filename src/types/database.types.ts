export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      arsip_saldo_bulanan: {
        Row: {
          id_arsip: number
          id_program: number
          nama_file_xlsx: string | null
          periode_bulan: string
          saldo_akhir: number
          tanggal_ekspor: string
          total_keluar: number
          total_masuk: number
        }
        Insert: {
          id_arsip?: number
          id_program: number
          nama_file_xlsx?: string | null
          periode_bulan: string
          saldo_akhir?: number
          tanggal_ekspor?: string
          total_keluar?: number
          total_masuk?: number
        }
        Update: {
          id_arsip?: number
          id_program?: number
          nama_file_xlsx?: string | null
          periode_bulan?: string
          saldo_akhir?: number
          tanggal_ekspor?: string
          total_keluar?: number
          total_masuk?: number
        }
        Relationships: [
          {
            foreignKeyName: "arsip_saldo_bulanan_id_program_fkey"
            columns: ["id_program"]
            isOneToOne: false
            referencedRelation: "program_kas"
            referencedColumns: ["id_program"]
          },
        ]
      }
      kategori: {
        Row: {
          id_kategori: number
          jenis_kategori: Database["public"]["Enums"]["jenis_kategori_enum"]
          nama_kategori: string
        }
        Insert: {
          id_kategori?: number
          jenis_kategori: Database["public"]["Enums"]["jenis_kategori_enum"]
          nama_kategori: string
        }
        Update: {
          id_kategori?: number
          jenis_kategori?: Database["public"]["Enums"]["jenis_kategori_enum"]
          nama_kategori?: string
        }
        Relationships: []
      }
      keanggotaan: {
        Row: {
          id_keanggotaan: number
          id_kelompok: number
          id_pengguna: string
          jabatan: Database["public"]["Enums"]["jabatan_enum"]
          status_persetujuan: Database["public"]["Enums"]["status_persetujuan_enum"]
          tanggal_gabung: string
        }
        Insert: {
          id_keanggotaan?: number
          id_kelompok: number
          id_pengguna: string
          jabatan?: Database["public"]["Enums"]["jabatan_enum"]
          status_persetujuan?: Database["public"]["Enums"]["status_persetujuan_enum"]
          tanggal_gabung?: string
        }
        Update: {
          id_keanggotaan?: number
          id_kelompok?: number
          id_pengguna?: string
          jabatan?: Database["public"]["Enums"]["jabatan_enum"]
          status_persetujuan?: Database["public"]["Enums"]["status_persetujuan_enum"]
          tanggal_gabung?: string
        }
        Relationships: [
          {
            foreignKeyName: "keanggotaan_id_kelompok_fkey"
            columns: ["id_kelompok"]
            isOneToOne: false
            referencedRelation: "kelompok_kas"
            referencedColumns: ["id_kelompok"]
          },
          {
            foreignKeyName: "keanggotaan_id_pengguna_fkey"
            columns: ["id_pengguna"]
            isOneToOne: false
            referencedRelation: "pengguna"
            referencedColumns: ["id_pengguna"]
          },
        ]
      }
      kelompok_kas: {
        Row: {
          created_by: string | null
          deskripsi: string | null
          id_kelompok: number
          jenis_kelompok: Database["public"]["Enums"]["jenis_kelompok_enum"]
          kode_grup: string
          nama_kelompok: string
          tanggal_dibentuk: string
          url_qris_statis: string | null
        }
        Insert: {
          created_by?: string | null
          deskripsi?: string | null
          id_kelompok?: number
          jenis_kelompok: Database["public"]["Enums"]["jenis_kelompok_enum"]
          kode_grup: string
          nama_kelompok: string
          tanggal_dibentuk?: string
          url_qris_statis?: string | null
        }
        Update: {
          created_by?: string | null
          deskripsi?: string | null
          id_kelompok?: number
          jenis_kelompok?: Database["public"]["Enums"]["jenis_kelompok_enum"]
          kode_grup?: string
          nama_kelompok?: string
          tanggal_dibentuk?: string
          url_qris_statis?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kelompok_kas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "pengguna"
            referencedColumns: ["id_pengguna"]
          },
        ]
      }
      notifikasi: {
        Row: {
          id_notifikasi: number
          id_pengguna: string
          id_tagihan: number | null
          isi_pesan: string
          status_baca: Database["public"]["Enums"]["status_baca_enum"]
          tanggal_kirim: string
        }
        Insert: {
          id_notifikasi?: number
          id_pengguna: string
          id_tagihan?: number | null
          isi_pesan: string
          status_baca?: Database["public"]["Enums"]["status_baca_enum"]
          tanggal_kirim?: string
        }
        Update: {
          id_notifikasi?: number
          id_pengguna?: string
          id_tagihan?: number | null
          isi_pesan?: string
          status_baca?: Database["public"]["Enums"]["status_baca_enum"]
          tanggal_kirim?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifikasi_id_pengguna_fkey"
            columns: ["id_pengguna"]
            isOneToOne: false
            referencedRelation: "pengguna"
            referencedColumns: ["id_pengguna"]
          },
          {
            foreignKeyName: "notifikasi_id_tagihan_fkey"
            columns: ["id_tagihan"]
            isOneToOne: false
            referencedRelation: "tagihan"
            referencedColumns: ["id_tagihan"]
          },
        ]
      }
      pengguna: {
        Row: {
          created_at: string
          email: string
          id_pengguna: string
          nama_lengkap: string
          nim: string | null
          no_hp: string | null
          username: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id_pengguna: string
          nama_lengkap: string
          nim?: string | null
          no_hp?: string | null
          username?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id_pengguna?: string
          nama_lengkap?: string
          nim?: string | null
          no_hp?: string | null
          username?: string | null
        }
        Relationships: []
      }
      program_kas: {
        Row: {
          id_kelompok: number
          id_program: number
          jenis_program: Database["public"]["Enums"]["jenis_program_enum"]
          nama_program: string
          status_program: Database["public"]["Enums"]["status_program_enum"]
          tanggal_mulai: string
          tanggal_selesai: string | null
          target_dana: number
        }
        Insert: {
          id_kelompok: number
          id_program?: number
          jenis_program: Database["public"]["Enums"]["jenis_program_enum"]
          nama_program: string
          status_program?: Database["public"]["Enums"]["status_program_enum"]
          tanggal_mulai?: string
          tanggal_selesai?: string | null
          target_dana?: number
        }
        Update: {
          id_kelompok?: number
          id_program?: number
          jenis_program?: Database["public"]["Enums"]["jenis_program_enum"]
          nama_program?: string
          status_program?: Database["public"]["Enums"]["status_program_enum"]
          tanggal_mulai?: string
          tanggal_selesai?: string | null
          target_dana?: number
        }
        Relationships: [
          {
            foreignKeyName: "program_kas_id_kelompok_fkey"
            columns: ["id_kelompok"]
            isOneToOne: false
            referencedRelation: "kelompok_kas"
            referencedColumns: ["id_kelompok"]
          },
        ]
      }
      tagihan: {
        Row: {
          batas_tenggang: string | null
          id_keanggotaan: number
          id_program: number
          id_tagihan: number
          nominal: number
          periode: string
          status_tagihan: Database["public"]["Enums"]["status_tagihan_enum"]
          tanggal_jatuh_tempo: string
        }
        Insert: {
          batas_tenggang?: string | null
          id_keanggotaan: number
          id_program: number
          id_tagihan?: number
          nominal: number
          periode: string
          status_tagihan?: Database["public"]["Enums"]["status_tagihan_enum"]
          tanggal_jatuh_tempo: string
        }
        Update: {
          batas_tenggang?: string | null
          id_keanggotaan?: number
          id_program?: number
          id_tagihan?: number
          nominal?: number
          periode?: string
          status_tagihan?: Database["public"]["Enums"]["status_tagihan_enum"]
          tanggal_jatuh_tempo?: string
        }
        Relationships: [
          {
            foreignKeyName: "tagihan_id_keanggotaan_fkey"
            columns: ["id_keanggotaan"]
            isOneToOne: false
            referencedRelation: "keanggotaan"
            referencedColumns: ["id_keanggotaan"]
          },
          {
            foreignKeyName: "tagihan_id_program_fkey"
            columns: ["id_program"]
            isOneToOne: false
            referencedRelation: "program_kas"
            referencedColumns: ["id_program"]
          },
        ]
      }
      transaksi: {
        Row: {
          catatan_penolakan: string | null
          created_at: string
          id_kategori: number
          id_pengguna: string
          id_program: number
          id_tagihan: number | null
          id_transaksi: number
          id_verifikator_1: string | null
          id_verifikator_2: string | null
          keterangan: string | null
          mode_pembayaran: Database["public"]["Enums"]["mode_pembayaran_enum"]
          nominal: number
          status_verifikasi: Database["public"]["Enums"]["status_verifikasi_enum"]
          tanggal_transaksi: string
          url_bukti_bayar: string | null
        }
        Insert: {
          catatan_penolakan?: string | null
          created_at?: string
          id_kategori: number
          id_pengguna: string
          id_program: number
          id_tagihan?: number | null
          id_transaksi?: number
          id_verifikator_1?: string | null
          id_verifikator_2?: string | null
          keterangan?: string | null
          mode_pembayaran: Database["public"]["Enums"]["mode_pembayaran_enum"]
          nominal: number
          status_verifikasi?: Database["public"]["Enums"]["status_verifikasi_enum"]
          tanggal_transaksi?: string
          url_bukti_bayar?: string | null
        }
        Update: {
          catatan_penolakan?: string | null
          created_at?: string
          id_kategori?: number
          id_pengguna?: string
          id_program?: number
          id_tagihan?: number | null
          id_transaksi?: number
          id_verifikator_1?: string | null
          id_verifikator_2?: string | null
          keterangan?: string | null
          mode_pembayaran?: Database["public"]["Enums"]["mode_pembayaran_enum"]
          nominal?: number
          status_verifikasi?: Database["public"]["Enums"]["status_verifikasi_enum"]
          tanggal_transaksi?: string
          url_bukti_bayar?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transaksi_id_kategori_fkey"
            columns: ["id_kategori"]
            isOneToOne: false
            referencedRelation: "kategori"
            referencedColumns: ["id_kategori"]
          },
          {
            foreignKeyName: "transaksi_id_pengguna_fkey"
            columns: ["id_pengguna"]
            isOneToOne: false
            referencedRelation: "pengguna"
            referencedColumns: ["id_pengguna"]
          },
          {
            foreignKeyName: "transaksi_id_program_fkey"
            columns: ["id_program"]
            isOneToOne: false
            referencedRelation: "program_kas"
            referencedColumns: ["id_program"]
          },
          {
            foreignKeyName: "transaksi_id_tagihan_fkey"
            columns: ["id_tagihan"]
            isOneToOne: false
            referencedRelation: "tagihan"
            referencedColumns: ["id_tagihan"]
          },
          {
            foreignKeyName: "transaksi_id_verifikator_1_fkey"
            columns: ["id_verifikator_1"]
            isOneToOne: false
            referencedRelation: "pengguna"
            referencedColumns: ["id_pengguna"]
          },
          {
            foreignKeyName: "transaksi_id_verifikator_2_fkey"
            columns: ["id_verifikator_2"]
            isOneToOne: false
            referencedRelation: "pengguna"
            referencedColumns: ["id_pengguna"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_group_admin: { Args: { target_kelompok: number }; Returns: boolean }
      is_group_member: { Args: { target_kelompok: number }; Returns: boolean }
    }
    Enums: {
      jabatan_enum: "Admin Utama" | "Co-Admin" | "Anggota"
      jenis_kategori_enum: "Masuk" | "Keluar"
      jenis_kelompok_enum: "Kelas" | "Organisasi" | "Acara"
      jenis_program_enum: "Kas Rutin" | "Barang Pribadi" | "Kegiatan"
      mode_pembayaran_enum: "Tunai" | "QRIS" | "Transfer"
      status_baca_enum: "Terbaca" | "Belum"
      status_persetujuan_enum: "Menunggu" | "Aktif" | "Ditolak"
      status_program_enum: "Rencana" | "Berjalan" | "Selesai"
      status_tagihan_enum:
        | "Belum"
        | "Menunggu Verifikasi"
        | "Masa Tenggang"
        | "Lunas"
        | "Ditolak"
      status_verifikasi_enum:
        | "Pending"
        | "Menunggu Co-Admin"
        | "Disetujui"
        | "Ditolak"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      jabatan_enum: ["Admin Utama", "Co-Admin", "Anggota"],
      jenis_kategori_enum: ["Masuk", "Keluar"],
      jenis_kelompok_enum: ["Kelas", "Organisasi", "Acara"],
      jenis_program_enum: ["Kas Rutin", "Barang Pribadi", "Kegiatan"],
      mode_pembayaran_enum: ["Tunai", "QRIS", "Transfer"],
      status_baca_enum: ["Terbaca", "Belum"],
      status_persetujuan_enum: ["Menunggu", "Aktif", "Ditolak"],
      status_program_enum: ["Rencana", "Berjalan", "Selesai"],
      status_tagihan_enum: [
        "Belum",
        "Menunggu Verifikasi",
        "Masa Tenggang",
        "Lunas",
        "Ditolak",
      ],
      status_verifikasi_enum: [
        "Pending",
        "Menunggu Co-Admin",
        "Disetujui",
        "Ditolak",
      ],
    },
  },
} as const
