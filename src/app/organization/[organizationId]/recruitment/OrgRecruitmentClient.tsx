'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import {
  createRecruitmentWizardAction,
  updateRecruitmentStatusAction,
  upsertRecruitmentStageAction,
  publishFinalResultsAction,
} from '@/lib/actions/recruitment';
import {
  getOrganizationApplicantDetail,
  getApplicationDocumentSignedUrlAction,
  transitionApplicationStatusAction,
  upsertStageProgressAction,
  addInternalReviewAction,
} from '@/lib/actions/applications';
import {
  APPLICATION_STATUS_LABELS,
  type ApplicationStatus,
  type QuestionType,
  type RecruitmentPeriodRow,
  type RecruitmentPositionRow,
  type RecruitmentStageRow,
} from '@/types/recruitment';
import type { OrganizationRow } from '@/types/organization';
import { Badge } from '@/components/ui/Badge';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { Modal } from '@/components/ui/Modal';
import {
  ArrowLeft,
  Plus,
  Users,
  Layers,
  CheckCircle2,
  FileText,
  Send,
  Lock,
  ExternalLink,
} from 'lucide-react';

interface OrgRecruitmentClientProps {
  organization: OrganizationRow;
  periods: RecruitmentPeriodRow[];
  positions: RecruitmentPositionRow[];
  stages: RecruitmentStageRow[];
  divisions: { id: string; name: string }[];
  applications: Record<string, unknown>[];
  canCreate: boolean;
  canPublishResults: boolean;
}

