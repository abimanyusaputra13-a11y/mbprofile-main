import React from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireAuthenticatedUser } from '@/lib/auth';
import { getPublicRecruitmentById } from '@/lib/actions/recruitment';
import { getRecruitmentWindowState } from '@/lib/organizations/helpers';
import { PageContainer } from '@/components/layout/PageContainer';
import { ErrorState } from '@/components/ui/ErrorState';
import { ApplyWizardClient } from './ApplyWizardClient';
import { ArrowLeft } from 'lucide-react';

export const instant = false;

export default async function ApplyRecruitmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) {
    redirect(`/login?redirect=${encodeURIComponent(`/rekrutmen/${id}/daftar`)}`);
  }

  const { data } = await getPublicRecruitmentById(id);
  if (!data) {
    notFound();
  }

  const { isOpen } = getRecruitmentWindowState(data.period);
  const isClosed = !isOpen;

  return (
    <PageContainer>
      <div className="py-8 sm:py-12 space-y-6">
        <Link
          href={`/rekrutmen/${id}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-blue-600 transition"
        >
          <ArrowLeft className="size-4" />
          Kembali ke Detail Rekrutmen
        </Link>

        {isClosed ? (
          <ErrorState
            title="Pendaftaran Tidak Tersedia"
            message="Periode pendaftaran ini belum dibuka, sedang dalam tahap seleksi, atau sudah melewati batas waktu pendaftaran."
          />
        ) : (
          <>
            {data.period.is_demo && (
              <div className="rounded-2xl border border-purple-200 bg-purple-50/80 px-4 py-3 text-xs text-purple-900">
                <strong>SIMULASI (DEMO RECRUITMENT):</strong> Formulir ini terhubung ke data
                simulasi rekrutmen untuk pengujian alur pendaftaran.
              </div>
            )}
            <ApplyWizardClient detail={data} />
          </>
        )}
      </div>
    </PageContainer>
  );
}

