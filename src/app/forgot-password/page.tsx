'use client';

import React, { useState, useActionState } from 'react';
import Link from 'next/link';
import { forgotPasswordAction } from '@/lib/actions/auth';
import { PageContainer } from '@/components/layout/PageContainer';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { Badge } from '@/components/ui/Badge';
import { KeyRound, Mail, AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react';

export default function ForgotPasswordPage() {
  const [state, formAction, isPending] = useActionState(forgotPasswordAction, null);
  const [email, setEmail] = useState('');

  return (
    <PageContainer size="narrow">
      <div className="max-w-md mx-auto my-8">
        <div className="text-center mb-8">
          <div className="inline-grid place-items-center size-14 rounded-2xl bg-amber-500 text-white shadow-md mb-4">
            <KeyRound className="size-7" />
          </div>
          <Badge variant="yellow" size="sm" className="mb-2">
            Pemulihan Akun
          </Badge>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
            Lupa Kata Sandi
          </h1>
          <p className="text-xs sm:text-sm text-neutral-500 mt-2">
            Masukkan email akun Anda untuk menerima tautan pengaturan ulang kata sandi.
          </p>
        </div>

        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-xl space-y-5">
          {state?.error && (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2.5"
            >
              <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{state.error}</p>
            </div>
          )}

          {state?.success && (
            <div
              role="status"
              className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2.5"
            >
              <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{state.message}</p>
            </div>
          )}

          <form action={formAction} className="space-y-4">
            <div>
              <label
                htmlFor="forgot-email"
                className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5"
              >
                Alamat Email Terdaftar
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
                  <Mail className="size-4" />
                </div>
                <input
                  id="forgot-email"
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

            <PrimaryButton
              type="submit"
              variant="brand"
              size="md"
              disabled={isPending}
              className="w-full justify-center"
            >
              {isPending ? 'Mengirim Tautan...' : 'Kirim Tautan Pemulihan'}
            </PrimaryButton>
          </form>

          <div className="pt-4 border-t border-neutral-100 text-center">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-blue-600 transition"
            >
              <ArrowLeft className="size-3.5" />
              Kembali ke Halaman Masuk
            </Link>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}

