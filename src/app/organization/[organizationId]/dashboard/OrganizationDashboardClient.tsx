'use client';

import React, { useState, useActionState, useTransition } from 'react';
import Link from 'next/link';
import {
  updateOrganizationProfileAction,
  uploadOrganizationMediaAction,
  upsertDivisionAction,
  deleteDivisionAction,
  upsertActivityAction,
  deleteActivityAction,
} from '@/lib/actions/organizations';
import {
  createOrganizationInvitationAction,
  revokeOrganizationInvitationAction,
  updateMemberRoleAction,
  removeOrganizationMemberAction,
  transferOrganizationOwnershipAction,
} from '@/lib/actions/organization-members';
import { ORGANIZATION_ROLES, type OrganizationRole } from '@/lib/auth/roles';
import { getOrganizationRoleLabel } from '@/lib/organizations/helpers';
import { Badge } from '@/components/ui/Badge';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { Modal } from '@/components/ui/Modal';
import {
  ORGANIZATION_CATEGORIES,
  ORGANIZATION_TYPES,
  type OrganizationActivityRow,
  type OrganizationDivisionRow,
  type OrganizationInvitationRow,
  type OrganizationMemberWithProfile,
  type OrganizationRow,
} from '@/types/organization';
import {
  LayoutDashboard,
  Building2,
  Users,
  Layers,
  Award,
  Briefcase,
  BookOpen,
  ExternalLink,
  CheckCircle2,
  Clock,
  XCircle,
  Upload,
  Trash2,
  Crown,
  UserPlus,
  AlertCircle,
} from 'lucide-react';

type DashboardTab =
  | 'overview'
  | 'profile'
  | 'members'
  | 'divisions'
  | 'activities'
  | 'recruitment'
  | 'learning';

interface OrganizationDashboardClientProps {
  organization: OrganizationRow;
  divisions: OrganizationDivisionRow[];
  activities: OrganizationActivityRow[];
  members: OrganizationMemberWithProfile[];
  invitations: OrganizationInvitationRow[];
  auditLogs: Record<string, unknown>[];
  userRole: string | null;
}

