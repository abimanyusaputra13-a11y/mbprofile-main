'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { submitApplicationAction } from '@/lib/actions/applications';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { Badge } from '@/components/ui/Badge';
import type { PublicRecruitmentDetail } from '@/types/recruitment';
import { CheckCircle2, AlertCircle, Upload, ArrowRight, ArrowLeft } from 'lucide-react';

export function ApplyWizardClient({ detail }: { detail: PublicRecruitmentDetail }) {
  const { period, organization, positions, questions } = detail;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedPositionId, setSelectedPositionId] = useState(positions[0]?.id || '');
  const [eligibleConfirmed, setEligibleConfirmed] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [generalDoc, setGeneralDoc] = useState<File | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [submittedAppId, setSubmittedAppId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const selectedPosition = positions.find((p) => p.id === selectedPositionId);

  const handleSubmit = () => {
    setError(null);
    const fd = new FormData();
    fd.set('periodId', period.id);
    fd.set('positionId', selectedPositionId);
    if (generalDoc) fd.set('generalDocument', generalDoc);

    for (const q of questions) {
      if (q.question_type === 'file_upload') {
        const f = files[q.id];
        if (f) fd.set(`file_${q.id}`, f);
      } else if (q.question_type === 'multiple_choice') {
        const arr = (answers[q.id] as string[] | undefined) || [];
        for (const val of arr) fd.append(`q_${q.id}`, val);
      } else {
        fd.set(`q_${q.id}`, String(answers[q.id] || ''));
      }
    }

    startTransition(async () => {
      const res = await submitApplicationAction(fd);
      if (res.error) {
        setError(res.error);
      } else if (res.applicationId) {
        setSubmittedAppId(res.applicationId);
      }
    });
  };

  if (submittedAppId) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-3xl p-8 border border-emerald-200 shadow-lg text-center space-y-5">
        <div className="size-16 rounded-2xl bg-emerald-100 text-emerald-700 grid place-items-center mx-auto">
          <CheckCircle2 className="size-9" />
        </div>
        <div className="space-y-2">
          <Badge variant="green" size="sm">
            Lamaran Terkirim
          </Badge>
          <h2 className="text-2xl font-extrabold text-neutral-900">
            Pendaftaran Berhasil Dikirim!
          </h2>
          <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
            Lamaran Anda untuk posisi <strong>{selectedPosition?.title}</strong> di{' '}
            <strong>{organization.name}</strong> telah tersimpan. Anda dapat memantau setiap tahapan seleksi secara transparan di dashboard lamaran Anda.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link href={`/dashboard/aplikasi/${submittedAppId}`}>
            <PrimaryButton variant="brand">Pantau Status Lamaran</PrimaryButton>
          </Link>
          <Link href="/dashboard/aplikasi">
            <SecondaryButton>Lihat Semua Lamaran</SecondaryButton>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-lg space-y-6">
      {/* Progress Indicator */}
      <div className="flex items-center justify-between gap-2 pb-4 border-b border-neutral-100 text-xs font-bold">
        {[
          { num: 1, label: '1. Pilih Posisi & Syarat' },
          { num: 2, label: '2. Formulir & Berkas' },
          { num: 3, label: '3. Tinjau & Kirim' },
        ].map((s) => (
          <div
            key={s.num}
            className={`px-3 py-1.5 rounded-xl ${
              step === s.num
                ? 'bg-blue-600 text-white'
                : step > s.num
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-neutral-100 text-neutral-500'
            }`}
          >
            {s.label}
          </div>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2.5"
        >
          <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1: Position & Eligibility */}
      {step === 1 && (
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-extrabold text-neutral-900">Pilih Posisi yang Dilamar</h2>
            <p className="text-xs text-neutral-500 mt-1">
              {period.allow_multiple_positions
                ? 'Anda dapat mendaftar pada lebih dari satu posisi secara terpisah.'
                : 'Periode ini hanya mengizinkan satu pendaftaran aktif.'}
            </p>
          </div>

          <div className="space-y-3">
            {positions.map((pos) => (
              <label
                key={pos.id}
                className={`block p-4 rounded-2xl border cursor-pointer transition ${
                  selectedPositionId === pos.id
                    ? 'border-blue-600 bg-blue-50/50'
                    : 'border-neutral-200 hover:border-neutral-300'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="position"
                    checked={selectedPositionId === pos.id}
                    onChange={() => setSelectedPositionId(pos.id)}
                    className="mt-1"
                  />
                  <div className="space-y-1 text-xs">
                    <p className="text-sm font-bold text-neutral-900">{pos.title}</p>
                    {pos.description && <p className="text-neutral-600">{pos.description}</p>}
                    {pos.requirements && (
                      <p className="text-neutral-500">
                        <strong>Persyaratan:</strong> {pos.requirements}
                      </p>
                    )}
                  </div>
                </div>
              </label>
            ))}
          </div>

          <label className="flex items-start gap-2.5 p-4 rounded-2xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-700 cursor-pointer">
            <input
              type="checkbox"
              checked={eligibleConfirmed}
              onChange={(e) => setEligibleConfirmed(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              Saya telah membaca seluruh persyaratan posisi di atas dan menyatakan bahwa data yang akan saya berikan adalah benar.
            </span>
          </label>

          <div className="flex justify-end">
            <PrimaryButton
              variant="brand"
              disabled={!selectedPositionId || !eligibleConfirmed}
              onClick={() => setStep(2)}
            >
              Lanjut ke Formulir <ArrowRight className="size-4" />
            </PrimaryButton>
          </div>
        </div>
      )}

      {/* STEP 2: Questions & Documents */}
      {step === 2 && (
        <div className="space-y-5">
          <h2 className="text-lg font-extrabold text-neutral-900">Formulir & Dokumen Pendaftaran</h2>

          {questions.map((q) => (
            <div key={q.id} className="space-y-1.5">
              <label className="block text-xs font-bold text-neutral-700">
                {q.question_text} {q.is_required && <span className="text-rose-600">*</span>}
              </label>

              {q.question_type === 'short_text' && (
                <input
                  type="text"
                  value={String(answers[q.id] || '')}
                  onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300"
                />
              )}

              {q.question_type === 'long_text' && (
                <textarea
                  rows={3}
                  value={String(answers[q.id] || '')}
                  onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300"
                />
              )}

              {q.question_type === 'date' && (
                <input
                  type="date"
                  value={String(answers[q.id] || '')}
                  onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                  className="px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300"
                />
              )}

              {q.question_type === 'single_choice' && (
                <div className="space-y-1.5">
                  {(q.options || []).map((opt) => (
                    <label key={opt} className="flex items-center gap-2 text-xs text-neutral-700">
                      <input
                        type="radio"
                        name={`q_${q.id}`}
                        checked={answers[q.id] === opt}
                        onChange={() => setAnswers({ ...answers, [q.id]: opt })}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              )}

              {q.question_type === 'multiple_choice' && (
                <div className="space-y-1.5">
                  {(q.options || []).map((opt) => {
                    const current = (answers[q.id] as string[] | undefined) || [];
                    const checked = current.includes(opt);
                    return (
                      <label key={opt} className="flex items-center gap-2 text-xs text-neutral-700">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...current, opt]
                              : current.filter((v) => v !== opt);
                            setAnswers({ ...answers, [q.id]: next });
                          }}
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              {q.question_type === 'file_upload' && (
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => setFiles({ ...files, [q.id]: e.target.files?.[0] || null })}
                  className="block w-full text-xs text-neutral-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700"
                />
              )}
            </div>
          ))}

          <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-neutral-800">
              <Upload className="size-4 text-blue-600" />
              <span>CV / Portofolio Pendukung (Opsional, Privat, Maks. 10 MB)</span>
            </div>
            <input
              type="file"
              accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp"
              onChange={(e) => setGeneralDoc(e.target.files?.[0] || null)}
              className="block w-full text-xs text-neutral-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700"
            />
            {generalDoc && (
              <p className="text-[11px] text-emerald-700 font-semibold">
                Berkas siap diunggah: {generalDoc.name}
              </p>
            )}
          </div>

          <div className="flex justify-between">
            <SecondaryButton onClick={() => setStep(1)}>
              <ArrowLeft className="size-4" /> Kembali
            </SecondaryButton>
            <PrimaryButton variant="brand" onClick={() => setStep(3)}>
              Tinjau Lamaran <ArrowRight className="size-4" />
            </PrimaryButton>
          </div>
        </div>
      )}

      {/* STEP 3: Review & Submit */}
      {step === 3 && (
        <div className="space-y-5">
          <h2 className="text-lg font-extrabold text-neutral-900">Tinjau Sebelum Mengirim</h2>

          <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-2 text-xs">
            <p>
              <strong>Organisasi:</strong> {organization.name}
            </p>
            <p>
              <strong>Rekrutmen:</strong> {period.title}
            </p>
            <p>
              <strong>Posisi Dipilih:</strong> {selectedPosition?.title}
            </p>
            {generalDoc && (
              <p>
                <strong>Dokumen Pendukung:</strong> {generalDoc.name}
              </p>
            )}
          </div>

          <div className="flex justify-between">
            <SecondaryButton onClick={() => setStep(2)} disabled={isPending}>
              <ArrowLeft className="size-4" /> Ubah Jawaban
            </SecondaryButton>
            <PrimaryButton variant="brand" onClick={handleSubmit} disabled={isPending}>
              {isPending ? 'Mengirim Lamaran...' : 'Kirim Lamaran Sekarang'}
            </PrimaryButton>
          </div>
        </div>
      )}
    </div>
  );
}

