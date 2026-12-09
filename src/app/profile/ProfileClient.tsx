'use client';

import React, { useState, useActionState, useTransition } from 'react';
import Link from 'next/link';
import {
  updateProfileAction,
  requestStudentVerificationAction,
} from '@/lib/actions/profile';
import { studentSignOutAction } from '@/lib/actions/auth';
import {
  acceptOrganizationInvitationAction,
  declineOrganizationInvitationAction,
} from '@/lib/actions/organization-members';
import type { OrganizationInvitationRow } from '@/types/organization';
import type { StudentProfile, ProfileVerificationStatus } from '@/types/identity';
import { PageContainer } from '@/components/layout/PageContainer';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { Badge } from '@/components/ui/Badge';
import {
  User,
  Mail,
  IdCard,
  GraduationCap,
  Building2,
  Calendar,
  ShieldCheck,
  Clock,
  AlertCircle,
  CheckCircle2,
  Settings,
  LogOut,
  Users,
  Image as ImageIcon,
} from 'lucide-react';

interface ProfileClientProps {
  initialProfile: StudentProfile;
  initialError?: string;
  pendingInvitations?: (OrganizationInvitationRow & {
    organization_name?: string;
    organization_slug?: string;
  })[];
}

const VERIFICATION_BADGE: Record<
  ProfileVerificationStatus,
  { label: string; variant: 'green' | 'yellow' | 'red' | 'brand' }
> = {
  verified: { label: 'Terverifikasi', variant: 'green' },
  pending: { label: 'Menunggu Peninjauan', variant: 'yellow' },
  rejected: { label: 'Perlu Perbaikan', variant: 'red' },
  unverified: { label: 'Belum Terverifikasi', variant: 'brand' },
};

