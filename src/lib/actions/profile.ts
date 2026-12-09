'use server';

import { revalidatePath } from 'next/cache';
import { getAuthContext, requireAuthenticatedUser } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/server';
import { logServerError, toSafeErrorMessage } from '@/lib/errors';
import {
  isSafeHttpOrRelativeUrl,
  validateNumberRange,
  validateStringField,
} from '@/lib/validation';
import type { ProfileRow, StudentProfile } from '@/types/identity';

export interface ProfileActionState {
  success?: boolean;
  error?: string;
  message?: string;
}

/**
 * Loads the authenticated user's profile, combining auth.users identity
 * with public.profiles academic details and active organization memberships.
 * Automatically initializes an unverified profile row if missing.
 */
export async function getCurrentUserProfile(): Promise<{
  data: StudentProfile | null;
  error?: string;
}> {
  const { context, supabase } = await getAuthContext();

  if (!supabase || !context.isAuthenticated || !context.user) {
    return { data: null, error: 'Silakan masuk terlebih dahulu.' };
  }

  const user = context.user;
  const meta = (user.user_metadata || {}) as Record<string, unknown>;

  const { data: initialProfileRow, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  let profileRow = initialProfileRow;

  if (error) {
    logServerError('getCurrentUserProfile:select', error, { userId: user.id });
    return { data: null, error: toSafeErrorMessage(error, 'Gagal memuat profil pengguna.') };
  }

  if (!profileRow) {
    const initialFullName =
      typeof meta.full_name === 'string' && meta.full_name.trim()
        ? meta.full_name.trim()
        : (user.email?.split('@')[0] || 'Mahasiswa');
    const initialStudentId =
      typeof meta.student_id_number === 'string' && meta.student_id_number.trim()
        ? meta.student_id_number.trim()
        : null;
    const initialProgram =
      typeof meta.study_program === 'string' && meta.study_program.trim()
        ? meta.study_program.trim()
        : null;
    const initialYear =
      typeof meta.enrollment_year === 'number' ? meta.enrollment_year : null;

    const { data: inserted, error: insertErr } = await supabase
      .from('profiles')
      .insert({
        id: user.id,
        full_name: initialFullName,
        student_id_number: initialStudentId,
        study_program: initialProgram,
        enrollment_year: initialYear,
        verification_status: 'unverified',
        account_status: 'active',
      })
      .select('*')
      .single();

    if (insertErr) {
      logServerError('getCurrentUserProfile:autoCreate', insertErr, { userId: user.id });
    } else {
      profileRow = inserted;
    }
  }

  const row = profileRow as ProfileRow | null;

  return {
    data: {
      id: user.id,
      email: user.email || '',
      emailVerified: Boolean(user.email_confirmed_at),
      emailConfirmedAt: user.email_confirmed_at || null,
      fullName:
        row?.full_name ||
        (typeof meta.full_name === 'string' ? meta.full_name : '') ||
        '',
      studentIdNumber: row?.student_id_number || '',
      avatarUrl: row?.avatar_url || '',
      studyProgram: row?.study_program || '',
      facultyOrDepartment: row?.faculty_or_department || '',
      enrollmentYear: row?.enrollment_year ?? null,
      verificationStatus: row?.verification_status || 'unverified',
      accountStatus: row?.account_status || context.accountStatus,
      verifiedAt: row?.verified_at || null,
      globalRole: context.globalRole || 'student',
      organizationMemberships: context.organizationMemberships,
      createdAt: row?.created_at || null,
      updatedAt: row?.updated_at || null,
    },
  };
}

/**
 * Updates editable fields on the authenticated user's own profile.
 * Never allows self-modification of global role, verification_status, or account_status.
 */
export async function updateProfileAction(
  prevState: ProfileActionState | null,
  formData: FormData
): Promise<ProfileActionState> {
  void prevState;

  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) {
    return { error: auth.error };
  }
  if (!auth.context.user) {
    return { error: 'Autentikasi diperlukan.' };
  }

  const fullNameCheck = validateStringField(formData.get('fullName'), 'Nama lengkap', {
    minLength: 2,
    maxLength: 150,
  });
  if (!fullNameCheck.valid) return { error: fullNameCheck.error };

  const studentIdCheck = validateStringField(
    formData.get('studentIdNumber'),
    'NRP / NIM',
    { required: false, minLength: 4, maxLength: 40 }
  );
  if (!studentIdCheck.valid) return { error: studentIdCheck.error };

  const studyProgramCheck = validateStringField(
    formData.get('studyProgram'),
    'Program Studi',
    { required: false, maxLength: 120 }
  );
  if (!studyProgramCheck.valid) return { error: studyProgramCheck.error };

  const facultyCheck = validateStringField(
    formData.get('facultyOrDepartment'),
    'Fakultas / Departemen',
    { required: false, maxLength: 150 }
  );
  if (!facultyCheck.valid) return { error: facultyCheck.error };

  const enrollmentYearCheck = validateNumberRange(
    formData.get('enrollmentYear'),
    'Tahun Masuk',
    { min: 1990, max: 2100, integer: true, required: false }
  );
  if (!enrollmentYearCheck.valid) return { error: enrollmentYearCheck.error };

  const avatarUrl = typeof formData.get('avatarUrl') === 'string'
    ? (formData.get('avatarUrl') as string).trim()
    : '';
  if (avatarUrl && !isSafeHttpOrRelativeUrl(avatarUrl)) {
    return { error: 'URL foto profil tidak valid.' };
  }

  const { error } = await auth.supabase
    .from('profiles')
    .update({
      full_name: fullNameCheck.value,
      student_id_number: studentIdCheck.value || null,
      study_program: studyProgramCheck.value || null,
      faculty_or_department: facultyCheck.value || null,
      enrollment_year: enrollmentYearCheck.value,
      avatar_url: avatarUrl || null,
    })
    .eq('id', auth.context.user.id);

  if (error) {
    logServerError('updateProfileAction', error, { userId: auth.context.user.id });
    if (error.code === '23505') {
      return { error: 'NRP / NIM tersebut sudah terdaftar pada akun lain.' };
    }
    return { error: toSafeErrorMessage(error, 'Gagal menyimpan perubahan profil.') };
  }

  revalidatePath('/profile');
  revalidatePath('/settings');
  return {
    success: true,
    message: 'Profil Anda berhasil diperbarui.',
  };
}

