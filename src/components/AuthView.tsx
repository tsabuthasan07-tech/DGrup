"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

interface AuthViewProps {
  mode: "login" | "signup";
}

export default function AuthView({ mode }: AuthViewProps) {
  const router = useRouter();
  const supabase = createClient();

  // Active Mode State (mendukung transisi smooth tanpa reload halaman)
  const [activeMode, setActiveMode] = useState<"login" | "signup">(mode);
  const isLogin = activeMode === "login";

  // Sync jika prop mode berubah atau saat navigasi Back/Forward browser
  useEffect(() => {
    setActiveMode(mode);
  }, [mode]);

  useEffect(() => {
    const handlePopState = () => {
      if (window.location.pathname.includes("/login")) {
        setActiveMode("login");
      } else if (window.location.pathname.includes("/signup")) {
        setActiveMode("signup");
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Handler pindah tab secara smooth
  const handleSwitchMode = (targetMode: "login" | "signup") => {
    if (targetMode === activeMode) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setActiveMode(targetMode);
    const targetUrl = targetMode === "login" ? "/login" : "/signup";
    window.history.pushState(null, "", targetUrl);
  };

  // Form States
  const [namaLengkap, setNamaLengkap] = useState("");
  const [nim, setNim] = useState("");
  const [noHpInput, setNoHpInput] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // OTP States
  const [otpSent, setOtpSent] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [timer, setTimer] = useState(45);

  // Status States
  const [loading, setLoading] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Countdown Timer 45 detik untuk kirim ulang OTP
  useEffect(() => {
    if (!otpSent || timer <= 0) return;
    const interval = setInterval(() => {
      setTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [otpSent, timer]);

  // Format timer 00:45 sesuai Stitch
  const formatTimer = (sec: number) => {
    const s = String(sec).padStart(2, "0");
    return `00:${s}`;
  };

  // Normalisasi Nomor HP ke format 628...
  const normalizePhoneNumber = (raw: string): string => {
    const digitsOnly = raw.replace(/\D/g, "");
    if (digitsOnly.startsWith("62")) {
      return digitsOnly;
    }
    if (digitsOnly.startsWith("0")) {
      return "62" + digitsOnly.slice(1);
    }
    return "62" + digitsOnly;
  };

  // Handler Submit Daftar Akun
  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (password.length < 8) {
      setErrorMsg("Kata sandi minimal harus 8 karakter.");
      return;
    }

    const normalizedPhone = normalizePhoneNumber(noHpInput);
    if (!/^628\d{7,13}$/.test(normalizedPhone)) {
      setErrorMsg("Masukkan nomor WhatsApp aktif yang valid (contoh: 81234567890).");
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            nama_lengkap: namaLengkap.trim(),
            nim: nim.trim(),
            no_hp: normalizedPhone,
          },
        },
      });

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      setOtpDigits(["", "", "", "", "", ""]);
      setTimer(45);
      setOtpSent(true);
      setInfoMsg("Kode OTP 6 digit telah dikirimkan ke email Anda.");
      setTimeout(() => {
        otpRefs.current[0]?.focus();
      }, 80);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan saat mendaftar.");
    } finally {
      setLoading(false);
    }
  };

  // Handler Submit Login
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal masuk ke akun.");
    } finally {
      setLoading(false);
    }
  };

  // Handler Input Kotak OTP
  const handleOtpChange = (index: number, value: string) => {
    const cleanVal = value.replace(/\D/g, "");
    if (!cleanVal) {
      const updated = [...otpDigits];
      updated[index] = "";
      setOtpDigits(updated);
      return;
    }

    if (cleanVal.length > 1) {
      const chars = cleanVal.slice(0, 6).split("");
      const updated = [...otpDigits];
      chars.forEach((char, idx) => {
        if (index + idx < 6) {
          updated[index + idx] = char;
        }
      });
      setOtpDigits(updated);
      const nextFocusIndex = Math.min(index + chars.length, 5);
      otpRefs.current[nextFocusIndex]?.focus();
      return;
    }

    const updated = [...otpDigits];
    updated[index] = cleanVal;
    setOtpDigits(updated);

    if (index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pastedData) return;

    const updated = ["", "", "", "", "", ""];
    for (let i = 0; i < 6; i++) {
      updated[i] = pastedData[i] || "";
    }
    setOtpDigits(updated);

    const focusIdx = Math.min(pastedData.length, 5);
    otpRefs.current[focusIdx]?.focus();
  };

  // Handler Verifikasi OTP
  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!email.trim()) {
      setErrorMsg("Masukkan alamat email Anda terlebih dahulu pada form di atas.");
      return;
    }

    const token = otpDigits.join("");
    if (token.length < 6) {
      setErrorMsg("Masukkan 6 digit kode OTP secara lengkap.");
      return;
    }

    setVerifyingOtp(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token,
        type: "signup",
      });

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memverifikasi kode OTP.");
    } finally {
      setVerifyingOtp(false);
    }
  };

  // Handler Kirim Ulang OTP
  const handleResendOtp = async () => {
    if (timer > 0 || loading || !email.trim()) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
      });

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      setTimer(45);
      setOtpSent(true);
      setInfoMsg("Kode OTP baru telah dikirim ulang ke email Anda.");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengirim ulang kode OTP.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-background text-on-surface font-body antialiased min-h-screen flex items-center justify-center p-gutter-md sm:p-gutter-xl">
      <main className="w-full max-w-[1000px]">
        {/* Centered Two-Column Split Card dengan animasi sliding smooth antara Masuk & Daftar Akun */}
        <div className="relative bg-surface rounded-xl border border-outline/80 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.08)] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          
          {/* PANEL BIRU (Branding + 3 Checklist + Ilustrasi)
              Pada mode Signup berada di Kiri (kolom 1-5), pada mode Login bergeser smooth ke Kanan (kolom 8-12) */}
          <aside
            style={{
              background: "linear-gradient(160deg, #2563EB 0%, #1D4ED8 100%)",
            }}
            className={`lg:col-span-5 text-on-primary p-gutter-xl flex flex-col justify-between gap-gutter-xl relative overflow-hidden z-20 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isLogin ? "lg:translate-x-[140%]" : "lg:translate-x-0"
            }`}
          >
            {/* Minimalist geometric shapes sesuai Stitch */}
            <div
              className="absolute -bottom-16 -right-16 w-56 h-56 rounded-full border border-surface/15 pointer-events-none"
              aria-hidden="true"
            />
            <div
              className="absolute top-24 -right-8 w-28 h-28 rounded-xl rotate-12 bg-surface/10 pointer-events-none"
              aria-hidden="true"
            />

            <div className="relative z-10 flex flex-col gap-gutter-xl">
              {/* DGrup Logo at top */}
              <Link href="/" className="inline-flex items-center gap-gutter-sm w-fit">
                <span className="w-9 h-9 rounded-default bg-surface text-primary inline-flex items-center justify-center shadow-sm">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect
                      x="3"
                      y="5"
                      width="18"
                      height="14"
                      rx="4"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    />
                    <path
                      d="M15 12C15 10.8954 15.8954 10 17 10H21V14H17C15.8954 14 15 13.1046 15 12Z"
                      fill="currentColor"
                    />
                    <circle cx="8.5" cy="12" r="1.5" fill="currentColor" />
                  </svg>
                </span>
                <span className="font-headline text-headline-md text-on-primary tracking-tight">
                  DGrup
                </span>
              </Link>

              {/* Headline & Three Clean Checklist Items */}
              <div className="flex flex-col gap-gutter-lg">
                <h2 className="font-headline text-headline-md text-on-primary text-balance">
                  Kas Kelompok Transparan, Tanpa Biaya Tambahan
                </h2>

                <ul className="flex flex-col gap-gutter-md">
                  <li className="flex items-start gap-gutter-sm">
                    <span className="w-6 h-6 rounded-full bg-surface/20 text-on-primary inline-flex items-center justify-center shrink-0 mt-0.5">
                      <span className="material-symbols-outlined text-sm" aria-hidden="true">
                        check
                      </span>
                    </span>
                    <span className="font-body text-body-md text-on-primary">
                      Pisah otomatis kas rutin dan cicilan barang
                    </span>
                  </li>
                  <li className="flex items-start gap-gutter-sm">
                    <span className="w-6 h-6 rounded-full bg-surface/20 text-on-primary inline-flex items-center justify-center shrink-0 mt-0.5">
                      <span className="material-symbols-outlined text-sm" aria-hidden="true">
                        check
                      </span>
                    </span>
                    <span className="font-body text-body-md text-on-primary">
                      Verifikasi OTP &amp; kuitansi otomatis ke email
                    </span>
                  </li>
                  <li className="flex items-start gap-gutter-sm">
                    <span className="w-6 h-6 rounded-full bg-surface/20 text-on-primary inline-flex items-center justify-center shrink-0 mt-0.5">
                      <span className="material-symbols-outlined text-sm" aria-hidden="true">
                        check
                      </span>
                    </span>
                    <span className="font-body text-body-md text-on-primary">
                      Aman dengan pengecekan dua admin
                    </span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Ilustrasi standar tanpa kotak putih */}
            <img
              src="/images/auth-illustration.png"
              alt="Ilustrasi mahasiswa bekerja dengan laptop mengelola pencatatan kas digital di awan"
              className="relative z-10 w-full max-w-[320px] mx-auto h-auto object-contain select-none"
            />
          </aside>

          {/* PANEL PUTIH (Form Masuk & Daftar Akun)
              Pada mode Signup berada di Kanan (kolom 6-12), pada mode Login bergeser smooth ke Kiri (kolom 1-7) */}
          <section
            className={`lg:col-span-7 bg-surface p-gutter-lg sm:p-gutter-xl flex flex-col justify-center gap-gutter-lg z-10 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isLogin ? "lg:-translate-x-[71.428571%]" : "lg:translate-x-0"
            }`}
          >
            {/* Segmented Tab Switcher dengan Sliding Pill Indicator yang Smooth */}
            <div
              role="tablist"
              aria-label="Autentikasi"
              className="relative grid grid-cols-2 bg-surface-tint p-1 rounded-default border border-outline/80"
            >
              {/* Indikator Putih yang Bergeser Smooth */}
              <div
                aria-hidden="true"
                className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-sm bg-surface shadow-sm transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isLogin ? "translate-x-0" : "translate-x-full"
                }`}
              />

              <button
                type="button"
                role="tab"
                id="tab-masuk"
                aria-selected={isLogin}
                onClick={() => handleSwitchMode("login")}
                className={`relative z-10 py-2.5 px-gutter-md rounded-sm font-label text-label-lg transition-colors duration-300 cursor-pointer ${
                  isLogin
                    ? "text-primary"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                Masuk
              </button>

              <button
                type="button"
                role="tab"
                id="tab-daftar"
                aria-selected={!isLogin}
                onClick={() => handleSwitchMode("signup")}
                className={`relative z-10 py-2.5 px-gutter-md rounded-sm font-label text-label-lg transition-colors duration-300 cursor-pointer ${
                  !isLogin
                    ? "text-primary"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                Daftar Akun
              </button>
            </div>

            {/* Alert Pesan Error / Sukses */}
            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-default bg-danger-container border border-on-danger-container/20 text-on-danger-container font-label text-label-lg flex items-start gap-2.5 animate-fadeIn"
              >
                <span className="material-symbols-outlined text-lg shrink-0 mt-0.5">
                  error
                </span>
                <span>{errorMsg}</span>
              </div>
            )}

            {infoMsg && (
              <div
                role="status"
                className="p-3.5 rounded-default bg-success-container border border-on-success-container/20 text-on-success-container font-label text-label-lg flex items-start gap-2.5 animate-fadeIn"
              >
                <span className="material-symbols-outlined text-lg shrink-0 mt-0.5">
                  check_circle
                </span>
                <span>{infoMsg}</span>
              </div>
            )}

            {/* Container Panel Masuk & Daftar Akun dengan Crossfade + Slide Halus */}
            <div className="relative">
              {isLogin ? (
                /* PANEL: MASUK (Sesuai 03-stitch_dgrup_Login/code.html) */
                <div
                  key="panel-masuk"
                  id="panel-masuk"
                  className="flex flex-col gap-gutter-md transition-all duration-500 ease-out animate-[fadeIn_350ms_ease-out]"
                >
                  <div className="flex flex-col gap-1">
                    <h1 className="font-headline text-headline-md text-on-surface">
                      Masuk ke Akun DGrup
                    </h1>
                    <p className="font-body text-body-md text-on-surface-variant">
                      Kelola kas kelas, organisasi, dan cicilan barang bersama dengan transparan.
                    </p>
                  </div>

                  <form onSubmit={handleLogin} className="flex flex-col gap-gutter-md">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="login-email"
                        className="font-label text-label-lg text-on-surface"
                      >
                        Alamat Email
                      </label>
                      <input
                        id="login-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@mahasiswa.ac.id"
                        className="w-full rounded-default border border-outline bg-surface px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition-colors"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="login-password"
                          className="font-label text-label-lg text-on-surface"
                        >
                          Kata Sandi
                        </label>
                        <Link
                          href="/login"
                          onClick={(e) => {
                            e.preventDefault();
                            setInfoMsg("Silakan hubungi admin grup atau gunakan fitur reset email kampus Anda.");
                          }}
                          className="font-label text-label-sm text-primary hover:text-primary-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded-sm"
                        >
                          Lupa kata sandi?
                        </Link>
                      </div>
                      <input
                        id="login-password"
                        type="password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimal 8 karakter"
                        className="w-full rounded-default border border-outline bg-surface px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition-colors"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary hover:bg-primary-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-default px-gutter-lg py-3 transition-colors shadow-sm mt-1 disabled:opacity-60 cursor-pointer"
                    >
                      <span className="font-label text-label-lg">
                        {loading ? "Memproses..." : "Masuk ke DGrup"}
                      </span>
                    </button>
                  </form>
                </div>
              ) : (
                /* PANEL: DAFTAR AKUN & VERIFIKASI OTP (Sesuai 02-stitch_dgrup_sign up & otp/code.html) */
                <div
                  key="panel-daftar"
                  id="panel-daftar"
                  className="flex flex-col gap-gutter-lg transition-all duration-500 ease-out animate-[fadeIn_350ms_ease-out]"
                >
                  <form onSubmit={handleSignUp} className="flex flex-col gap-gutter-md">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                      {/* Nama Lengkap */}
                      <div className="flex flex-col gap-1.5">
                        <label
                          htmlFor="nama-lengkap"
                          className="font-label text-label-lg text-on-surface"
                        >
                          Nama Lengkap
                        </label>
                        <input
                          id="nama-lengkap"
                          name="nama_lengkap"
                          type="text"
                          required
                          value={namaLengkap}
                          onChange={(e) => setNamaLengkap(e.target.value)}
                          placeholder="Contoh: Tsabut Hasan Fuadi"
                          className="w-full rounded-default border border-outline bg-surface px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition-colors"
                        />
                      </div>

                      {/* NIM */}
                      <div className="flex flex-col gap-1.5">
                        <label
                          htmlFor="nim"
                          className="font-label text-label-lg text-on-surface"
                        >
                          NIM
                        </label>
                        <input
                          id="nim"
                          name="nim"
                          type="text"
                          inputMode="numeric"
                          required
                          value={nim}
                          onChange={(e) => setNim(e.target.value)}
                          placeholder="Contoh: 25080960064"
                          className="w-full rounded-default border border-outline bg-surface px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/70 tabular-nums focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition-colors"
                        />
                      </div>
                    </div>

                    {/* Nomor WhatsApp Aktif */}
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="whatsapp"
                        className="font-label text-label-lg text-on-surface"
                      >
                        Nomor WhatsApp Aktif
                      </label>
                      <div className="flex items-stretch rounded-default border border-outline bg-surface focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-colors overflow-hidden">
                        <span className="inline-flex items-center px-3.5 bg-surface-tint border-r border-outline font-label text-label-lg text-on-surface tabular-nums select-none">
                          +62
                        </span>
                        <input
                          id="whatsapp"
                          name="no_hp"
                          type="tel"
                          required
                          value={noHpInput}
                          onChange={(e) => setNoHpInput(e.target.value.replace(/[^\d-]/g, ""))}
                          placeholder="812-3456-7890"
                          className="w-full border-0 bg-surface px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/70 tabular-nums focus:ring-0 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Alamat Email */}
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="email"
                        className="font-label text-label-lg text-on-surface"
                      >
                        Alamat Email
                      </label>
                      <input
                        id="email"
                        name="email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@mahasiswa.ac.id"
                        className="w-full rounded-default border border-outline bg-surface px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition-colors"
                      />
                      <p className="font-label text-label-sm text-on-surface-variant">
                        Dipakai untuk kode OTP gratis &amp; kuitansi otomatis
                      </p>
                    </div>

                    {/* Kata Sandi */}
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="password"
                        className="font-label text-label-lg text-on-surface"
                      >
                        Kata Sandi
                      </label>
                      <input
                        id="password"
                        name="password"
                        type="password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimal 8 karakter"
                        className="w-full rounded-default border border-outline bg-surface px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition-colors"
                      />
                    </div>

                    {/* Primary full-width royal blue button */}
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary hover:bg-primary-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-default px-gutter-lg py-3 transition-colors shadow-sm mt-1 disabled:opacity-60 cursor-pointer"
                    >
                      <span className="font-label text-label-lg">
                        {loading ? "Mengirim Kode OTP..." : "Kirim Kode OTP ke Email"}
                      </span>
                    </button>
                  </form>

                  {/* Stepped Verification State Card (Kotak OTP 6 Digit) */}
                  <div className="bg-surface-tint/70 border border-primary-container rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <h2 className="font-title text-title-lg text-on-surface">
                          Verifikasi Kode OTP Email
                        </h2>
                        <span className="inline-flex items-center rounded-full bg-primary-container text-on-primary-container px-2.5 py-0.5 font-label text-label-sm shrink-0">
                          Langkah 2/2
                        </span>
                      </div>
                      <p className="font-body text-body-md text-on-surface-variant">
                        Masukkan 6 digit kode yang dikirim ke email Anda
                      </p>
                    </div>

                    {/* 6 individual rounded square digit boxes */}
                    <div
                      className="grid grid-cols-6 gap-2 sm:gap-3"
                      role="group"
                      aria-label="6 digit kode OTP"
                    >
                      {otpDigits.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => {
                            otpRefs.current[idx] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          value={digit}
                          onChange={(e) => handleOtpChange(idx, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                          onPaste={handleOtpPaste}
                          aria-label={`Digit ${idx + 1}`}
                          className="h-12 w-full text-center font-headline text-title-lg text-on-surface bg-surface border border-outline rounded-default focus:border-2 focus:border-primary focus:ring-4 focus:ring-primary/15 focus:outline-none tabular-nums transition-all"
                        />
                      ))}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md pt-1">
                      {timer > 0 ? (
                        <p className="font-label text-label-sm text-on-surface-variant tabular-nums">
                          Kirim ulang kode dalam {formatTimer(timer)}
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={handleResendOtp}
                          disabled={loading}
                          className="font-label text-label-sm text-primary hover:text-primary-deep hover:underline text-left cursor-pointer disabled:opacity-50"
                        >
                          Kirim ulang kode OTP sekarang
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleVerifyOtp()}
                        disabled={verifyingOtp || otpDigits.join("").length < 6}
                        className="inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary hover:bg-primary-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-default px-gutter-lg py-3 transition-colors shadow-sm disabled:opacity-60 cursor-pointer"
                      >
                        <span className="font-label text-label-lg">
                          {verifyingOtp ? "Memverifikasi..." : "Verifikasi & Masuk"}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
