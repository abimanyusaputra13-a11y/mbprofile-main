'use client';

import React, { useState, useActionState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { studentSignInAction } from '@/lib/actions/auth';
import { PageContainer } from '@/components/layout/PageContainer';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { Badge } from '@/components/ui/Badge';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { normalizeSafeRedirect } from '@/lib/validation';
import { Mail, AlertCircle, LogIn, ShieldCheck } from 'lucide-react';

function StudentLoginForm() {
  const searchParams = useSearchParams();
  const redirectPath = normalizeSafeRedirect(searchParams.get('redirect'), '/profile');
  const urlError = searchParams.get('error');

  const [state, formAction, isPending] = useActionState(studentSignInAction, null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const displayError =
    state?.error ||
    (urlError === 'callback_failed'
      ? 'Tautan verifikasi atau pemulihan tidak valid atau telah kedaluwarsa. Silakan coba lagi.'
      : null);

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-xl space-y-5">
      {displayError && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2.5"
        >
          <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-rose-950">Gagal Masuk</p>
            <p className="mt-0.5 leading-relaxed">{displayError}</p>
          </div>
        </div>
      )}

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="redirect" value={redirectPath} />

        <div>
          <label
            htmlFor="login-email"
            className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5"
          >
            Alamat Email
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
              <Mail className="size-4" />
            </div>
            <input
              id="login-email"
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

        <PasswordInput
          id="login-password"
          name="password"
          label="Kata Sandi"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />

        <div className="flex items-center justify-end">
          <Link
            href="/forgot-password"
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
          >
            Lupa kata sandi?
          </Link>
        </div>

        <PrimaryButton
          type="submit"
          variant="brand"
          size="md"
          disabled={isPending}
          className="w-full justify-center"
        >
          {isPending ? 'Memvalidasi Akun...' : 'Masuk ke Akun'}
        </PrimaryButton>
      </form>

      <div className="pt-4 border-t border-neutral-100 space-y-3 text-center">
        <p className="text-xs text-neutral-600">
          Belum punya akun mahasiswa?{' '}
          <Link href="/register" className="font-bold text-blue-600 hover:underline">
            Daftar Sekarang
          </Link>
        </p>
        <div className="flex items-center justify-center gap-1.5 text-[11px] text-neutral-500">
          <ShieldCheck className="size-3.5 text-emerald-600 shrink-0" />
          <span>Autentikasi dikelola secara aman melalui Supabase Auth.</span>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <PageContainer size="narrow">
      <div className="max-w-md mx-auto my-8">
        <div className="text-center mb-8">
          <div className="inline-grid place-items-center size-14 rounded-2xl bg-blue-600 text-white shadow-md mb-4">
            <LogIn className="size-7" />
          </div>
          <Badge variant="brand" size="sm" className="mb-2">
            Portal Identitas Kantin MB
          </Badge>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
            Masuk ke Akun Anda
          </h1>
          <p className="text-xs sm:text-sm text-neutral-500 mt-2">
            Akses profil mahasiswa, status verifikasi akademik, dan keanggotaan organisasi Anda.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="bg-white rounded-3xl p-8 border border-neutral-200 text-center text-sm text-neutral-400">
              Memuat form masuk...
            </div>
          }
        >
          <StudentLoginForm />
        </Suspense>
      </div>
    </PageContainer>
  );
}

