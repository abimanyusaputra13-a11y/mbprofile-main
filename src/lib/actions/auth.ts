'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import {
  evaluateInstitutionEmailHint,
  isUserPlatformAdmin,
  requireAuthenticatedUser,
} from '@/lib/auth';
import { logSecurityEvent, logServerError, toSafeErrorMessage } from '@/lib/errors';
import {
  normalizeSafeRedirect,
  validateEmail,
  validateNumberRange,
  validatePasswordStrength,
  validateStringField,
} from '@/lib/validation';

export interface AuthActionState {
  error?: string;
  success?: boolean;
  message?: string;
  requiresEmailVerification?: boolean;
}

async function getRequestOrigin(): Promise<string> {
  const hdrs = await headers();
  const origin = hdrs.get('origin');
  if (origin && /^https?:\/\//i.test(origin)) {
    return origin.replace(/\/+$/, '');
  }
  const host = hdrs.get('x-forwarded-host') || hdrs.get('host');
  const proto = hdrs.get('x-forwarded-proto') || 'http';
  if (host) {
    return `${proto}://${host}`;
  }
  return process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '') || 'http://localhost:3000';
}

/**
 * Sign in admin with Email and Password.
 * Validates inputs, enforces admin_users membership, and prevents open redirects.
 */
export async function signInAction(
  prevState: AuthActionState | null,
  formData: FormData
): Promise<AuthActionState> {
  void prevState;

  const emailCheck = validateStringField(formData.get('email'), 'Email', { maxLength: 254 });
  const password = formData.get('password');
  const safeRedirect = normalizeSafeRedirect(
    formData.get('redirect') as string | null,
    '/admin'
  );

  if (!emailCheck.valid || typeof password !== 'string' || password.length === 0) {
    return { error: 'Harap masukkan email dan kata sandi yang valid.' };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { error: 'Konfigurasi Supabase belum tersedia pada server.' };
  }

  const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
    email: emailCheck.value,
    password,
  });

  if (signInError || !signInData.user) {
    logSecurityEvent('admin_login_failed', { reason: 'invalid_credentials' });
    return { error: 'Gagal masuk: Email atau kata sandi tidak valid.' };
  }

  const adminCheck = await isUserPlatformAdmin(supabase, signInData.user.id);
  if (!adminCheck.isAdmin) {
    logSecurityEvent('admin_login_forbidden', { userId: signInData.user.id });
    try {
      await supabase.auth.signOut();
    } catch (signOutErr) {
      logServerError('signInAction:signOut', signOutErr);
    }
    return { error: 'Akses ditolak: Akun Anda bukan administrator terdaftar.' };
  }

  redirect(safeRedirect);
}

/**
 * Sign out admin action
 */
export async function signOutAction() {
  const supabase = await createClient();
  if (supabase) {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      logServerError('signOutAction', err);
    }
  }
  redirect('/admin/login');
}

/**
 * General / Student Sign-In action.
 * Supports both student and platform_admin accounts; blocks suspended accounts.
 */
export async function studentSignInAction(
  prevState: AuthActionState | null,
  formData: FormData
): Promise<AuthActionState> {
  void prevState;

  const emailCheck = validateEmail(formData.get('email'), 'Email');
  const password = formData.get('password');
  const safeRedirect = normalizeSafeRedirect(
    formData.get('redirect') as string | null,
    '/profile'
  );

  if (!emailCheck.valid) {
    return { error: emailCheck.error };
  }

  if (typeof password !== 'string' || password.length === 0) {
    return { error: 'Kata sandi wajib diisi.' };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { error: 'Konfigurasi layanan autentikasi belum tersedia pada server.' };
  }

  const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
    email: emailCheck.value,
    password,
  });

  if (signInError || !signInData.user) {
    if (signInError?.message?.toLowerCase().includes('email not confirmed')) {
      return {
        error:
          'Email Anda belum diverifikasi. Silakan periksa kotak masuk atau folder spam untuk tautan verifikasi.',
      };
    }
    logSecurityEvent('student_login_failed', { reason: 'invalid_credentials' });
    return { error: 'Gagal masuk: Email atau kata sandi tidak valid.' };
  }

  // Check if account is suspended in public.profiles (fail gracefully if table not yet migrated)
  const { data: profile } = await supabase
    .from('profiles')
    .select('account_status')
    .eq('id', signInData.user.id)
    .maybeSingle();

  if (profile?.account_status === 'suspended') {
    logSecurityEvent('suspended_login_blocked', { userId: signInData.user.id });
    await supabase.auth.signOut().catch(() => {});
    return {
      error: 'Akun Anda sedang dinonaktifkan. Hubungi administrator platform untuk informasi lebih lanjut.',
    };
  }

  redirect(safeRedirect);
}

/**
 * Student Registration action using real Supabase Auth signUp.
 * Supports configurable institution email hints without hard-coding domains,
 * and never treats email domain alone as proof of active student status.
 */
