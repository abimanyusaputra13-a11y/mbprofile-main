'use client';

import React, { useState, useActionState } from 'react';
import Link from 'next/link';
import {
  submitOrganizationAction,
  resubmitOrganizationAction,
} from '@/lib/actions/organizations';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { Badge } from '@/components/ui/Badge';
import {
  ORGANIZATION_CATEGORIES,
  ORGANIZATION_TYPES,
  type OrganizationRow,
} from '@/types/organization';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  XCircle,
  Upload,
  LayoutDashboard,
  RefreshCw,
} from 'lucide-react';

interface RegisterOrgClientProps {
  submissions: OrganizationRow[];
}

function StatusBadge({ status }: { status: OrganizationRow['verification_status'] }) {
  if (status === 'verified') {
    return (
      <Badge variant="green" size="sm">
        <CheckCircle2 className="size-3 mr-1" />
        Terverifikasi
      </Badge>
    );
  }
  if (status === 'rejected') {
    return (
      <Badge variant="red" size="sm">
        <XCircle className="size-3 mr-1" />
        Ditolak
      </Badge>
    );
  }
  return (
    <Badge variant="yellow" size="sm">
      <Clock className="size-3 mr-1" />
      Menunggu Verifikasi
    </Badge>
  );
}

export function RegisterOrgClient({ submissions }: RegisterOrgClientProps) {
  const [resubmitTarget, setResubmitTarget] = useState<OrganizationRow | null>(null);
  const actionFn = resubmitTarget ? resubmitOrganizationAction : submitOrganizationAction;
  const [state, formAction, isPending] = useActionState(actionFn, null);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Submission / Resubmission Form */}
      <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-lg space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-neutral-900">
              {resubmitTarget
                ? `Ajukan Ulang: ${resubmitTarget.name}`
                : 'Formulir Pendaftaran Organisasi'}
            </h2>
            <p className="text-xs text-neutral-500 mt-1">
              {resubmitTarget
                ? 'Perbarui data sesuai catatan penolakan admin, lalu kirim ulang untuk ditinjau.'
                : 'Isi profil organisasi mahasiswa Anda. Pengajuan akan ditinjau oleh Administrator Platform.'}
            </p>
          </div>
          {resubmitTarget && (
            <SecondaryButton size="sm" onClick={() => setResubmitTarget(null)}>
              Batal Revisi
            </SecondaryButton>
          )}
        </div>

        {state?.error && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2.5"
          >
            <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Gagal Mengirim Pengajuan</p>
              <p className="mt-0.5">{state.error}</p>
            </div>
          </div>
        )}

        {state?.success && (
          <div
            role="status"
            className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2.5"
          >
            <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Pengajuan Terkirim</p>
              <p className="mt-0.5">{state.message}</p>
            </div>
          </div>
        )}

        <form action={formAction} key={resubmitTarget?.id || 'new'} className="space-y-4">
          {resubmitTarget && (
            <input type="hidden" name="organizationId" value={resubmitTarget.id} />
          )}

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
              Nama Organisasi *
            </label>
            <input
              name="name"
              type="text"
              required
              defaultValue={resubmitTarget?.name || ''}
              placeholder="Contoh: Himpunan Mahasiswa Manajemen Bisnis ITS"
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
                Kategori *
              </label>
              <select
                name="category"
                required
                defaultValue={resubmitTarget?.category || ORGANIZATION_CATEGORIES[0]}
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              >
                {ORGANIZATION_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
                Tipe Organisasi *
              </label>
              <select
                name="organizationType"
                required
                defaultValue={resubmitTarget?.organization_type || ORGANIZATION_TYPES[0].value}
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              >
                {ORGANIZATION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
              Deskripsi Singkat * (10–240 karakter)
            </label>
            <input
              name="shortDescription"
              type="text"
              required
              maxLength={240}
              defaultValue={resubmitTarget?.short_description || ''}
              placeholder="Ringkasan peran dan fokus utama organisasi di kampus"
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
              Tentang Organisasi (Deskripsi Lengkap)
            </label>
            <textarea
              name="fullDescription"
              rows={4}
              defaultValue={resubmitTarget?.full_description || ''}
              placeholder="Jelaskan sejarah singkat, program unggulan, dan nilai organisasi..."
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
                Visi
              </label>
              <textarea
                name="vision"
                rows={3}
                defaultValue={resubmitTarget?.vision || ''}
                placeholder="Visi organisasi..."
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
                Misi
              </label>
              <textarea
                name="mission"
                rows={3}
                defaultValue={resubmitTarget?.mission || ''}
                placeholder="Misi organisasi..."
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
                Email Kontak Resmi
              </label>
              <input
                name="contactEmail"
                type="email"
                defaultValue={resubmitTarget?.contact_email || ''}
                placeholder="organisasi@its.ac.id"
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
                Kampus / Lokasi
              </label>
              <input
                name="campus"
                type="text"
                defaultValue={resubmitTarget?.campus || 'ITS Sukolilo'}
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
                Instagram URL
              </label>
              <input
                name="instagramUrl"
                type="url"
                defaultValue={resubmitTarget?.instagram_url || ''}
                placeholder="https://instagram.com/..."
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
                Website URL
              </label>
              <input
                name="websiteUrl"
                type="url"
                defaultValue={resubmitTarget?.website_url || ''}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-neutral-800">
              <Upload className="size-4 text-blue-600" />
              <span>Dokumen Pendukung Verifikasi (SK / Surat Keterangan — Privat)</span>
            </div>
            <input
              name="supportingDocument"
              type="file"
              accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp"
              className="block w-full text-xs text-neutral-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
            />
            <p className="text-[11px] text-neutral-500">
              Maksimal 10 MB (PDF, Word, atau gambar). Hanya dapat dilihat oleh pengaju dan Administrator Platform.
            </p>
            <input
              name="supportingNotes"
              type="text"
              placeholder="Catatan tambahan untuk verifikator (opsional)"
              className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 bg-white focus:outline-none focus:border-blue-600"
            />
          </div>

          <PrimaryButton
            type="submit"
            variant="brand"
            size="md"
            disabled={isPending}
            className="w-full justify-center"
          >
            {isPending
              ? 'Mengirim Pengajuan...'
              : resubmitTarget
              ? 'Kirim Pengajuan Ulang'
              : 'Ajukan Pendaftaran Organisasi'}
          </PrimaryButton>
        </form>
      </div>

      {/* My Submissions Status List */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-white rounded-3xl p-6 border border-neutral-200/90 shadow-xs space-y-4">
          <h3 className="text-base font-extrabold text-neutral-900">
            Status Pengajuan Anda ({submissions.length})
          </h3>

          {submissions.length === 0 ? (
            <p className="text-xs text-neutral-500 leading-relaxed">
              Anda belum pernah mengajukan pendaftaran organisasi. Gunakan formulir di samping untuk mendaftarkan organisasi kampus Anda.
            </p>
          ) : (
            <div className="space-y-3">
              {submissions.map((org) => (
                <div
                  key={org.id}
                  className="p-4 rounded-2xl border border-neutral-200 bg-neutral-50/70 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-neutral-900">{org.name}</p>
                      <p className="text-[11px] text-neutral-500">{org.category}</p>
                    </div>
                    <StatusBadge status={org.verification_status} />
                  </div>

                  {org.verification_status === 'rejected' && org.rejection_reason && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs">
                      <p className="font-bold">Alasan Penolakan:</p>
                      <p className="mt-0.5">{org.rejection_reason}</p>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {org.verification_status === 'verified' && (
                      <Link href={`/organization/${org.id}/dashboard`}>
                        <PrimaryButton variant="brand" size="sm">
                          <LayoutDashboard className="size-3.5" />
                          Buka Dashboard
                        </PrimaryButton>
                      </Link>
                    )}
                    {org.verification_status === 'rejected' && (
                      <SecondaryButton size="sm" onClick={() => setResubmitTarget(org)}>
                        <RefreshCw className="size-3.5" />
                        Revisi & Ajukan Ulang
                      </SecondaryButton>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