export function ProfileClient({
  initialProfile,
  initialError,
  pendingInvitations = [],
}: ProfileClientProps) {
  const [state, formAction, isPending] = useActionState(updateProfileAction, null);
  const [isRequestingVerification, startVerificationTransition] = useTransition();
  const [verificationFeedback, setVerificationFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [fullName, setFullName] = useState(initialProfile.fullName);
  const [studentIdNumber, setStudentIdNumber] = useState(initialProfile.studentIdNumber);
  const [studyProgram, setStudyProgram] = useState(initialProfile.studyProgram);
  const [facultyOrDepartment, setFacultyOrDepartment] = useState(
    initialProfile.facultyOrDepartment
  );
  const [enrollmentYear, setEnrollmentYear] = useState(
    initialProfile.enrollmentYear ? String(initialProfile.enrollmentYear) : ''
  );
  const [avatarUrl, setAvatarUrl] = useState(initialProfile.avatarUrl);
  const [verificationStatus, setVerificationStatus] = useState<ProfileVerificationStatus>(
    initialProfile.verificationStatus
  );

  const badgeMeta = VERIFICATION_BADGE[verificationStatus];
  const initials = (fullName || initialProfile.email || 'M')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const handleRequestVerification = () => {
    setVerificationFeedback(null);
    startVerificationTransition(async () => {
      const res = await requestStudentVerificationAction();
      if (res.error) {
        setVerificationFeedback({ type: 'error', text: res.error });
      } else if (res.success) {
        setVerificationStatus('pending');
        setVerificationFeedback({
          type: 'success',
          text: res.message || 'Pengajuan verifikasi berhasil dikirim.',
        });
      }
    });
  };

  return (
    <PageContainer>
      <div className="max-w-4xl mx-auto my-6 space-y-6">
        {/* Header / Profile Overview Card */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4 sm:gap-5">
            {avatarUrl ? (
              <div className="size-16 sm:size-20 rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-100 shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={avatarUrl}
                  alt={fullName || 'Foto Profil'}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div className="size-16 sm:size-20 rounded-2xl bg-blue-600 text-white font-extrabold text-xl sm:text-2xl grid place-items-center shrink-0 shadow-sm">
                {initials}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-900 tracking-tight">
                  {fullName || 'Profil Mahasiswa'}
                </h1>
                <Badge variant={badgeMeta.variant} size="sm">
                  {badgeMeta.label}
                </Badge>
                {initialProfile.globalRole === 'platform_admin' && (
                  <Badge variant="purple" size="sm">
                    Platform Admin
                  </Badge>
                )}
              </div>
              <p className="text-xs sm:text-sm text-neutral-600 flex items-center gap-1.5">
                <Mail className="size-3.5 text-neutral-400" />
                {initialProfile.email}
                {initialProfile.emailVerified ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="size-3" /> Email Terverifikasi
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                    <Clock className="size-3" /> Email Belum Terverifikasi
                  </span>
                )}
              </p>
              {studentIdNumber && (
                <p className="text-xs text-neutral-500 font-mono">
                  NRP / NIM: {studentIdNumber}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link href="/settings">
              <SecondaryButton size="sm" className="inline-flex items-center gap-1.5">
                <Settings className="size-4" />
                Pengaturan Akun
              </SecondaryButton>
            </Link>
            <form action={studentSignOutAction}>
              <SecondaryButton
                type="submit"
                size="sm"
                className="inline-flex items-center gap-1.5 text-rose-700 border-rose-200 hover:bg-rose-50"
              >
                <LogOut className="size-4" />
                Keluar
              </SecondaryButton>
            </form>
          </div>
        </section>

        {(initialError || state?.error) && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2.5"
          >
            <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
            <p>{state?.error || initialError}</p>
          </div>
        )}

        {state?.success && (
          <div
            role="status"
            className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2.5"
          >
            <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
            <p>{state.message}</p>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Edit Profile Form */}
          <section className="lg:col-span-2 bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-sm space-y-5">
            <div>
              <h2 className="text-lg font-bold text-neutral-900">Edit Profil Mahasiswa</h2>
              <p className="text-xs text-neutral-500 mt-1">
                Perbarui data akademik Anda. Informasi sensitif mahasiswa tidak ditampilkan ke publik.
              </p>
            </div>

            <form action={formAction} className="space-y-4">
              <div>
                <label
                  htmlFor="profile-full-name"
                  className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5"
                >
                  Nama Lengkap *
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
                    <User className="size-4" />
                  </div>
                  <input
                    id="profile-full-name"
                    name="fullName"
                    type="text"
                    required
                    minLength={2}
                    maxLength={150}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="profile-student-id"
                    className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5"
                  >
                    NRP / NIM
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
                      <IdCard className="size-4" />
                    </div>
                    <input
                      id="profile-student-id"
                      name="studentIdNumber"
                      type="text"
                      maxLength={40}
                      value={studentIdNumber}
                      onChange={(e) => setStudentIdNumber(e.target.value)}
                      placeholder="Contoh: 5031221001"
                      className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="profile-enrollment-year"
                    className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5"
                  >
                    Tahun Masuk
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
                      <Calendar className="size-4" />
                    </div>
                    <input
                      id="profile-enrollment-year"
                      name="enrollmentYear"
                      type="number"
                      min={1990}
                      max={2100}
                      value={enrollmentYear}
                      onChange={(e) => setEnrollmentYear(e.target.value)}
                      placeholder="2024"
                      className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="profile-study-program"
                    className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5"
                  >
                    Program Studi
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
                      <GraduationCap className="size-4" />
                    </div>
                    <input
                      id="profile-study-program"
                      name="studyProgram"
                      type="text"
                      maxLength={120}
                      value={studyProgram}
                      onChange={(e) => setStudyProgram(e.target.value)}
                      placeholder="S1 Manajemen Bisnis"
                      className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="profile-faculty"
                    className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5"
                  >
                    Fakultas / Departemen
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
                      <Building2 className="size-4" />
                    </div>
                    <input
                      id="profile-faculty"
                      name="facultyOrDepartment"
                      type="text"
                      maxLength={150}
                      value={facultyOrDepartment}
                      onChange={(e) => setFacultyOrDepartment(e.target.value)}
                      placeholder="FDKBD / Manajemen Bisnis"
                      className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-avatar-url"
                  className="block text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5"
                >
                  URL Foto Profil (Opsional)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
                    <ImageIcon className="size-4" />
                  </div>
                  <input
                    id="profile-avatar-url"
                    name="avatarUrl"
                    type="url"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-neutral-300 bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition"
                  />
                </div>
              </div>

              <div className="pt-2">
                <PrimaryButton
                  type="submit"
                  variant="brand"
                  size="md"
                  disabled={isPending}
                >
                  {isPending ? 'Menyimpan Perubahan...' : 'Simpan Profil'}
                </PrimaryButton>
              </div>
            </form>
          </section>

          {/* Right Column: Verification & Organization Memberships */}
          <div className="space-y-6">
            <section className="bg-white rounded-3xl p-6 border border-neutral-200/90 shadow-sm space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-5 text-blue-600" />
                <h2 className="text-base font-bold text-neutral-900">Status Verifikasi</h2>
              </div>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Status verifikasi mahasiswa tidak dapat disetujui secara mandiri melalui email saja dan diverifikasi secara terpisah oleh administrator atau SSO institusi.
              </p>

              {verificationFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs border ${
                    verificationFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {verificationFeedback.text}
                </div>
              )}

              {(verificationStatus === 'unverified' || verificationStatus === 'rejected') && (
                <SecondaryButton
                  type="button"
                  size="sm"
                  disabled={isRequestingVerification}
                  onClick={handleRequestVerification}
                  className="w-full justify-center"
                >
                  {isRequestingVerification
                    ? 'Mengirim Pengajuan...'
                    : 'Ajukan Verifikasi Mahasiswa'}
                </SecondaryButton>
              )}
            </section>

            <section className="bg-white rounded-3xl p-6 border border-neutral-200/90 shadow-sm space-y-4">
              <div className="flex items-center gap-2">
                <Users className="size-5 text-blue-600" />
                <h2 className="text-base font-bold text-neutral-900">Keanggotaan Organisasi</h2>
              </div>

              {initialProfile.organizationMemberships.length === 0 ? (
                <p className="text-xs text-neutral-500 leading-relaxed">
                  Anda belum tergabung dalam organisasi apa pun. Peran organisasi ditetapkan oleh administrator organisasi terkait dan terpisah di setiap organisasi.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {initialProfile.organizationMemberships.map((m) => (
                    <li key={m.organizationId}>
                      <Link
                        href={`/organization/${m.organizationId}/dashboard`}
                        className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 hover:border-blue-400 flex items-center justify-between gap-2 transition"
                      >
                        <span className="text-xs font-semibold text-blue-700 truncate">
                          Buka Dashboard Organisasi →
                        </span>
                        <Badge variant="brand" size="sm">
                          {m.role}
                        </Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}

              {pendingInvitations.length > 0 && (
                <div className="pt-3 border-t border-neutral-100 space-y-2.5">
                  <p className="text-xs font-bold text-neutral-700">
                    Undangan Organisasi ({pendingInvitations.length})
                  </p>
                  {pendingInvitations.map((inv) => (
                    <div
                      key={inv.id}
                      className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2 text-xs"
                    >
                      <p className="font-bold text-neutral-900">
                        {inv.organization_name || inv.organization_id}
                      </p>
                      <p className="text-neutral-600">Peran ditawarkan: {inv.role}</p>
                      <div className="flex gap-2">
                        <PrimaryButton
                          type="button"
                          size="sm"
                          variant="brand"
                          onClick={async () => {
                            const res = await acceptOrganizationInvitationAction(inv.token_hash);
                            setVerificationFeedback({
                              type: res.error ? 'error' : 'success',
                              text: res.error || res.message || 'Undangan diterima.',
                            });
                          }}
                        >
                          Terima
                        </PrimaryButton>
                        <SecondaryButton
                          type="button"
                          size="sm"
                          onClick={async () => {
                            const res = await declineOrganizationInvitationAction(inv.token_hash);
                            setVerificationFeedback({
                              type: res.error ? 'error' : 'success',
                              text: res.error || res.message || 'Undangan ditolak.',
                            });
                          }}
                        >
                          Tolak
                        </SecondaryButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 flex flex-wrap gap-2">
                <Link href="/organisasi/daftar" className="flex-1">
                  <SecondaryButton type="button" size="sm" className="w-full justify-center">
                    Daftarkan Organisasi
                  </SecondaryButton>
                </Link>
                <Link href="/organisasi" className="flex-1">
                  <SecondaryButton type="button" size="sm" className="w-full justify-center">
                    Direktori
                  </SecondaryButton>
                </Link>
              </div>
              <div className="pt-1 flex flex-wrap gap-2">
                <Link href="/dashboard/aplikasi" className="flex-1">
                  <SecondaryButton type="button" size="sm" className="w-full justify-center">
                    Lamaran Saya
                  </SecondaryButton>
                </Link>
                <Link href="/dashboard/pembelajaran" className="flex-1">
                  <SecondaryButton type="button" size="sm" className="w-full justify-center">
                    Pembelajaran Saya
                  </SecondaryButton>
                </Link>
              </div>
            </section>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}