/**
 * Transitions the user's verification_status from 'unverified'/'rejected' to 'pending'.
 * Requires verified email + complete full_name and student_id_number.
 * Never self-approves to 'verified'.
 */
export async function requestStudentVerificationAction(): Promise<ProfileActionState> {
  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) {
    return { error: auth.error };
  }
  if (!auth.context.user) {
    return { error: 'Autentikasi diperlukan.' };
  }

  const user = auth.context.user;
  if (!user.email_confirmed_at) {
    return {
      error: 'Harap verifikasi alamat email Anda terlebih dahulu sebelum mengajukan verifikasi mahasiswa.',
    };
  }

  const { data: profile, error: fetchErr } = await auth.supabase
    .from('profiles')
    .select('full_name, student_id_number, verification_status')
    .eq('id', user.id)
    .maybeSingle();

  if (fetchErr || !profile) {
    return { error: 'Lengkapi dan simpan profil Anda terlebih dahulu.' };
  }

  if (!profile.full_name?.trim() || !profile.student_id_number?.trim()) {
    return {
      error: 'Nama lengkap dan NRP / NIM wajib diisi sebelum mengajukan verifikasi.',
    };
  }

  if (profile.verification_status === 'verified') {
    return { success: true, message: 'Akun Anda sudah terverifikasi.' };
  }

  if (profile.verification_status === 'pending') {
    return { success: true, message: 'Pengajuan verifikasi Anda sedang menunggu peninjauan.' };
  }

  const adminClient = createAdminClient();
  if (!adminClient) {
    return { error: 'Layanan peninjauan verifikasi belum tersedia pada server.' };
  }

  const { error: updateErr } = await adminClient
    .from('profiles')
    .update({ verification_status: 'pending' })
    .eq('id', user.id);

  if (updateErr) {
    logServerError('requestStudentVerificationAction', updateErr, { userId: user.id });
    return { error: toSafeErrorMessage(updateErr, 'Gagal mengajukan verifikasi akun.') };
  }

  revalidatePath('/profile');
  return {
    success: true,
    message: 'Pengajuan verifikasi status mahasiswa telah dikirim dan menunggu peninjauan.',
  };
}