export function OrganizationDashboardClient({
  organization,
  divisions,
  activities,
  members,
  invitations,
  auditLogs,
  userRole,
}: OrganizationDashboardClientProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const [logoUrl, setLogoUrl] = useState(organization.logo_url || '');
  const [coverUrl, setCoverUrl] = useState(organization.cover_image_url || '');

  const [profileState, profileFormAction, isProfilePending] = useActionState(
    updateOrganizationProfileAction,
    null
  );
  const [inviteState, inviteFormAction, isInvitePending] = useActionState(
    createOrganizationInvitationAction,
    null
  );

  // Confirmation modal state for destructive actions
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const canManageOrg = userRole === 'owner' || userRole === 'administrator' || userRole === 'platform_admin';
  const isOwnerOrAdmin = userRole === 'owner' || userRole === 'platform_admin';

  const navItems: { id: DashboardTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="size-4" /> },
    { id: 'profile', label: 'Profil Organisasi', icon: <Building2 className="size-4" /> },
    { id: 'members', label: 'Anggota & Peran', icon: <Users className="size-4" /> },
    { id: 'divisions', label: 'Divisi', icon: <Layers className="size-4" /> },
    { id: 'activities', label: 'Kegiatan & Prestasi', icon: <Award className="size-4" /> },
    { id: 'recruitment', label: 'Rekrutmen', icon: <Briefcase className="size-4" /> },
    { id: 'learning', label: 'Pembelajaran', icon: <BookOpen className="size-4" /> },
  ];

  const handleMediaUpload = (kind: 'logo' | 'cover', file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.set('organizationId', organization.id);
    fd.set('kind', kind);
    fd.set('file', file);

    startTransition(async () => {
      const res = await uploadOrganizationMediaAction(fd);
      if (res.error) {
        setFeedback({ type: 'error', text: res.error });
      } else if (res.url) {
        if (kind === 'logo') setLogoUrl(res.url);
        else setCoverUrl(res.url);
        setFeedback({
          type: 'success',
          text: `${kind === 'logo' ? 'Logo' : 'Gambar sampul'} berhasil diperbarui.`,
        });
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Organization Banner */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-neutral-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="size-14 rounded-2xl bg-blue-50 border border-blue-100 overflow-hidden grid place-items-center shrink-0">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt={organization.name} className="w-full h-full object-cover" />
            ) : (
              <Building2 className="size-7 text-blue-600" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold text-neutral-900">
                {organization.name}
              </h1>
              {organization.verification_status === 'verified' ? (
                <Badge variant="green" size="sm">
                  <CheckCircle2 className="size-3 mr-1" />
                  Terverifikasi
                </Badge>
              ) : organization.verification_status === 'rejected' ? (
                <Badge variant="red" size="sm">
                  <XCircle className="size-3 mr-1" />
                  Ditolak
                </Badge>
              ) : (
                <Badge variant="yellow" size="sm">
                  <Clock className="size-3 mr-1" />
                  Menunggu Verifikasi
                </Badge>
              )}
            </div>
            <p className="text-xs text-neutral-500 mt-0.5">
              Peran Anda: <strong className="text-neutral-800">{getOrganizationRoleLabel(userRole || 'member')}</strong> •{' '}
              {organization.category}
            </p>
          </div>
        </div>

        {organization.verification_status === 'verified' &&
          organization.publication_status === 'published' && (
            <Link href={`/organisasi/${organization.slug}`} target="_blank">
              <SecondaryButton size="sm">
                <ExternalLink className="size-3.5" />
                Lihat Profil Publik
              </SecondaryButton>
            </Link>
          )}
      </div>

      {feedback && (
        <div
          role="status"
          className={`p-4 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 bg-white rounded-3xl p-3 border border-neutral-200/90 shadow-xs flex lg:flex-col gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Main Panel */}
        <main className="lg:col-span-9 space-y-6">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white rounded-3xl p-5 border border-neutral-200/90">
                  <p className="text-xs font-semibold text-neutral-500">Anggota Aktif</p>
                  <p className="text-2xl font-extrabold text-neutral-900 mt-1">{members.length}</p>
                </div>
                <div className="bg-white rounded-3xl p-5 border border-neutral-200/90">
                  <p className="text-xs font-semibold text-neutral-500">Divisi</p>
                  <p className="text-2xl font-extrabold text-neutral-900 mt-1">{divisions.length}</p>
                </div>
                <div className="bg-white rounded-3xl p-5 border border-neutral-200/90">
                  <p className="text-xs font-semibold text-neutral-500">Kegiatan & Prestasi</p>
                  <p className="text-2xl font-extrabold text-neutral-900 mt-1">{activities.length}</p>
                </div>
              </div>

              <div className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-3">
                <h2 className="text-base font-extrabold text-neutral-900">Status Verifikasi & Publikasi</h2>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Status Verifikasi: <strong>{organization.verification_status}</strong> • Status Publikasi:{' '}
                  <strong>{organization.publication_status}</strong>.
                  {organization.verification_status !== 'verified' &&
                    ' Hanya organisasi terverifikasi yang dapat tampil di direktori publik serta menerbitkan rekrutmen dan kursus.'}
                </p>
              </div>

              <div className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-3">
                <h2 className="text-base font-extrabold text-neutral-900">Riwayat Aktivitas Terbaru</h2>
                {auditLogs.length === 0 ? (
                  <p className="text-xs text-neutral-500">Belum ada catatan aktivitas.</p>
                ) : (
                  <div className="divide-y divide-neutral-100 text-xs">
                    {auditLogs.slice(0, 8).map((log, i) => (
                      <div key={String(log.id || i)} className="py-2.5 flex items-center justify-between gap-3">
                        <span className="font-semibold text-neutral-800">{String(log.action)}</span>
                        <span className="text-neutral-400 font-mono">
                          {new Date(String(log.created_at)).toLocaleString('id-ID')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ORGANIZATION PROFILE */}
          {activeTab === 'profile' && (
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 space-y-6">
              <h2 className="text-lg font-extrabold text-neutral-900">Pengaturan Profil Organisasi</h2>

              {/* Media Upload */}
              {canManageOrg && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-neutral-50 border border-neutral-200">
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-neutral-700">Logo Organisasi (Max 5 MB)</p>
                    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-neutral-300 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 cursor-pointer">
                      <Upload className="size-3.5 text-blue-600" />
                      <span>Unggah Logo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        disabled={isPending}
                        onChange={(e) => handleMediaUpload('logo', e.target.files?.[0])}
                      />
                    </label>
                  </div>
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-neutral-700">Gambar Sampul (Max 5 MB)</p>
                    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-neutral-300 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 cursor-pointer">
                      <Upload className="size-3.5 text-blue-600" />
                      <span>Unggah Sampul</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        disabled={isPending}
                        onChange={(e) => handleMediaUpload('cover', e.target.files?.[0])}
                      />
                    </label>
                    {coverUrl && (
                      <p className="text-[11px] text-emerald-700 truncate">Sampul aktif tersimpan</p>
                    )}
                  </div>
                </div>
              )}

              {profileState?.error && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-center gap-2">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{profileState.error}</span>
                </div>
              )}
              {profileState?.success && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
                  <CheckCircle2 className="size-4 shrink-0" />
                  <span>{profileState.message}</span>
                </div>
              )}

              <form action={profileFormAction} className="space-y-4">
                <input type="hidden" name="organizationId" value={organization.id} />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-neutral-600 mb-1">Nama Organisasi</label>
                    <input
                      name="name"
                      required
                      disabled={!canManageOrg}
                      defaultValue={organization.name}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 disabled:bg-neutral-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-neutral-600 mb-1">Status Publikasi</label>
                    <select
                      name="publicationStatus"
                      disabled={!canManageOrg}
                      defaultValue={organization.publication_status}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white disabled:bg-neutral-100"
                    >
                      <option value="published">Dipublikasikan (Tampil di Direktori)</option>
                      <option value="draft">Draft (Tersembunyi)</option>
                      <option value="archived">Diarsipkan</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-neutral-600 mb-1">Kategori</label>
                    <select
                      name="category"
                      disabled={!canManageOrg}
                      defaultValue={organization.category}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white"
                    >
                      {ORGANIZATION_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-neutral-600 mb-1">Tipe</label>
                    <select
                      name="organizationType"
                      disabled={!canManageOrg}
                      defaultValue={organization.organization_type}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white"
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
                  <label className="block text-xs font-bold text-neutral-600 mb-1">Deskripsi Singkat</label>
                  <input
                    name="shortDescription"
                    required
                    disabled={!canManageOrg}
                    defaultValue={organization.short_description}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-600 mb-1">Deskripsi Lengkap</label>
                  <textarea
                    name="fullDescription"
                    rows={4}
                    disabled={!canManageOrg}
                    defaultValue={organization.full_description}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-neutral-600 mb-1">Visi</label>
                    <textarea
                      name="vision"
                      rows={3}
                      disabled={!canManageOrg}
                      defaultValue={organization.vision || ''}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-neutral-600 mb-1">Misi</label>
                    <textarea
                      name="mission"
                      rows={3}
                      disabled={!canManageOrg}
                      defaultValue={organization.mission || ''}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-neutral-600 mb-1">Email Kontak</label>
                    <input
                      name="contactEmail"
                      type="email"
                      disabled={!canManageOrg}
                      defaultValue={organization.contact_email || ''}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-neutral-600 mb-1">Instagram URL</label>
                    <input
                      name="instagramUrl"
                      type="url"
                      disabled={!canManageOrg}
                      defaultValue={organization.instagram_url || ''}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-neutral-600 mb-1">Website URL</label>
                    <input
                      name="websiteUrl"
                      type="url"
                      disabled={!canManageOrg}
                      defaultValue={organization.website_url || ''}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300"
                    />
                  </div>
                </div>

                {canManageOrg && (
                  <div className="flex justify-end gap-3 pt-2">
                    <PrimaryButton type="submit" variant="brand" disabled={isProfilePending}>
                      {isProfilePending ? 'Menyimpan...' : 'Simpan Perubahan'}
                    </PrimaryButton>
                  </div>
                )}
              </form>
            </div>
          )}

          {/* TAB 3: MEMBERS & INVITATIONS */}
          {activeTab === 'members' && (
            <div className="space-y-6">
              {canManageOrg && (
                <div className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-4">
                  <h2 className="text-base font-extrabold text-neutral-900 flex items-center gap-2">
                    <UserPlus className="size-4 text-blue-600" />
                    <span>Undang Anggota Baru</span>
                  </h2>

                  {inviteState?.error && (
                    <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 p-3 rounded-xl">
                      {inviteState.error}
                    </p>
                  )}
                  {inviteState?.success && (
                    <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 p-3 rounded-xl">
                      {inviteState.message}
                    </p>
                  )}

                  <form action={inviteFormAction} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <input type="hidden" name="organizationId" value={organization.id} />
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-bold text-neutral-600 mb-1">Email Mahasiswa</label>
                      <input
                        name="email"
                        type="email"
                        required
                        placeholder="mahasiswa@its.ac.id"
                        className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-bold text-neutral-600 mb-1">Peran</label>
                      <select
                        name="role"
                        defaultValue="member"
                        className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 bg-white"
                      >
                        {ORGANIZATION_ROLES.filter((r) => isOwnerOrAdmin || r !== 'owner').map((r) => (
                          <option key={r} value={r}>
                            {getOrganizationRoleLabel(r)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <PrimaryButton
                        type="submit"
                        variant="brand"
                        size="sm"
                        disabled={isInvitePending}
                        className="w-full justify-center"
                      >
                        {isInvitePending ? 'Mengirim...' : 'Kirim Undangan'}
                      </PrimaryButton>
                    </div>
                  </form>
                </div>
              )}

              {/* Active Member List */}
              <div className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-4">
                <h2 className="text-base font-extrabold text-neutral-900">
                  Daftar Anggota ({members.length})
                </h2>

                <div className="divide-y divide-neutral-100">
                  {members.map((m) => (
                    <div
                      key={m.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-neutral-900">
                          {m.profile?.full_name || 'Anggota Terdaftar'}
                        </p>
                        <p className="text-[11px] text-neutral-500">
                          {m.profile?.student_id_number ? `NRP ${m.profile.student_id_number} • ` : ''}
                          {m.profile?.study_program || 'Mahasiswa'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canManageOrg ? (
                          <select
                            aria-label="Ubah peran anggota"
                            defaultValue={m.role}
                            disabled={isPending || (m.role === 'owner' && !isOwnerOrAdmin)}
                            onChange={(e) => {
                              const nextRole = e.target.value as OrganizationRole;
                              startTransition(async () => {
                                const res = await updateMemberRoleAction(
                                  organization.id,
                                  m.id,
                                  nextRole
                                );
                                setFeedback({
                                  type: res.error ? 'error' : 'success',
                                  text: res.error || res.message || 'Peran diperbarui.',
                                });
                              });
                            }}
                            className="px-2.5 py-1.5 text-xs rounded-xl border border-neutral-300 bg-white"
                          >
                            {ORGANIZATION_ROLES.filter((r) => isOwnerOrAdmin || r !== 'owner').map(
                              (r) => (
                                <option key={r} value={r}>
                                  {getOrganizationRoleLabel(r)}
                                </option>
                              )
                            )}
                          </select>
                        ) : (
                          <Badge variant="brand" size="sm">
                            {getOrganizationRoleLabel(m.role)}
                          </Badge>
                        )}

                        {isOwnerOrAdmin && m.role !== 'owner' && (
                          <SecondaryButton
                            size="sm"
                            onClick={() =>
                              setConfirmAction({
                                title: 'Transfer Kepemilikan Organisasi',
                                description: `Jadikan ${m.profile?.full_name || 'anggota ini'} sebagai Owner baru? Peran Anda akan menjadi Administrator.`,
                                confirmLabel: 'Ya, Transfer Kepemilikan',
                                onConfirm: async () => {
                                  const res = await transferOrganizationOwnershipAction(
                                    organization.id,
                                    m.id
                                  );
                                  setFeedback({
                                    type: res.error ? 'error' : 'success',
                                    text: res.error || res.message || 'Kepemilikan ditransfer.',
                                  });
                                },
                              })
                            }
                          >
                            <Crown className="size-3.5 text-amber-500" />
                            Jadikan Owner
                          </SecondaryButton>
                        )}

                        {canManageOrg && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: 'Hapus Anggota',
                                description: `Keluarkan ${m.profile?.full_name || 'anggota ini'} dari organisasi?`,
                                confirmLabel: 'Hapus Anggota',
                                onConfirm: async () => {
                                  const res = await removeOrganizationMemberAction(
                                    organization.id,
                                    m.id
                                  );
                                  setFeedback({
                                    type: res.error ? 'error' : 'success',
                                    text: res.error || res.message || 'Anggota dihapus.',
                                  });
                                },
                              })
                            }
                            className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="Hapus anggota"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Pending Invitations */}
              {canManageOrg && invitations.length > 0 && (
                <div className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-3">
                  <h3 className="text-sm font-extrabold text-neutral-900">Riwayat Undangan</h3>
                  <div className="divide-y divide-neutral-100 text-xs">
                    {invitations.map((inv) => (
                      <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div>
                          <span className="font-bold text-neutral-800">{inv.invited_email}</span>
                          <span className="text-neutral-500 ml-2">
                            ({getOrganizationRoleLabel(inv.role)}) • {inv.status}
                          </span>
                        </div>
                        {inv.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() =>
                              startTransition(async () => {
                                const res = await revokeOrganizationInvitationAction(
                                  organization.id,
                                  inv.id
                                );
                                setFeedback({
                                  type: res.error ? 'error' : 'success',
                                  text: res.error || res.message || 'Undangan dicabut.',
                                });
                              })
                            }
                            className="text-rose-600 font-semibold hover:underline cursor-pointer"
                          >
                            Cabut
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: DIVISIONS */}
          {activeTab === 'divisions' && (
            <div className="space-y-6">
              {canManageOrg && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    const form = e.currentTarget;
                    startTransition(async () => {
                      const res = await upsertDivisionAction(fd);
                      setFeedback({
                        type: res.error ? 'error' : 'success',
                        text: res.error || res.message || 'Divisi disimpan.',
                      });
                      if (res.success) form.reset();
                    });
                  }}
                  className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-4"
                >
                  <input type="hidden" name="organizationId" value={organization.id} />
                  <h2 className="text-base font-extrabold text-neutral-900">Tambah Divisi Baru</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      name="name"
                      required
                      placeholder="Nama Divisi (mis. PSDM)"
                      className="px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-neutral-300"
                    />
                    <input
                      name="leadName"
                      placeholder="Nama Kepala Divisi (opsional)"
                      className="px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-neutral-300"
                    />
                  </div>
                  <textarea
                    name="description"
                    rows={2}
                    placeholder="Deskripsi singkat tugas & fokus divisi..."
                    className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-neutral-300"
                  />
                  <PrimaryButton type="submit" variant="brand" size="sm" disabled={isPending}>
                    Simpan Divisi
                  </PrimaryButton>
                </form>
              )}

              <div className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-3">
                <h2 className="text-base font-extrabold text-neutral-900">
                  Daftar Divisi ({divisions.length})
                </h2>
                {divisions.length === 0 ? (
                  <p className="text-xs text-neutral-500">Belum ada divisi terdaftar.</p>
                ) : (
                  <div className="space-y-3">
                    {divisions.map((div) => (
                      <div
                        key={div.id}
                        className="p-4 rounded-2xl border border-neutral-200 bg-neutral-50/70 flex items-start justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-bold text-neutral-900">{div.name}</p>
                          {div.lead_name && (
                            <p className="text-[11px] text-blue-700 font-semibold">
                              Kepala: {div.lead_name}
                            </p>
                          )}
                          {div.description && (
                            <p className="text-xs text-neutral-600 mt-1">{div.description}</p>
                          )}
                        </div>
                        {canManageOrg && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: 'Hapus Divisi',
                                description: `Hapus divisi "${div.name}" dari profil organisasi?`,
                                confirmLabel: 'Hapus Divisi',
                                onConfirm: async () => {
                                  const res = await deleteDivisionAction(organization.id, div.id);
                                  setFeedback({
                                    type: res.error ? 'error' : 'success',
                                    text: res.error || res.message || 'Divisi dihapus.',
                                  });
                                },
                              })
                            }
                            className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: ACTIVITIES */}
          {activeTab === 'activities' && (
            <div className="space-y-6">
              {canManageOrg && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    const form = e.currentTarget;
                    startTransition(async () => {
                      const res = await upsertActivityAction(fd);
                      setFeedback({
                        type: res.error ? 'error' : 'success',
                        text: res.error || res.message || 'Kegiatan disimpan.',
                      });
                      if (res.success) form.reset();
                    });
                  }}
                  className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-4"
                >
                  <input type="hidden" name="organizationId" value={organization.id} />
                  <h2 className="text-base font-extrabold text-neutral-900">
                    Tambah Kegiatan atau Prestasi
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      name="title"
                      required
                      placeholder="Judul kegiatan / prestasi"
                      className="sm:col-span-2 px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-neutral-300"
                    />
                    <select
                      name="activityType"
                      defaultValue="activity"
                      className="px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white"
                    >
                      <option value="activity">Kegiatan</option>
                      <option value="achievement">Prestasi</option>
                      <option value="event">Event</option>
                      <option value="program">Program Kerja</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      name="activityDate"
                      type="date"
                      className="px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-neutral-300"
                    />
                    <input
                      name="location"
                      placeholder="Lokasi (opsional)"
                      className="px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-neutral-300"
                    />
                  </div>
                  <textarea
                    name="description"
                    rows={2}
                    placeholder="Deskripsi singkat..."
                    className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-neutral-300"
                  />
                  <PrimaryButton type="submit" variant="brand" size="sm" disabled={isPending}>
                    Simpan Kegiatan
                  </PrimaryButton>
                </form>
              )}

              <div className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-3">
                <h2 className="text-base font-extrabold text-neutral-900">
                  Kegiatan & Prestasi ({activities.length})
                </h2>
                {activities.length === 0 ? (
                  <p className="text-xs text-neutral-500">Belum ada kegiatan atau prestasi.</p>
                ) : (
                  <div className="space-y-3">
                    {activities.map((act) => (
                      <div
                        key={act.id}
                        className="p-4 rounded-2xl border border-neutral-200 bg-neutral-50/70 flex items-start justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-bold text-neutral-900">{act.title}</p>
                          <p className="text-[11px] text-neutral-500">
                            {act.activity_type} {act.activity_date ? `• ${act.activity_date}` : ''}
                          </p>
                          {act.description && (
                            <p className="text-xs text-neutral-600 mt-1">{act.description}</p>
                          )}
                        </div>
                        {canManageOrg && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: 'Hapus Kegiatan',
                                description: `Hapus "${act.title}"?`,
                                confirmLabel: 'Hapus',
                                onConfirm: async () => {
                                  const res = await deleteActivityAction(organization.id, act.id);
                                  setFeedback({
                                    type: res.error ? 'error' : 'success',
                                    text: res.error || res.message || 'Kegiatan dihapus.',
                                  });
                                },
                              })
                            }
                            className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: RECRUITMENT */}
          {activeTab === 'recruitment' && (
            <div className="bg-white rounded-3xl p-8 border border-neutral-200/90 text-center space-y-4">
              <Briefcase className="size-10 text-blue-600 mx-auto" />
              <h2 className="text-lg font-extrabold text-neutral-900">
                Manajemen Rekrutmen Organisasi
              </h2>
              <p className="text-xs sm:text-sm text-neutral-600 max-w-md mx-auto">
                {organization.verification_status === 'verified'
                  ? 'Buat periode open recruitment, atur posisi dan tahap seleksi, serta tinjau lamaran mahasiswa.'
                  : 'Hanya organisasi berstatus Terverifikasi yang dapat menerbitkan lowongan rekrutmen.'}
              </p>
              <Link href={`/organization/${organization.id}/recruitment`}>
                <PrimaryButton variant="brand">Buka Panel Rekrutmen →</PrimaryButton>
              </Link>
            </div>
          )}

          {/* TAB 7: LEARNING */}
          {activeTab === 'learning' && (
            <div className="bg-white rounded-3xl p-8 border border-neutral-200/90 text-center space-y-4">
              <BookOpen className="size-10 text-blue-600 mx-auto" />
              <h2 className="text-lg font-extrabold text-neutral-900">
                Learning Center Organisasi
              </h2>
              <p className="text-xs sm:text-sm text-neutral-600 max-w-md mx-auto">
                {organization.verification_status === 'verified'
                  ? 'Buat kursus video gratis, susun bab materi, dan pantau jumlah peserta yang terdaftar.'
                  : 'Hanya organisasi berstatus Terverifikasi yang dapat menerbitkan kursus pembelajaran.'}
              </p>
              <Link href={`/organization/${organization.id}/learning`}>
                <PrimaryButton variant="brand">Buka Panel Learning →</PrimaryButton>
              </Link>
            </div>
          )}
        </main>
      </div>

      {/* Destructive Action Confirmation Modal */}
      <Modal
        isOpen={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={confirmAction?.title || 'Konfirmasi'}
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
            {confirmAction?.description}
          </p>
          <div className="flex justify-end gap-2">
            <SecondaryButton size="sm" onClick={() => setConfirmAction(null)}>
              Batal
            </SecondaryButton>
            <PrimaryButton
              variant="brand"
              size="sm"
              disabled={isPending}
              onClick={() => {
                if (!confirmAction) return;
                const fn = confirmAction.onConfirm;
                setConfirmAction(null);
                startTransition(async () => {
                  await fn();
                });
              }}
            >
              {confirmAction?.confirmLabel || 'Konfirmasi'}
            </PrimaryButton>
          </div>
        </div>
      </Modal>
    </div>
  );
}