export function OrgRecruitmentClient({
  organization,
  periods,
  positions,
  stages,
  divisions,
  applications,
  canCreate,
  canPublishResults,
}: OrgRecruitmentClientProps) {
  const [tab, setTab] = useState<'periods' | 'wizard' | 'applicants' | 'stages'>('periods');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  // Wizard state (6 steps)
  const [wStep, setWStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [wTitle, setWTitle] = useState('');
  const [wDesc, setWDesc] = useState('');
  const [wInstructions, setWInstructions] = useState('');
  const [wOpenAt, setWOpenAt] = useState('');
  const [wCloseAt, setWCloseAt] = useState('');
  const [wTimeline, setWTimeline] = useState('');
  const [wMultiPos, setWMultiPos] = useState(false);
  const [wPositions, setWPositions] = useState<
    { divisionId: string; title: string; description: string; requirements: string; quota: string }[]
  >([{ divisionId: '', title: '', description: '', requirements: '', quota: '' }]);
  const [wStages, setWStages] = useState<{ name: string; description: string }[]>([
    { name: 'Seleksi Administrasi', description: 'Pemeriksaan berkas dan formulir awal' },
    { name: 'Wawancara', description: 'Wawancara bersama pengurus inti' },
    { name: 'Pengumuman Akhir', description: 'Penetapan anggota terpilih' },
  ]);
  const [wQuestions, setWQuestions] = useState<
    { questionText: string; questionType: QuestionType; optionsText: string; isRequired: boolean }[]
  >([
    {
      questionText: 'Mengapa Anda tertarik bergabung dengan organisasi ini?',
      questionType: 'long_text',
      optionsText: '',
      isRequired: true,
    },
  ]);

  // Applicant filter & detail modal
  const [filterPeriodId, setFilterPeriodId] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [selectedAppDetail, setSelectedAppDetail] = useState<Record<string, unknown> | null>(null);
  const [nextAppStatus, setNextAppStatus] = useState<ApplicationStatus>('in_review');
  const [publicExplanation, setPublicExplanation] = useState('');

  // Stage management period selector
  const [stagePeriodId, setStagePeriodId] = useState(periods[0]?.id || '');

  const filteredApps = applications.filter((a) => {
    if (filterPeriodId && a.recruitment_period_id !== filterPeriodId) return false;
    if (filterStatus && a.current_status !== filterStatus) return false;
    return true;
  });

  const handleCreateWizard = (publishImmediately: boolean) => {
    startTransition(async () => {
      const res = await createRecruitmentWizardAction({
        organizationId: organization.id,
        title: wTitle,
        description: wDesc,
        selectionTimeline: wTimeline,
        applicationInstructions: wInstructions,
        registrationOpenAt: wOpenAt,
        registrationCloseAt: wCloseAt,
        allowMultiplePositions: wMultiPos,
        publishImmediately,
        faqs: [],
        positions: wPositions
          .filter((p) => p.title.trim())
          .map((p) => ({
            divisionId: p.divisionId || null,
            title: p.title,
            description: p.description,
            requirements: p.requirements,
            quota: p.quota ? Number(p.quota) : null,
          })),
        stages: wStages
          .filter((s) => s.name.trim())
          .map((s, idx) => ({
            name: s.name,
            description: s.description,
            sequenceOrder: idx + 1,
          })),
        questions: wQuestions
          .filter((q) => q.questionText.trim())
          .map((q) => ({
            questionText: q.questionText,
            questionType: q.questionType,
            options: q.optionsText
              .split(',')
              .map((o) => o.trim())
              .filter(Boolean),
            isRequired: q.isRequired,
          })),
      });

      setFeedback({
        type: res.error ? 'error' : 'success',
        text: res.error || res.message || 'Rekrutmen dibuat.',
      });
      if (res.success) {
        setTab('periods');
      }
    });
  };

  const openApplicant = (applicationId: string) => {
    startTransition(async () => {
      const detail = await getOrganizationApplicantDetail(organization.id, applicationId);
      if ('error' in detail && detail.error) {
        setFeedback({ type: 'error', text: detail.error });
      } else {
        setSelectedAppDetail(detail as unknown as Record<string, unknown>);
        const app = (detail as { application?: { current_status?: ApplicationStatus } }).application;
        setNextAppStatus(app?.current_status || 'in_review');
        setPublicExplanation('');
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href={`/organization/${organization.id}/dashboard`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-blue-600 mb-2"
          >
            <ArrowLeft className="size-3.5" />
            Kembali ke Dashboard Organisasi
          </Link>
          <h1 className="text-2xl font-extrabold text-neutral-900">
            Manajemen Rekrutmen — {organization.name}
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-neutral-200">
          {[
            { id: 'periods', label: `Periode (${periods.length})` },
            { id: 'applicants', label: `Pelamar (${applications.length})` },
            { id: 'stages', label: 'Tahap Seleksi' },
            ...(canCreate ? [{ id: 'wizard', label: '+ Buat Rekrutmen' }] : []),
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                tab === t.id ? 'bg-blue-600 text-white' : 'text-neutral-600 hover:bg-neutral-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-center justify-between ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="font-bold underline cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      {/* TAB 1: PERIODS */}
      {tab === 'periods' && (
        <div className="space-y-4">
          {periods.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 border border-neutral-200 text-center space-y-3">
              <p className="text-sm font-bold text-neutral-800">Belum ada periode rekrutmen</p>
              {canCreate && (
                <PrimaryButton variant="brand" size="sm" onClick={() => setTab('wizard')}>
                  <Plus className="size-4" /> Buat Rekrutmen Pertama
                </PrimaryButton>
              )}
            </div>
          ) : (
            periods.map((p) => {
              const pPositions = positions.filter((pos) => pos.recruitment_period_id === p.id);
              const pAppCount = applications.filter((a) => a.recruitment_period_id === p.id).length;
              return (
                <div
                  key={p.id}
                  className="bg-white rounded-3xl p-6 border border-neutral-200/90 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-extrabold text-neutral-900">{p.title}</h2>
                      <Badge
                        variant={
                          p.recruitment_status === 'published'
                            ? 'green'
                            : p.recruitment_status === 'closed'
                            ? 'neutral'
                            : 'yellow'
                        }
                        size="sm"
                      >
                        {p.recruitment_status}
                      </Badge>
                    </div>
                    <p className="text-xs text-neutral-500">
                      {pPositions.length} posisi • {pAppCount} pelamar • Tutup:{' '}
                      {new Date(p.registration_close_at).toLocaleString('id-ID')}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {p.recruitment_status === 'published' && (
                      <Link href={`/rekrutmen/${p.id}`} target="_blank">
                        <SecondaryButton size="sm">
                          <ExternalLink className="size-3.5" /> Halaman Publik
                        </SecondaryButton>
                      </Link>
                    )}

                    {p.recruitment_status === 'draft' && (
                      <PrimaryButton
                        variant="brand"
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await updateRecruitmentStatusAction(
                              organization.id,
                              p.id,
                              'published'
                            );
                            setFeedback({
                              type: res.error ? 'error' : 'success',
                              text: res.error || res.message || 'Dipublikasikan.',
                            });
                          })
                        }
                      >
                        Publikasikan
                      </PrimaryButton>
                    )}

                    {p.recruitment_status === 'published' && (
                      <SecondaryButton
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await updateRecruitmentStatusAction(
                              organization.id,
                              p.id,
                              'closed'
                            );
                            setFeedback({
                              type: res.error ? 'error' : 'success',
                              text: res.error || res.message || 'Ditutup.',
                            });
                          })
                        }
                      >
                        <Lock className="size-3.5" /> Tutup Pendaftaran
                      </SecondaryButton>
                    )}

                    {canPublishResults && (
                      <SecondaryButton
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await publishFinalResultsAction(organization.id, p.id);
                            setFeedback({
                              type: res.error ? 'error' : 'success',
                              text: res.error || res.message || 'Hasil diumumkan.',
                            });
                          })
                        }
                      >
                        <Send className="size-3.5" /> Umumkan Hasil Akhir
                      </SecondaryButton>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: 6-STEP CREATION WIZARD */}
      {tab === 'wizard' && canCreate && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-sm space-y-6">
          <div className="flex flex-wrap gap-2 pb-4 border-b border-neutral-100 text-[11px] font-bold">
            {[
              '1. Info Dasar',
              '2. Jadwal',
              '3. Posisi',
              '4. Tahap Seleksi',
              '5. Pertanyaan Form',
              '6. Tinjau & Terbitkan',
            ].map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => setWStep((idx + 1) as typeof wStep)}
                className={`px-3 py-1.5 rounded-xl cursor-pointer ${
                  wStep === idx + 1
                    ? 'bg-blue-600 text-white'
                    : 'bg-neutral-100 text-neutral-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {wStep === 1 && (
            <div className="space-y-4">
              <input
                value={wTitle}
                onChange={(e) => setWTitle(e.target.value)}
                placeholder="Judul Rekrutmen (mis. Open Recruitment Staff 2026)"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
              />
              <textarea
                rows={4}
                value={wDesc}
                onChange={(e) => setWDesc(e.target.value)}
                placeholder="Deskripsi rekrutmen..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
              />
              <textarea
                rows={2}
                value={wInstructions}
                onChange={(e) => setWInstructions(e.target.value)}
                placeholder="Panduan pendaftaran untuk pelamar (opsional)"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
              />
              <div className="flex justify-end">
                <PrimaryButton variant="brand" onClick={() => setWStep(2)}>
                  Lanjut
                </PrimaryButton>
              </div>
            </div>
          )}

          {wStep === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-600 mb-1">Tanggal Buka *</label>
                  <input
                    type="datetime-local"
                    value={wOpenAt}
                    onChange={(e) => setWOpenAt(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-600 mb-1">Tanggal Tutup *</label>
                  <input
                    type="datetime-local"
                    value={wCloseAt}
                    onChange={(e) => setWCloseAt(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300"
                  />
                </div>
              </div>
              <input
                value={wTimeline}
                onChange={(e) => setWTimeline(e.target.value)}
                placeholder="Ringkasan linimasa seleksi (mis. 1–14 Desember 2026)"
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300"
              />
              <label className="flex items-center gap-2 text-xs text-neutral-700">
                <input
                  type="checkbox"
                  checked={wMultiPos}
                  onChange={(e) => setWMultiPos(e.target.checked)}
                />
                Izinkan mahasiswa melamar ke lebih dari satu posisi pada periode ini
              </label>
              <div className="flex justify-between">
                <SecondaryButton onClick={() => setWStep(1)}>Kembali</SecondaryButton>
                <PrimaryButton variant="brand" onClick={() => setWStep(3)}>Lanjut</PrimaryButton>
              </div>
            </div>
          )}

          {wStep === 3 && (
            <div className="space-y-4">
              {wPositions.map((pos, idx) => (
                <div key={idx} className="p-4 rounded-2xl border border-neutral-200 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={pos.title}
                      onChange={(e) => {
                        const next = [...wPositions];
                        next[idx].title = e.target.value;
                        setWPositions(next);
                      }}
                      placeholder="Nama Posisi *"
                      className="px-3 py-2 text-xs rounded-xl border border-neutral-300"
                    />
                    <select
                      value={pos.divisionId}
                      onChange={(e) => {
                        const next = [...wPositions];
                        next[idx].divisionId = e.target.value;
                        setWPositions(next);
                      }}
                      className="px-3 py-2 text-xs rounded-xl border border-neutral-300 bg-white"
                    >
                      <option value="">Tanpa Divisi Spesifik</option>
                      {divisions.map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={pos.quota}
                      onChange={(e) => {
                        const next = [...wPositions];
                        next[idx].quota = e.target.value;
                        setWPositions(next);
                      }}
                      placeholder="Kuota (opsional)"
                      className="px-3 py-2 text-xs rounded-xl border border-neutral-300"
                    />
                  </div>
                  <input
                    value={pos.description}
                    onChange={(e) => {
                      const next = [...wPositions];
                      next[idx].description = e.target.value;
                      setWPositions(next);
                    }}
                    placeholder="Deskripsi tugas posisi..."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300"
                  />
                  <input
                    value={pos.requirements}
                    onChange={(e) => {
                      const next = [...wPositions];
                      next[idx].requirements = e.target.value;
                      setWPositions(next);
                    }}
                    placeholder="Persyaratan khusus posisi..."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300"
                  />
                </div>
              ))}
              <SecondaryButton
                size="sm"
                onClick={() =>
                  setWPositions([
                    ...wPositions,
                    { divisionId: '', title: '', description: '', requirements: '', quota: '' },
                  ])
                }
              >
                + Tambah Posisi
              </SecondaryButton>
              <div className="flex justify-between">
                <SecondaryButton onClick={() => setWStep(2)}>Kembali</SecondaryButton>
                <PrimaryButton variant="brand" onClick={() => setWStep(4)}>Lanjut</PrimaryButton>
              </div>
            </div>
          )}

          {wStep === 4 && (
            <div className="space-y-4">
              {wStages.map((st, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-2xl border border-neutral-200">
                  <input
                    value={st.name}
                    onChange={(e) => {
                      const next = [...wStages];
                      next[idx].name = e.target.value;
                      setWStages(next);
                    }}
                    placeholder={`Tahap ${idx + 1}`}
                    className="px-3 py-2 text-xs rounded-xl border border-neutral-300"
                  />
                  <input
                    value={st.description}
                    onChange={(e) => {
                      const next = [...wStages];
                      next[idx].description = e.target.value;
                      setWStages(next);
                    }}
                    placeholder="Keterangan tahap"
                    className="px-3 py-2 text-xs rounded-xl border border-neutral-300"
                  />
                </div>
              ))}
              <SecondaryButton
                size="sm"
                onClick={() => setWStages([...wStages, { name: '', description: '' }])}
              >
                + Tambah Tahap
              </SecondaryButton>
              <div className="flex justify-between">
                <SecondaryButton onClick={() => setWStep(3)}>Kembali</SecondaryButton>
                <PrimaryButton variant="brand" onClick={() => setWStep(5)}>Lanjut</PrimaryButton>
              </div>
            </div>
          )}

          {wStep === 5 && (
            <div className="space-y-4">
              {wQuestions.map((q, idx) => (
                <div key={idx} className="p-4 rounded-2xl border border-neutral-200 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={q.questionText}
                      onChange={(e) => {
                        const next = [...wQuestions];
                        next[idx].questionText = e.target.value;
                        setWQuestions(next);
                      }}
                      placeholder="Pertanyaan formulir..."
                      className="sm:col-span-2 px-3 py-2 text-xs rounded-xl border border-neutral-300"
                    />
                    <select
                      value={q.questionType}
                      onChange={(e) => {
                        const next = [...wQuestions];
                        next[idx].questionType = e.target.value as QuestionType;
                        setWQuestions(next);
                      }}
                      className="px-3 py-2 text-xs rounded-xl border border-neutral-300 bg-white"
                    >
                      <option value="short_text">Teks Singkat</option>
                      <option value="long_text">Paragraf</option>
                      <option value="single_choice">Pilihan Tunggal</option>
                      <option value="multiple_choice">Pilihan Ganda</option>
                      <option value="date">Tanggal</option>
                      <option value="file_upload">Unggah Berkas</option>
                    </select>
                  </div>
                  {(q.questionType === 'single_choice' || q.questionType === 'multiple_choice') && (
                    <input
                      value={q.optionsText}
                      onChange={(e) => {
                        const next = [...wQuestions];
                        next[idx].optionsText = e.target.value;
                        setWQuestions(next);
                      }}
                      placeholder="Opsi dipisahkan koma (mis. Opsi A, Opsi B)"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300"
                    />
                  )}
                </div>
              ))}
              <SecondaryButton
                size="sm"
                onClick={() =>
                  setWQuestions([
                    ...wQuestions,
                    { questionText: '', questionType: 'short_text', optionsText: '', isRequired: false },
                  ])
                }
              >
                + Tambah Pertanyaan
              </SecondaryButton>
              <div className="flex justify-between">
                <SecondaryButton onClick={() => setWStep(4)}>Kembali</SecondaryButton>
                <PrimaryButton variant="brand" onClick={() => setWStep(6)}>Tinjau</PrimaryButton>
              </div>
            </div>
          )}

          {wStep === 6 && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200 text-xs space-y-1.5">
                <p><strong>Judul:</strong> {wTitle || '-'}</p>
                <p><strong>Posisi:</strong> {wPositions.filter((p) => p.title.trim()).length} posisi</p>
                <p><strong>Tahap Seleksi:</strong> {wStages.filter((s) => s.name.trim()).length} tahap</p>
                <p><strong>Pertanyaan Form:</strong> {wQuestions.filter((q) => q.questionText.trim()).length} pertanyaan</p>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <SecondaryButton onClick={() => setWStep(5)} disabled={isPending}>Kembali</SecondaryButton>
                <div className="flex gap-2">
                  <SecondaryButton disabled={isPending} onClick={() => handleCreateWizard(false)}>
                    Simpan Draft
                  </SecondaryButton>
                  <PrimaryButton
                    variant="brand"
                    disabled={isPending || organization.verification_status !== 'verified'}
                    onClick={() => handleCreateWizard(true)}
                  >
                    {isPending ? 'Menyimpan...' : 'Publikasikan Rekrutmen'}
                  </PrimaryButton>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: APPLICANTS & REVIEW */}
      {tab === 'applicants' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl p-4 border border-neutral-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={filterPeriodId}
              onChange={(e) => setFilterPeriodId(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-neutral-300 bg-white"
            >
              <option value="">Semua Periode Rekrutmen</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-neutral-300 bg-white"
            >
              <option value="">Semua Status</option>
              {Object.entries(APPLICATION_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>

          <div className="bg-white rounded-3xl border border-neutral-200 overflow-hidden">
            {filteredApps.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-500">
                Belum ada pelamar yang cocok dengan filter ini.
              </div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {filteredApps.map((a) => {
                  const prof = a.applicant_profile as { full_name?: string; student_id_number?: string } | null;
                  const pos = a.recruitment_positions as { title?: string } | null;
                  const st = a.current_status as ApplicationStatus;
                  return (
                    <div
                      key={String(a.id)}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <p className="text-sm font-bold text-neutral-900">
                          {prof?.full_name || 'Pelamar'}{' '}
                          <span className="text-xs font-mono text-neutral-400">
                            ({String(a.application_number)})
                          </span>
                        </p>
                        <p className="text-xs text-neutral-500">
                          Posisi: {pos?.title || '-'} {prof?.student_id_number ? `• NRP ${prof.student_id_number}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="brand" size="sm">
                          {APPLICATION_STATUS_LABELS[st] || st}
                        </Badge>
                        <SecondaryButton size="sm" onClick={() => openApplicant(String(a.id))}>
                          <Users className="size-3.5" /> Tinjau
                        </SecondaryButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: STAGES */}
      {tab === 'stages' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl p-6 border border-neutral-200 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-extrabold text-neutral-900 flex items-center gap-2">
                <Layers className="size-4 text-blue-600" />
                <span>Kelola Tahap Seleksi</span>
              </h2>
              <select
                value={stagePeriodId}
                onChange={(e) => setStagePeriodId(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-neutral-300 bg-white"
              >
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            </div>

            {stagePeriodId && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const form = e.currentTarget;
                  startTransition(async () => {
                    const res = await upsertRecruitmentStageAction(fd);
                    setFeedback({
                      type: res.error ? 'error' : 'success',
                      text: res.error || res.message || 'Tahap disimpan.',
                    });
                    if (res.success) form.reset();
                  });
                }}
                className="grid grid-cols-1 sm:grid-cols-4 gap-2"
              >
                <input type="hidden" name="organizationId" value={organization.id} />
                <input type="hidden" name="periodId" value={stagePeriodId} />
                <input
                  name="name"
                  required
                  placeholder="Nama tahap (mis. Tes Praktik)"
                  className="px-3 py-2 text-xs rounded-xl border border-neutral-300"
                />
                <input
                  name="sequenceOrder"
                  type="number"
                  min={1}
                  defaultValue={1}
                  className="px-3 py-2 text-xs rounded-xl border border-neutral-300"
                />
                <input
                  name="description"
                  placeholder="Deskripsi"
                  className="px-3 py-2 text-xs rounded-xl border border-neutral-300"
                />
                <PrimaryButton type="submit" variant="brand" size="sm" disabled={isPending}>
                  Tambah Tahap
                </PrimaryButton>
              </form>
            )}

            <div className="space-y-2">
              {stages
                .filter((s) => s.recruitment_period_id === stagePeriodId)
                .map((s) => (
                  <div
                    key={s.id}
                    className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs flex justify-between"
                  >
                    <span>
                      <strong>{s.sequence_order}. {s.name}</strong> — {s.description}
                    </span>
                    <Badge variant="neutral" size="sm">{s.applicant_visible_status}</Badge>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Applicant Detail & Review Modal */}
      <Modal
        isOpen={Boolean(selectedAppDetail)}
        onClose={() => setSelectedAppDetail(null)}
        title="Detail & Peninjauan Pelamar"
        size="lg"
      >
        {selectedAppDetail && (() => {
          const app = selectedAppDetail.application as { id: string; application_number: string; current_status: ApplicationStatus };
          const prof = selectedAppDetail.applicantProfile as { full_name?: string; student_id_number?: string; study_program?: string } | null;
          const docs = (selectedAppDetail.documents || []) as { id: string; document_label: string; file_name: string; file_path: string }[];
          const answers = (selectedAppDetail.answers || []) as { id: string; question_id: string; answer_text: string | null }[];
          const questions = (selectedAppDetail.questions || []) as { id: string; question_text: string }[];
          const appStages = (selectedAppDetail.stages || []) as RecruitmentStageRow[];
          const reviews = (selectedAppDetail.reviews || []) as { id: string; internal_notes: string; score: number | null; created_at: string }[];
          const qMap = new Map(questions.map((q) => [q.id, q.question_text]));

          return (
            <div className="space-y-5 text-xs">
              <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200">
                <p className="text-sm font-extrabold text-neutral-900">{prof?.full_name || 'Pelamar'}</p>
                <p className="text-neutral-600">
                  {app.application_number} • NRP: {prof?.student_id_number || '-'} • {prof?.study_program || '-'}
                </p>
              </div>

              {/* Answers & Private Docs */}
              <div className="space-y-2">
                <p className="font-bold text-neutral-800">Jawaban & Dokumen Privat</p>
                {answers.map((a) => (
                  <div key={a.id} className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200">
                    <p className="font-semibold text-neutral-600">{qMap.get(a.question_id) || 'Pertanyaan'}</p>
                    <p className="text-neutral-900 mt-0.5">{a.answer_text || '-'}</p>
                  </div>
                ))}
                {docs.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() =>
                      startTransition(async () => {
                        const res = await getApplicationDocumentSignedUrlAction(organization.id, d.file_path);
                        if (res.url) window.open(res.url, '_blank', 'noopener,noreferrer');
                      })
                    }
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-50 text-blue-700 font-semibold mr-2 cursor-pointer"
                  >
                    <FileText className="size-3.5" /> {d.document_label}: {d.file_name}
                  </button>
                ))}
              </div>

              {/* Status Transition */}
              <div className="p-4 rounded-2xl border border-neutral-200 space-y-2.5">
                <p className="font-bold text-neutral-800">Ubah Status Lamaran (Tercatat di Riwayat)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={nextAppStatus}
                    onChange={(e) => setNextAppStatus(e.target.value as ApplicationStatus)}
                    className="px-3 py-2 rounded-xl border border-neutral-300 bg-white"
                  >
                    {Object.entries(APPLICATION_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                  <input
                    value={publicExplanation}
                    onChange={(e) => setPublicExplanation(e.target.value)}
                    placeholder="Pesan untuk pelamar (opsional)"
                    className="px-3 py-2 rounded-xl border border-neutral-300"
                  />
                </div>
                <PrimaryButton
                  variant="brand"
                  size="sm"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      const res = await transitionApplicationStatusAction(
                        organization.id,
                        app.id,
                        nextAppStatus,
                        publicExplanation
                      );
                      setFeedback({
                        type: res.error ? 'error' : 'success',
                        text: res.error || res.message || 'Status diperbarui.',
                      });
                      if (res.success) openApplicant(app.id);
                    })
                  }
                >
                  <CheckCircle2 className="size-3.5" /> Simpan Status Baru
                </PrimaryButton>
              </div>

              {/* Stage Progress & Schedule */}
              {appStages.length > 0 && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    startTransition(async () => {
                      const res = await upsertStageProgressAction(fd);
                      setFeedback({
                        type: res.error ? 'error' : 'success',
                        text: res.error || res.message || 'Tahap diperbarui.',
                      });
                    });
                  }}
                  className="p-4 rounded-2xl border border-neutral-200 space-y-2.5"
                >
                  <input type="hidden" name="organizationId" value={organization.id} />
                  <input type="hidden" name="applicationId" value={app.id} />
                  <p className="font-bold text-neutral-800">Jadwal & Progres Tahap Seleksi</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select name="stageId" className="px-3 py-2 rounded-xl border border-neutral-300 bg-white">
                      {appStages.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                    <select name="status" className="px-3 py-2 rounded-xl border border-neutral-300 bg-white">
                      <option value="in_progress">Berlangsung</option>
                      <option value="passed">Lolos</option>
                      <option value="failed">Tidak Lolos</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input name="scheduleAt" type="datetime-local" className="px-3 py-2 rounded-xl border border-neutral-300" />
                    <input name="locationOrLink" placeholder="Lokasi / Link Meeting" className="px-3 py-2 rounded-xl border border-neutral-300" />
                  </div>
                  <input name="applicantMessage" placeholder="Pesan untuk pelamar" className="w-full px-3 py-2 rounded-xl border border-neutral-300" />
                  <SecondaryButton type="submit" size="sm" disabled={isPending}>
                    Simpan Progres Tahap
                  </SecondaryButton>
                </form>
              )}

              {/* Internal Reviewer Notes */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const form = e.currentTarget;
                  startTransition(async () => {
                    const res = await addInternalReviewAction(fd);
                    if (res.success) {
                      form.reset();
                      openApplicant(app.id);
                    }
                  });
                }}
                className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2"
              >
                <input type="hidden" name="organizationId" value={organization.id} />
                <input type="hidden" name="applicationId" value={app.id} />
                <p className="font-bold text-amber-900">Catatan Reviewer Internal (Privat — Tidak Terlihat Pelamar)</p>
                <textarea
                  name="internalNotes"
                  required
                  rows={2}
                  placeholder="Tulis catatan evaluasi internal..."
                  className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white"
                />
                <div className="flex gap-2">
                  <input name="score" type="number" step="0.5" placeholder="Skor (0-100)" className="px-3 py-1.5 rounded-xl border border-amber-300 bg-white w-32" />
                  <SecondaryButton type="submit" size="sm" disabled={isPending}>Simpan Catatan Internal</SecondaryButton>
                </div>
                {reviews.map((r) => (
                  <p key={r.id} className="text-[11px] text-amber-950 pt-1">
                    • {r.internal_notes} {r.score !== null ? `(Skor: ${r.score})` : ''}
                  </p>
                ))}
              </form>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

