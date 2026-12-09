'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import {
  approveOrganizationAction,
  rejectOrganizationAction,
  getVerificationDocumentSignedUrlAction,
} from '@/lib/actions/organizations';
import { getOrganizationTypeLabel } from '@/lib/organizations/helpers';
import { Badge } from '@/components/ui/Badge';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { Modal } from '@/components/ui/Modal';
import type { OrganizationRow, OrganizationVerificationRow } from '@/types/organization';
import {
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  ExternalLink,
  Building2,
} from 'lucide-react';

interface AdminOrganizationsClientProps {
  organizations: OrganizationRow[];
  verifications: OrganizationVerificationRow[];
}

export function AdminOrganizationsClient({
  organizations,
  verifications,
}: AdminOrganizationsClientProps) {
  const [filter, setFilter] = useState<'pending' | 'all' | 'verified' | 'rejected'>('pending');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [rejectTarget, setRejectTarget] = useState<OrganizationRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [isPending, startTransition] = useTransition();

  const verificationsByOrg = new Map<string, OrganizationVerificationRow[]>();
  for (const v of verifications) {
    const arr = verificationsByOrg.get(v.organization_id) || [];
    arr.push(v);
    verificationsByOrg.set(v.organization_id, arr);
  }

  const filtered = organizations.filter((o) =>
    filter === 'all' ? true : o.verification_status === filter
  );

  const counts = {
    pending: organizations.filter((o) => o.verification_status === 'pending').length,
    verified: organizations.filter((o) => o.verification_status === 'verified').length,
    rejected: organizations.filter((o) => o.verification_status === 'rejected').length,
    all: organizations.length,
  };

  const handleOpenDoc = (path: string) => {
    startTransition(async () => {
      const res = await getVerificationDocumentSignedUrlAction(path);
      if (res.error) {
        setFeedback({ type: 'error', text: res.error });
      } else if (res.url) {
        window.open(res.url, '_blank', 'noopener,noreferrer');
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-neutral-900">
            Verifikasi Organisasi Kampus
          </h1>
          <p className="text-xs sm:text-sm text-neutral-500 mt-1">
            Tinjau pengajuan organisasi baru, periksa dokumen pendukung privat, dan setujui atau tolak dengan alasan.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-neutral-200">
          {(
            [
              { id: 'pending', label: `Menunggu (${counts.pending})` },
              { id: 'verified', label: `Terverifikasi (${counts.verified})` },
              { id: 'rejected', label: `Ditolak (${counts.rejected})` },
              { id: 'all', label: `Semua (${counts.all})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filter === t.id
                  ? 'bg-blue-600 text-white'
                  : 'text-neutral-600 hover:bg-neutral-100'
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
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-bold underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 border border-neutral-200 text-center text-xs text-neutral-500">
          Tidak ada organisasi pada filter ini.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((org) => {
            const history = verificationsByOrg.get(org.id) || [];
            const latestVer = history[0];
            return (
              <div
                key={org.id}
                className="bg-white rounded-3xl p-6 border border-neutral-200/90 shadow-xs space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Building2 className="size-4 text-blue-600" />
                      <h2 className="text-base font-extrabold text-neutral-900">{org.name}</h2>
                      {org.verification_status === 'verified' ? (
                        <Badge variant="green" size="sm">
                          <CheckCircle2 className="size-3 mr-1" />
                          Terverifikasi
                        </Badge>
                      ) : org.verification_status === 'rejected' ? (
                        <Badge variant="red" size="sm">
                          <XCircle className="size-3 mr-1" />
                          Ditolak
                        </Badge>
                      ) : (
                        <Badge variant="yellow" size="sm">
                          <Clock className="size-3 mr-1" />
                          Menunggu Review
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-neutral-500">
                      {org.category} • {getOrganizationTypeLabel(org.organization_type)} • {org.campus}
                    </p>
                    <p className="text-xs text-neutral-700 leading-relaxed max-w-3xl">
                      {org.short_description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {latestVer?.supporting_document_path && (
                      <SecondaryButton
                        size="sm"
                        disabled={isPending}
                        onClick={() => handleOpenDoc(latestVer.supporting_document_path!)}
                      >
                        <FileText className="size-3.5" />
                        Lihat Dokumen
                      </SecondaryButton>
                    )}

                    {org.verification_status !== 'verified' && (
                      <PrimaryButton
                        variant="brand"
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await approveOrganizationAction(org.id);
                            setFeedback({
                              type: res.error ? 'error' : 'success',
                              text: res.error || res.message || 'Disetujui.',
                            });
                          })
                        }
                      >
                        <CheckCircle2 className="size-3.5" />
                        Setujui
                      </PrimaryButton>
                    )}

                    {org.verification_status !== 'rejected' && (
                      <SecondaryButton
                        size="sm"
                        disabled={isPending}
                        onClick={() => {
                          setRejectTarget(org);
                          setRejectReason('');
                        }}
                      >
                        <XCircle className="size-3.5 text-rose-600" />
                        Tolak
                      </SecondaryButton>
                    )}

                    <Link href={`/organization/${org.id}/dashboard`}>
                      <SecondaryButton size="sm">
                        <ExternalLink className="size-3.5" />
                        Dashboard
                      </SecondaryButton>
                    </Link>
                  </div>
                </div>

                {/* Details & Verification History */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-neutral-100 text-xs">
                  <div className="space-y-1 text-neutral-600">
                    <p>
                      <strong>Email Kontak:</strong> {org.contact_email || '-'}
                    </p>
                    <p>
                      <strong>Website / IG:</strong> {org.website_url || org.instagram_url || '-'}
                    </p>
                    {latestVer?.supporting_notes && (
                      <p>
                        <strong>Catatan Pengaju:</strong> {latestVer.supporting_notes}
                      </p>
                    )}
                    {org.rejection_reason && (
                      <p className="text-rose-700">
                        <strong>Alasan Penolakan:</strong> {org.rejection_reason}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <p className="font-bold text-neutral-700">Riwayat Verifikasi ({history.length})</p>
                    {history.length === 0 ? (
                      <p className="text-neutral-400">Belum ada riwayat.</p>
                    ) : (
                      history.slice(0, 3).map((h) => (
                        <p key={h.id} className="text-neutral-500">
                          • {h.status} — {new Date(h.created_at).toLocaleString('id-ID')}
                          {h.rejection_reason ? ` (${h.rejection_reason})` : ''}
                        </p>
                      ))
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reject Modal */}
      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Tolak Pengajuan: ${rejectTarget?.name || ''}`}
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-xs text-neutral-600">
            Berikan alasan penolakan yang jelas agar pengaju dapat melakukan revisi dan mengajukan ulang.
          </p>
          <textarea
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Contoh: Dokumen SK kepengurusan belum terlampir atau tidak terbaca."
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
                const targetId = rejectTarget.id;
                const reason = rejectReason;
                setRejectTarget(null);
                startTransition(async () => {
                  const res = await rejectOrganizationAction(targetId, reason);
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
