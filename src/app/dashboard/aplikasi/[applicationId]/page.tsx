import React from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireAuthenticatedUser } from '@/lib/auth';
import { getMyApplicationDetail } from '@/lib/actions/applications';
import { APPLICATION_STATUS_LABELS, type ApplicationStatus } from '@/types/recruitment';
import { PageContainer } from '@/components/layout/PageContainer';
import { Badge } from '@/components/ui/Badge';
import { WithdrawApplicationButton } from './WithdrawButtonClient';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  History,
  MapPin,
} from 'lucide-react';

export const instant = false;

export default async function ApplicationDetailPage({
  params,
}: {
  params: Promise<{ applicationId: string }>;
}) {
  const { applicationId } = await params;

  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) {
    redirect(`/login?redirect=${encodeURIComponent(`/dashboard/aplikasi/${applicationId}`)}`);
  }

  const detail = await getMyApplicationDetail(applicationId);
  if ('error' in detail || !detail.application) {
    notFound();
  }

  const {
    application,
    answers = [],
    documents = [],
    stages = [],
    stageProgress = [],
    statusHistory = [],
    questions = [],
  } = detail;

  const period = application.recruitment_periods as {
    title?: string;
    organizations?: { name?: string; slug?: string };
  };
  const position = application.recruitment_positions as { title?: string };
  const status = application.current_status as ApplicationStatus;

  const progressByStage = new Map(stageProgress.map((p) => [p.stage_id, p]));
  const questionMap = new Map(questions.map((q) => [q.id, q.question_text]));

  return (
    <PageContainer>
      <div className="py-8 sm:py-12 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/dashboard/aplikasi"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-blue-600 transition"
          >
            <ArrowLeft className="size-4" />
            Kembali ke Dashboard Lamaran
          </Link>

          <WithdrawApplicationButton
            applicationId={application.id}
            disabled={status === 'accepted' || status === 'withdrawn'}
          />
        </div>

        {/* Status Banner */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono text-neutral-500">
              {application.application_number}
            </span>
            <Badge
              variant={
                status === 'accepted'
                  ? 'green'
                  : status === 'rejected'
                  ? 'red'
                  : status === 'withdrawn'
                  ? 'neutral'
                  : 'brand'
              }
              size="sm"
            >
              {APPLICATION_STATUS_LABELS[status] || status}
            </Badge>
          </div>
          <h1 className="text-2xl font-extrabold text-neutral-900">
            {position?.title} — {period?.organizations?.name}
          </h1>
          <p className="text-xs text-neutral-500">
            Periode: {period?.title} • Dikirim:{' '}
            {application.submitted_at
              ? new Date(application.submitted_at).toLocaleString('id-ID')
              : '-'}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Selection Timeline */}
          <div className="lg:col-span-7 space-y-6">
            <section className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-4">
              <h2 className="text-base font-extrabold text-neutral-900">
                Linimasa Tahapan Seleksi
              </h2>

              {stages.length === 0 ? (
                <p className="text-xs text-neutral-500">Tahapan seleksi belum dirinci oleh panitia.</p>
              ) : (
                <div className="space-y-4">
                  {stages.map((st, idx) => {
                    const prog = progressByStage.get(st.id);
                    const pStatus = prog?.status || 'pending';
                    return (
                      <div
                        key={st.id}
                        className="p-4 rounded-2xl border border-neutral-200 bg-neutral-50/70 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-neutral-900">
                            {idx + 1}. {st.name}
                          </p>
                          <Badge
                            variant={
                              pStatus === 'passed'
                                ? 'green'
                                : pStatus === 'failed'
                                ? 'red'
                                : pStatus === 'in_progress'
                                ? 'yellow'
                                : 'neutral'
                            }
                            size="sm"
                          >
                            {pStatus === 'passed'
                              ? 'Lolos'
                              : pStatus === 'failed'
                              ? 'Tidak Lolos'
                              : pStatus === 'in_progress'
                              ? 'Berlangsung'
                              : 'Menunggu'}
                          </Badge>
                        </div>

                        {st.description && (
                          <p className="text-xs text-neutral-600">{st.description}</p>
                        )}

                        {prog?.schedule_at && (
                          <div className="flex flex-wrap items-center gap-3 text-xs text-blue-700 font-semibold">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="size-3.5" />
                              {new Date(prog.schedule_at).toLocaleString('id-ID')}
                            </span>
                            {prog.location_or_link && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="size-3.5" />
                                {prog.location_or_link}
                              </span>
                            )}
                          </div>
                        )}

                        {prog?.applicant_message && (
                          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
                            <strong>Pesan Panitia:</strong> {prog.applicant_message}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Answers & Documents */}
            <section className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-4">
              <h2 className="text-base font-extrabold text-neutral-900">
                Ringkasan Jawaban & Berkas Anda
              </h2>
              {answers.length === 0 && documents.length === 0 ? (
                <p className="text-xs text-neutral-500">Tidak ada jawaban tambahan.</p>
              ) : (
                <div className="space-y-3 text-xs">
                  {answers.map((a) => (
                    <div key={a.id} className="p-3 rounded-xl bg-neutral-50 border border-neutral-200">
                      <p className="font-bold text-neutral-700">
                        {questionMap.get(a.question_id) || 'Pertanyaan'}
                      </p>
                      <p className="text-neutral-900 mt-1">{a.answer_text || '-'}</p>
                    </div>
                  ))}
                  {documents.map((d) => (
                    <div
                      key={d.id}
                      className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center gap-2"
                    >
                      <FileText className="size-4 text-blue-600 shrink-0" />
                      <span className="font-semibold text-neutral-800">{d.document_label}:</span>
                      <span className="text-neutral-600 truncate">{d.file_name}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Immutable Status History */}
          <div className="lg:col-span-5">
            <section className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-4">
              <h2 className="text-base font-extrabold text-neutral-900 flex items-center gap-2">
                <History className="size-4 text-blue-600" />
                <span>Riwayat Pembaruan Status</span>
              </h2>

              <div className="space-y-3">
                {statusHistory.map((h) => (
                  <div
                    key={h.id}
                    className="p-3.5 rounded-2xl border border-neutral-200 bg-neutral-50/70 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-neutral-900 inline-flex items-center gap-1.5">
                        {h.new_status === 'accepted' ? (
                          <CheckCircle2 className="size-3.5 text-emerald-600" />
                        ) : (
                          <Clock className="size-3.5 text-blue-600" />
                        )}
                        {APPLICATION_STATUS_LABELS[h.new_status as ApplicationStatus] || h.new_status}
                      </span>
                      <span className="text-[11px] text-neutral-400">
                        {new Date(h.created_at).toLocaleString('id-ID')}
                      </span>
                    </div>
                    {h.previous_status && (
                      <p className="text-[11px] text-neutral-500">
                        Dari: {APPLICATION_STATUS_LABELS[h.previous_status as ApplicationStatus] || h.previous_status}
                      </p>
                    )}
                    {h.public_explanation && (
                      <p className="text-neutral-700 pt-1">{h.public_explanation}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
