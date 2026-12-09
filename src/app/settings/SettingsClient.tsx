'use client';

import React, { useState, useActionState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { updatePasswordAction, studentSignOutAction } from '@/lib/actions/auth';
import type { StudentProfile } from '@/types/identity';
import { PageContainer } from '@/components/layout/PageContainer';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { Badge } from '@/components/ui/Badge';
import { PasswordInput } from '@/components/ui/PasswordInput';
import {
  ArrowLeft,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  LogOut,
  KeyRound,
} from 'lucide-react';

interface SettingsClientProps {
  profile: StudentProfile;
}

function RecoveryBanner() {
  const searchParams = useSearchParams();
  if (searchParams.get('reset') !== '1') return null;
  return (
    <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 text-blue-900 text-xs flex items-start gap-2.5">
      <KeyRound className="size-4 text-blue-600 shrink-0 mt-0.5" />
      <p className="leading-relaxed">
        Tautan pemulihan kata sandi terverifikasi. Silakan tetapkan kata sandi baru Anda di bawah ini.
      </p>
    </div>
  );
}

export function SettingsClient({ profile }: SettingsClientProps) {
  const [state, formAction, isPending] = useActionState(updatePasswordAction, null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  return (
    <PageContainer size="narrow">
      <div className="max-w-2xl mx-auto my-6 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-blue-600 mb-2"
            >
              <ArrowLeft className="size-3.5" />
              Kembali ke Profil
            </Link>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
              Pengaturan Keamanan Akun
            </h1>
          </div>
          <Badge variant={profile.globalRole === 'platform_admin' ? 'purple' : 'brand'} size="sm">
            {profile.globalRole === 'platform_admin' ? 'Platform Admin' : 'Student'}
          </Badge>
        </div>

        <Suspense fallback={null}>
          <RecoveryBanner />
        </Suspense>

        {/* Account Security Summary */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-emerald-600" />
            <h2 className="text-lg font-bold text-neutral-900">Ringkasan Keamanan</h2>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200">
              <dt className="font-bold uppercase tracking-wider text-neutral-500">Email Akun</dt>
              <dd className="mt-1 font-semibold text-neutral-900 break-all">{profile.email}</dd>
            </div>
            <div className="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200">
              <dt className="font-bold uppercase tracking-wider text-neutral-500">Status Akun</dt>
              <dd className="mt-1 font-semibold text-neutral-900 capitalize">
                {profile.accountStatus} •{' '}
                {profile.emailVerified ? 'Email Terverifikasi' : 'Menunggu Verifikasi Email'}
              </dd>
            </div>
          </dl>
        </section>

        {/* Change Password Form */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-sm space-y-5">
          <div>
            <h2 className="text-lg font-bold text-neutral-900">Ubah Kata Sandi</h2>
            <p className="text-xs text-neutral-500 mt-1">
              Gunakan kata sandi yang kuat (minimal 8 karakter dengan kombinasi huruf dan angka).
            </p>
          </div>

          {state?.error && (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2.5"
            >
              <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
              <p>{state.error}</p>
            </div>
          )}

          {state?.success && (
            <div
              role="status"
              className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2.5"
            >
              <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
              <p>{state.message}</p>
            </div>
          )}

          <form action={formAction} className="space-y-4">
            <PasswordInput
              id="settings-new-password"
              name="newPassword"
              label="Kata Sandi Baru"
              value={newPassword}
              onChange={setNewPassword}
              autoComplete="new-password"
              minLength={8}
              hint="Minimal 8 karakter, mengandung huruf dan angka."
            />

            <PasswordInput
              id="settings-confirm-password"
              name="confirmPassword"
              label="Konfirmasi Kata Sandi Baru"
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
            >
              {isPending ? 'Memperbarui Kata Sandi...' : 'Perbarui Kata Sandi'}
            </PrimaryButton>
          </form>
        </section>

        {/* Session / Logout */}
        <section className="bg-white rounded-3xl p-6 border border-neutral-200/90 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-neutral-900">Sesi Aktif</h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Keluar dari sesi perangkat ini jika Anda menggunakan komputer bersama.
            </p>
          </div>
          <form action={studentSignOutAction}>
            <SecondaryButton
              type="submit"
              size="sm"
              className="inline-flex items-center gap-1.5 text-rose-700 border-rose-200 hover:bg-rose-50"
            >
              <LogOut className="size-4" />
              Keluar dari Akun
            </SecondaryButton>
          </form>
        </section>
      </div>
    </PageContainer>
  );
}

