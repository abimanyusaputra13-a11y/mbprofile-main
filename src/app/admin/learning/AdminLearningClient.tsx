'use client';

import React, { useState, useTransition } from 'react';
import { moderateLearningCourseAction } from '@/lib/actions/learning';
import { COURSE_STATUS_LABELS, type LearningCourseRow } from '@/types/learning';
import { Badge } from '@/components/ui/Badge';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { Modal } from '@/components/ui/Modal';
import { CheckCircle2, XCircle, BookOpen } from 'lucide-react';

type AdminCourseItem = LearningCourseRow & {
  organizations?: { name?: string; verification_status?: string } | null;
};

export function AdminLearningClient({ courses }: { courses: AdminCourseItem[] }) {
  const [filter, setFilter] = useState<'pending_review' | 'all' | 'published' | 'rejected'>(
    'pending_review'
  );
  const [rejectTarget, setRejectTarget] = useState<AdminCourseItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const filtered = courses.filter((c) =>
    filter === 'all' ? true : c.publication_status === filter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-neutral-900">
            Moderasi Kursus Learning Center
          </h1>
          <p className="text-xs sm:text-sm text-neutral-500 mt-1">
            Tinjau pengajuan kursus gratis dari organisasi sebelum dipublikasikan ke katalog mahasiswa.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-neutral-200">
          {(
            [
              { id: 'pending_review', label: 'Menunggu Moderasi' },
              { id: 'published', label: 'Dipublikasikan' },
              { id: 'rejected', label: 'Ditolak' },
              { id: 'all', label: 'Semua' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filter === t.id ? 'bg-blue-600 text-white' : 'text-neutral-600 hover:bg-neutral-100'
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

      {filtered.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 border border-neutral-200 text-center text-xs text-neutral-500">
          Tidak ada kursus pada filter ini.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((c) => (
            <div
              key={c.id}
              className="bg-white rounded-3xl p-6 border border-neutral-200/90 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <BookOpen className="size-4 text-blue-600" />
                  <h2 className="text-base font-extrabold text-neutral-900">{c.title}</h2>
                  <Badge variant={c.publication_status === 'published' ? 'green' : 'yellow'} size="sm">
                    {COURSE_STATUS_LABELS[c.publication_status]}
                  </Badge>
                </div>
                <p className="text-xs text-neutral-500">
                  Organisasi: <strong>{c.organizations?.name || '-'}</strong> • Durasi: {c.estimated_duration}
                </p>
                <p className="text-xs text-neutral-700">{c.short_description}</p>
                {c.rejection_reason && (
                  <p className="text-xs text-rose-700">Alasan penolakan: {c.rejection_reason}</p>
                )}
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                {c.publication_status !== 'published' && (
                  <PrimaryButton
                    variant="brand"
                    size="sm"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await moderateLearningCourseAction(c.id, 'published');
                        setFeedback({
                          type: res.error ? 'error' : 'success',
                          text: res.error || res.message || 'Disetujui.',
                        });
                      })
                    }
                  >
                    <CheckCircle2 className="size-3.5" /> Setujui & Publikasikan
                  </PrimaryButton>
                )}
                {c.publication_status !== 'rejected' && (
                  <SecondaryButton
                    size="sm"
                    disabled={isPending}
                    onClick={() => {
                      setRejectTarget(c);
                      setRejectReason('');
                    }}
                  >
                    <XCircle className="size-3.5 text-rose-600" /> Tolak
                  </SecondaryButton>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Tolak Kursus: ${rejectTarget?.title || ''}`}
        size="sm"
      >
        <div className="space-y-4">
          <textarea
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Berikan alasan penolakan (min. 5 karakter)..."
            className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300"
          />
          <div className="flex justify-end gap-2">
            <SecondaryButton size="sm" onClick={() => setRejectTarget(null)}>
              Batal
            </SecondaryButton>
            <PrimaryButton
              variant="brand"
              size="sm"
              disabled={isPending || rejectReason.trim().length < 5}
              onClick={() => {
                if (!rejectTarget) return;
                const id = rejectTarget.id;
                const reason = rejectReason;
                setRejectTarget(null);
                startTransition(async () => {
                  const res = await moderateLearningCourseAction(id, 'rejected', reason);
                  setFeedback({
                    type: res.error ? 'error' : 'success',
                    text: res.error || res.message || 'Ditolak.',
                  });
                });
              }}
            >
              Konfirmasi Penolakan
            </PrimaryButton>
          </div>
        </div>
      </Modal>
    </div>
  );
}