export async function registerAction(
  prevState: AuthActionState | null,
  formData: FormData
): Promise<AuthActionState> {
  void prevState;

  const fullNameCheck = validateStringField(formData.get('fullName'), 'Nama lengkap', {
    minLength: 2,
    maxLength: 150,
  });
  if (!fullNameCheck.valid) return { error: fullNameCheck.error };

  const emailCheck = validateEmail(formData.get('email'), 'Email');
  if (!emailCheck.valid) return { error: emailCheck.error };

  const passwordCheck = validatePasswordStrength(formData.get('password'), 'Kata sandi');
  if (!passwordCheck.valid) return { error: passwordCheck.error };

  const confirmPassword = formData.get('confirmPassword');
  if (confirmPassword !== passwordCheck.value) {
    return { error: 'Konfirmasi kata sandi tidak cocok.' };
  }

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

  const enrollmentYearCheck = validateNumberRange(
    formData.get('enrollmentYear'),
    'Tahun Masuk',
    { min: 1990, max: 2100, integer: true, required: false }
  );
  if (!enrollmentYearCheck.valid) return { error: enrollmentYearCheck.error };

  const supabase = await createClient();
  if (!supabase) {
    return { error: 'Konfigurasi layanan autentikasi belum tersedia pada server.' };
  }

  const origin = await getRequestOrigin();
  const emailHint = evaluateInstitutionEmailHint(emailCheck.value);

  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
    email: emailCheck.value,
    password: passwordCheck.value,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/profile`,
      data: {
        full_name: fullNameCheck.value,
        student_id_number: studentIdCheck.value || null,
        study_program: studyProgramCheck.value || null,
        enrollment_year: enrollmentYearCheck.value,
      },
    },
  });

  if (signUpError) {
    logServerError('registerAction', signUpError);
    if (signUpError.message.toLowerCase().includes('already registered')) {
      return { error: 'Email ini sudah terdaftar. Silakan masuk atau gunakan fitur lupa kata sandi.' };
    }
    return { error: toSafeErrorMessage(signUpError, 'Pendaftaran akun gagal. Silakan coba lagi.') };
  }

  // If session was established immediately (e.g. email confirmation disabled in Supabase),
  // create the initial unverified profile row now.
  if (signUpData.user && signUpData.session) {
    const { error: profileError } = await supabase.from('profiles').upsert(
      {
        id: signUpData.user.id,
        full_name: fullNameCheck.value,
        student_id_number: studentIdCheck.value || null,
        study_program: studyProgramCheck.value || null,
        enrollment_year: enrollmentYearCheck.value,
        verification_status: 'unverified',
        account_status: 'active',
      },
      { onConflict: 'id' }
    );

    if (profileError) {
      logServerError('registerAction:profileUpsert', profileError, { userId: signUpData.user.id });
    }

    redirect('/profile?welcome=1');
  }

  const hintSuffix =
    emailHint.configured && !emailHint.domainMatched
      ? ' Catatan: Anda menggunakan email non-institusi; verifikasi status mahasiswa tetap memerlukan peninjauan terpisah.'
      : '';

  return {
    success: true,
    requiresEmailVerification: true,
    message: `Pendaftaran berhasil! Tautan verifikasi telah dikirim ke ${emailCheck.value}. Silakan verifikasi email Anda sebelum masuk.${hintSuffix}`,
  };
}

/**
 * Initiates Supabase password recovery email.
 * Always returns a generic confirmation to avoid leaking registered emails.
 */
export async function forgotPasswordAction(
  prevState: AuthActionState | null,
  formData: FormData
): Promise<AuthActionState> {
  void prevState;

  const emailCheck = validateEmail(formData.get('email'), 'Email');
  if (!emailCheck.valid) {
    return { error: emailCheck.error };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { error: 'Konfigurasi layanan autentikasi belum tersedia pada server.' };
  }

  const origin = await getRequestOrigin();
  const { error } = await supabase.auth.resetPasswordForEmail(emailCheck.value, {
    redirectTo: `${origin}/auth/callback?next=/settings?reset=1`,
  });

  if (error) {
    logServerError('forgotPasswordAction', error);
  }

  return {
    success: true,
    message:
      'Jika email tersebut terdaftar di sistem kami, tautan pemulihan kata sandi telah dikirim ke kotak masuk Anda.',
  };
}

/**
 * Updates the authenticated user's password (used from /settings and recovery flow).
 */
export async function updatePasswordAction(
  prevState: AuthActionState | null,
  formData: FormData
): Promise<AuthActionState> {
  void prevState;

  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) {
    return { error: auth.error };
  }

  const passwordCheck = validatePasswordStrength(formData.get('newPassword'), 'Kata sandi baru');
  if (!passwordCheck.valid) {
    return { error: passwordCheck.error };
  }

  const confirmPassword = formData.get('confirmPassword');
  if (confirmPassword !== passwordCheck.value) {
    return { error: 'Konfirmasi kata sandi baru tidak cocok.' };
  }

  const { error } = await auth.supabase.auth.updateUser({
    password: passwordCheck.value,
  });

  if (error) {
    logServerError('updatePasswordAction', error, { userId: auth.context.user?.id });
    return { error: toSafeErrorMessage(error, 'Gagal memperbarui kata sandi.') };
  }

  return {
    success: true,
    message: 'Kata sandi akun Anda berhasil diperbarui.',
  };
}

/**
 * General / Student Sign-Out action
 */
export async function studentSignOutAction() {
  const supabase = await createClient();
  if (supabase) {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      logServerError('studentSignOutAction', err);
    }
  }
  redirect('/login');
}
