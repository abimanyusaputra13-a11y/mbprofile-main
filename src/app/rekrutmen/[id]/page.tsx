import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPublicRecruitmentById } from '@/lib/actions/recruitment';
import { getRecruitmentWindowState } from '@/lib/organizations/helpers';
import { getAuthContext } from '@/lib/auth';
import { PageContainer } from '@/components/layout/PageContainer';
import { Badge } from '@/components/ui/Badge';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  HelpCircle,
  ListChecks,
  Users,
  AlertCircle,
} from 'lucide-react';

export const instant = false;

export default async function RecruitmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [{ data }, { context }] = await Promise.all([
    getPublicRecruitmentById(id),
    getAuthContext(),
  ]);

  if (!data) {
    notFound();
  }

  const { period, organization, positions, requirements, stages } = data;
  const { isClosed, isInProgress, isUpcoming, isOpen } = getRecruitmentWindowState(period);

  const applyHref = context.isAuthenticated
    ? `/rekrutmen/${period.id}/daftar`
    : `/login?redirect=${encodeURIComponent(`/rekrutmen/${period.id}/daftar`)}`;

  return (
    <PageContainer>
      <div className="py-8 sm:py-12 space-y-8">
        <Link
          href="/rekrutmen"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-blue-600 transition"
        >
          <ArrowLeft className="size-4" />
          Kembali ke Direktori Rekrutmen
        </Link>

        {/* Hero Header */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-sm space-y-5">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="size-16 rounded-2xl bg-blue-50 border border-blue-100 overflow-hidden grid place-items-center shrink-0">
                {organization.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={organization.logo_url}
                    alt={organization.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Building2 className="size-7 text-blue-600" />
                )}
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/organisasi/${organization.slug}`}
                    className="text-xs font-bold text-blue-700 hover:underline inline-flex items-center gap-1"
                  >
                    {organization.name}
                    <CheckCircle2 className="size-3.5 text-emerald-600" />
                  </Link>
                  <Badge variant="brand" size="sm">
                    {organization.category}
                  </Badge>
                  {isClosed ? (
                    <Badge variant="neutral" size="sm">
                      Pendaftaran Ditutup
                    </Badge>
                  ) : isInProgress ? (
                    <Badge variant="brand" size="sm">
                      Proses Seleksi Berlangsung
                    </Badge>
                  ) : isUpcoming ? (
                    <Badge variant="yellow" size="sm">
                      Segera Dibuka
                    </Badge>
                  ) : (
                    <Badge variant="green" size="sm">
                      Sedang Dibuka
                    </Badge>
                  )}
                  {period.is_demo && (
                    <Badge variant="purple" size="sm">
                      DEMO RECRUITMENT
                    </Badge>
                  )}
                </div>

                <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900">
                  {period.title}
                </h1>
                <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="size-3.5 text-blue-600" />
                    Buka: {new Date(period.registration_open_at).toLocaleString('id-ID')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="size-3.5 text-rose-600" />
                    Tutup: {new Date(period.registration_close_at).toLocaleString('id-ID')}
                  </span>
                </div>
              </div>
            </div>

            <div className="shrink-0">
              {isOpen ? (
                <Link href={applyHref}>
                  <PrimaryButton variant="brand" size="md">
                    {context.isAuthenticated ? 'Daftar Sekarang' : 'Masuk untuk Mendaftar'}
                  </PrimaryButton>
                </Link>
              ) : isInProgress ? (
                <div className="flex flex-col items-start md:items-end gap-2">
                  <div className="px-4 py-2.5 rounded-2xl bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold inline-flex items-center gap-2">
                    <Clock className="size-4" />
                    Proses Seleksi Berlangsung
                  </div>
                  {context.isAuthenticated && (
                    <Link
                      href="/dashboard/aplikasi"
                      className="text-xs font-semibold text-blue-600 hover:underline"
                    >
                      Pantau Status Lamaran Saya →
                    </Link>
                  )}
                </div>
              ) : (
                <div className="px-4 py-2.5 rounded-2xl bg-neutral-100 text-neutral-600 text-xs font-bold inline-flex items-center gap-2">
                  <AlertCircle className="size-4" />
                  {isUpcoming ? 'Belum Dibuka' : 'Pendaftaran Ditutup'}
                </div>
              )}
            </div>
          </div>
        </div>

        {period.is_demo && (
          <div className="rounded-2xl border border-purple-200 bg-purple-50/80 px-5 py-3.5 flex items-start gap-3 text-xs text-purple-900">
            <AlertCircle className="size-4 text-purple-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Contoh Rekrutmen (DEMO RECRUITMENT / SIMULASI):</strong> Informasi lowongan,
              posisi, dan tahapan seleksi ini adalah data simulasi untuk demonstrasi platform dan
              bukan pengumuman resmi dari {organization.name}.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-6">
            {/* Description */}
            <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 space-y-3">
              <h2 className="text-lg font-extrabold text-neutral-900">Deskripsi Rekrutmen</h2>
              <p className="text-sm text-neutral-700 leading-relaxed whitespace-pre-line">
                {period.description || organization.short_description}
              </p>
              {period.application_instructions && (
                <div className="mt-4 p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-1">
                  <p className="text-xs font-bold text-blue-900">Panduan Pendaftaran</p>
                  <p className="text-xs text-blue-800 whitespace-pre-line">
                    {period.application_instructions}
                  </p>
                </div>
              )}
            </section>

            {/* Positions */}
            <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-neutral-900 flex items-center gap-2">
                  <Users className="size-5 text-blue-600" />
                  <span>Posisi & Divisi Tersedia ({positions.length})</span>
                </h2>
                <Badge variant="neutral" size="sm">
                  {period.allow_multiple_positions ? 'Boleh >1 posisi' : 'Maks. 1 posisi aktif'}
                </Badge>
              </div>

              <div className="space-y-3">
                {positions.map((pos) => (
                  <div
                    key={pos.id}
                    className="p-4 rounded-2xl border border-neutral-200 bg-neutral-50/70 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-neutral-900">{pos.title}</h3>
                      {pos.quota && (
                        <Badge variant="brand" size="sm">
                          Kuota: {pos.quota}
                        </Badge>
                      )}
                    </div>
                    {pos.description && (
                      <p className="text-xs text-neutral-600 leading-relaxed">{pos.description}</p>
                    )}
                    {pos.requirements && (
                      <p className="text-xs text-neutral-500">
                        <strong>Syarat:</strong> {pos.requirements}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* FAQs */}
            {Array.isArray(period.faqs) && period.faqs.length > 0 && (
              <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 space-y-4">
                <h2 className="text-lg font-extrabold text-neutral-900 flex items-center gap-2">
                  <HelpCircle className="size-5 text-blue-600" />
                  <span>Pertanyaan Umum (FAQ)</span>
                </h2>
                <div className="space-y-3">
                  {period.faqs.map((faq, idx) => (
                    <div key={idx} className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-1">
                      <p className="text-xs font-bold text-neutral-900">{faq.question}</p>
                      <p className="text-xs text-neutral-600 leading-relaxed">{faq.answer}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Right Sidebar: Stages & Requirements */}
          <div className="lg:col-span-4 space-y-6">
            <section className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-4">
              <h2 className="text-base font-extrabold text-neutral-900 flex items-center gap-2">
                <ListChecks className="size-4 text-blue-600" />
                <span>Tahapan Seleksi</span>
              </h2>
              {period.selection_timeline && (
                <p className="text-xs text-neutral-600">{period.selection_timeline}</p>
              )}
              {stages.length === 0 ? (
                <p className="text-xs text-neutral-500">Tahapan seleksi belum dirinci.</p>
              ) : (
                <ol className="space-y-3">
                  {stages.map((st, idx) => (
                    <li key={st.id} className="flex items-start gap-3">
                      <span className="size-6 rounded-full bg-blue-100 text-blue-700 text-xs font-extrabold grid place-items-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="text-xs">
                        <p className="font-bold text-neutral-900">{st.name}</p>
                        {st.description && <p className="text-neutral-500 mt-0.5">{st.description}</p>}
                        {(st.start_date || st.end_date) && (
                          <p className="text-[11px] text-blue-600 mt-0.5">
                            {st.start_date ? new Date(st.start_date).toLocaleDateString('id-ID') : ''}{' '}
                            {st.end_date ? `– ${new Date(st.end_date).toLocaleDateString('id-ID')}` : ''}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {requirements.length > 0 && (
              <section className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-3">
                <h2 className="text-base font-extrabold text-neutral-900">Persyaratan Umum</h2>
                <ul className="space-y-2 text-xs text-neutral-700">
                  {requirements.map((r) => (
                    <li key={r.id}>• <strong>{r.title}</strong>{r.description ? `: ${r.description}` : ''}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </div>
    </PageContainer>
  );
}

