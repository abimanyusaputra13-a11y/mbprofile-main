'use client';

import React, { useState, useActionState } from 'react';
import Link from 'next/link';
import { registerAction } from '@/lib/actions/auth';
import { PageContainer } from '@/components/layout/PageContainer';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { Badge } from '@/components/ui/Badge';
import { PasswordInput } from '@/components/ui/PasswordInput';
import {
  UserPlus,
  User,
  Mail,
  IdCard,
  GraduationCap,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Info,
} from 'lucide-react';

export default function RegisterPage() {
  const [state, formAction, isPending] = useActionState(registerAction, null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [studentIdNumber, setStudentIdNumber] = useState('');
  const [studyProgram, setStudyProgram] = useState('');
  const [enrollmentYear, setEnrollmentYear] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  return (
    <PageContainer size="narrow">
      <div className="max-w-lg mx-auto my-8">
        <div className="text-center mb-8">
          <div className="inline-grid place-items-center size-14 rounded-2xl bg-blue-600 text-white shadow-md mb-4">
            <UserPlus className="size-7" />
          </div>
          <Badge variant="brand" size="sm" className="mb-2">
            Pendaftaran Akun Mahasiswa
          </Badge>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
            Buat Akun Kantin MB
          </h1>
          <p className="text-xs sm:text-sm text-neutral-500 mt-2">
            Daftarkan akun pribadi Anda untuk mengelola profil mahasiswa dan akses organisasi.
          </p>
        </div>

        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-xl space-y-5">
          {state?.error && (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2.5"
            >
              <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-rose-950">Pendaftaran Gagal</p>
                <p className="mt-0.5 leading-relaxed">{state.error}</p>
              </div>
            </div>
          )}

          {state?.success && (
            <div
              role="status"
              className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2.5"
            >
              <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p className="font-bold text-emerald-950">Periksa Email Anda</p>
                <p className="leading-relaxed">{state.message}</p>
                <Link
                  href="/login"
                  className="inline-block font-bold text-emerald-800 underline hover:text-emerald-950"
                >
                  Lanjut ke Halaman Masuk →
                </Link>
              </div>
            </div>
          )}

          <form action={formAction} className="space-y-4">
            <div>
              <label
                htmlFor="reg-full-name"
                className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5"
              >
                Nama Lengkap *
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
                  <User className="size-4" />
                </div>
                <input
                  id="reg-full-name"
                  name="fullName"
                  type="text"
                  required
                  minLength={2}
                  maxLength={150}
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nama lengkap sesuai identitas akademik"
                  className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5"
              >
                Alamat Email *
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
                  <Mail className="size-4" />
                </div>
                <input
                  id="reg-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="reg-student-id"
                  className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5"
                >
                  NRP / NIM (Opsional)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
                    <IdCard className="size-4" />
                  </div>
                  <input
                    id="reg-student-id"
                    name="studentIdNumber"
                    type="text"
                    maxLength={40}
                    value={studentIdNumber}
                    onChange={(e) => setStudentIdNumber(e.target.value)}
                    placeholder="Contoh: 5031221001"
                    className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-enrollment-year"
                  className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5"
                >
                  Tahun Masuk (Opsional)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
                    <Calendar className="size-4" />
                  </div>
                  <input
                    id="reg-enrollment-year"
                    name="enrollmentYear"
                    type="number"
                    min={1990}
                    max={2100}
                    value={enrollmentYear}
                    onChange={(e) => setEnrollmentYear(e.target.value)}
                    placeholder="2024"
                    className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition"
                  />
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-study-program"
                className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5"
              >
                Program Studi (Opsional)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
                  <GraduationCap className="size-4" />
                </div>
                <input
                  id="reg-study-program"
                  name="studyProgram"
                  type="text"
                  maxLength={120}
                  value={studyProgram}
                  onChange={(e) => setStudyProgram(e.target.value)}
                  placeholder="Contoh: S1 Manajemen Bisnis"
                  className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition"
                />
              </div>
            </div>

            <PasswordInput
              id="reg-password"
              name="password"
              label="Kata Sandi *"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              minLength={8}
              hint="Minimal 8 karakter, mengandung huruf dan angka."
            />

            <PasswordInput
              id="reg-confirm-password"
              name="confirmPassword"
              label="Konfirmasi Kata Sandi *"
              value={confirmPassword}
              onChange={setConfirmPassword}
              autoComplete="new-password"
              minLength={8}
            />

            <PrimaryButton
              type="submit"
              variant="brand"
              size="md"
              disabled={isPending}
              className="w-full justify-center"
            >
              {isPending ? 'Mendaftarkan Akun...' : 'Daftar Akun'}
            </PrimaryButton>
          </form>

          <div className="pt-4 border-t border-neutral-100 space-y-3">
            <div className="flex items-start gap-2 text-[11px] text-neutral-500 leading-relaxed">
              <Info className="size-4 text-blue-600 shrink-0 mt-0.5" />
              <p>
                Verifikasi email memastikan kepemilikan alamat email Anda, namun status mahasiswa aktif tetap memerlukan verifikasi profil terpisah atau integrasi SSO institusi.
              </p>
            </div>
            <p className="text-xs text-center text-neutral-600">
              Sudah memiliki akun?{' '}
              <Link href="/login" className="font-bold text-blue-600 hover:underline">
                Masuk di sini
              </Link>
            </p>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}

