'use server';

import { revalidatePath } from 'next/cache';
import { requireAuthenticatedUser, requirePermission } from '@/lib/auth';
import { logSecurityEvent, logServerError, toSafeErrorMessage } from '@/lib/errors';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  isValidUuid,
  validateStringField,
} from '@/lib/validation';
import type {
  ApplicationAnswerRow,
  ApplicationDocumentRow,
  ApplicationReviewRow,
  ApplicationStageProgressRow,
  ApplicationStatus,
  ApplicationStatusHistoryRow,
  NotificationRow,
  RecruitmentQuestionRow,
  RecruitmentStageRow,
  StageProgressStatus,
} from '@/types/recruitment';

export interface ApplicationActionResult {
  success?: boolean;
  error?: string;
  message?: string;
  applicationId?: string;
}

const MAX_APP_DOC_BYTES = 10 * 1024 * 1024; // 10 MB
const VALID_APP_STATUSES = new Set<string>([
  'draft',
  'submitted',
  'in_review',
  'shortlisted',
  'interview',
  'accepted',
  'rejected',
  'withdrawn',
]);

// ==============================================================================
// 1. Student Application Submission, Withdrawal & Tracking
// ==============================================================================
export async function submitApplicationAction(formData: FormData): Promise<ApplicationActionResult> {
  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) return { error: auth.error };

  const periodId = String(formData.get('periodId') || '').trim();
  const positionId = String(formData.get('positionId') || '').trim();
  if (!isValidUuid(periodId) || !isValidUuid(positionId)) {
    return { error: 'Periode atau posisi rekrutmen tidak valid.' };
  }

  const userId = auth.context.user!.id;

  // Load questions for validation
  const { data: questions } = await auth.supabase
    .from('recruitment_questions')
    .select('*')
    .eq('recruitment_period_id', periodId)
    .order('sort_order', { ascending: true });

  const answerPayload: { question_id: string; answer_text: string | null; answer_json: unknown }[] = [];
  const filesToUpload: { questionId: string; label: string; file: File }[] = [];

  for (const q of (questions || []) as RecruitmentQuestionRow[]) {
    if (q.question_type === 'file_upload') {
      const file = formData.get(`file_${q.id}`) as File | null;
      if (q.is_required && (!file || file.size === 0)) {
        return { error: `Berkas wajib diunggah untuk: "${q.question_text}".` };
      }
      if (file && file.size > 0) {
        if (file.size > MAX_APP_DOC_BYTES) {
          return { error: `Ukuran berkas "${q.question_text}" maksimal 10 MB.` };
        }
        if (!ALLOWED_DOCUMENT_MIME_TYPES.includes(file.type as (typeof ALLOWED_DOCUMENT_MIME_TYPES)[number])) {
          return { error: `Format berkas "${q.question_text}" tidak didukung.` };
        }
        filesToUpload.push({ questionId: q.id, label: q.question_text, file });
      }
    } else if (q.question_type === 'multiple_choice') {
      const vals = formData.getAll(`q_${q.id}`).map((v) => String(v).trim()).filter(Boolean);
      if (q.is_required && vals.length === 0) {
        return { error: `Pertanyaan wajib diisi: "${q.question_text}".` };
      }
      answerPayload.push({
        question_id: q.id,
        answer_text: vals.join(', '),
        answer_json: vals,
      });
    } else {
      const val = String(formData.get(`q_${q.id}`) || '').trim();
      if (q.is_required && !val) {
        return { error: `Pertanyaan wajib diisi: "${q.question_text}".` };
      }
      answerPayload.push({
        question_id: q.id,
        answer_text: val || null,
        answer_json: null,
      });
    }
  }

  // Optional general CV / supporting document
  const cvFile = formData.get('generalDocument') as File | null;
  if (cvFile && cvFile.size > 0) {
    if (cvFile.size > MAX_APP_DOC_BYTES) {
      return { error: 'Ukuran CV / dokumen pendukung maksimal 10 MB.' };
    }
    if (!ALLOWED_DOCUMENT_MIME_TYPES.includes(cvFile.type as (typeof ALLOWED_DOCUMENT_MIME_TYPES)[number])) {
      return { error: 'Format CV / dokumen pendukung harus PDF, Word, atau gambar.' };
    }
  }

  // Atomic RPC enforces deadline, published status, multiple-position policy, duplicate guard, history, notification
  const { data: appId, error: rpcErr } = await auth.supabase.rpc('submit_recruitment_application', {
    p_period_id: periodId,
    p_position_id: positionId,
    p_answers: answerPayload,
  });

  if (rpcErr || !appId) {
    return {
      error: toSafeErrorMessage(
        rpcErr,
        'Gagal mengirim lamaran. Pastikan pendaftaran masih dibuka dan belum ada lamaran aktif.'
      ),
    };
  }

  const allUploads = [...filesToUpload];
  if (cvFile && cvFile.size > 0) {
    allUploads.push({ questionId: '', label: 'CV / Dokumen Pendukung', file: cvFile });
  }

  for (const item of allUploads) {
    const ext = (item.file.name.split('.').pop() || 'pdf').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
    const path = `${userId}/${appId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const { error: upErr } = await auth.supabase.storage
      .from('recruitment-documents')
      .upload(path, item.file, { contentType: item.file.type, upsert: false });

    if (!upErr) {
      await auth.supabase.from('application_documents').insert({
        application_id: appId,
        question_id: item.questionId && isValidUuid(item.questionId) ? item.questionId : null,
        document_label: item.label,
        file_path: path,
        file_name: item.file.name,
        mime_type: item.file.type,
        file_size_bytes: item.file.size,
        uploaded_by: userId,
      });
    } else {
      logServerError('submitApplicationAction:docUpload', upErr, { appId });
    }
  }

  revalidatePath('/dashboard/aplikasi');
  revalidatePath(`/rekrutmen/${periodId}`);

  return {
    success: true,
    applicationId: String(appId),
    message: 'Lamaran Anda berhasil dikirim!',
  };
}

export async function withdrawApplicationAction(
  applicationId: string
): Promise<ApplicationActionResult> {
  if (!isValidUuid(applicationId)) return { error: 'ID lamaran tidak valid.' };

  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) return { error: auth.error };

  const userId = auth.context.user!.id;
  const { data: app } = await auth.supabase
    .from('applications')
    .select('id, applicant_id, current_status')
    .eq('id', applicationId)
    .maybeSingle();

  if (!app || app.applicant_id !== userId) {
    logSecurityEvent('unauthorized_withdraw_attempt', { applicationId, userId });
    return { error: 'Lamaran tidak ditemukan atau bukan milik Anda.' };
  }

  if (app.current_status === 'accepted' || app.current_status === 'withdrawn') {
    return { error: 'Lamaran dengan status ini tidak dapat dibatalkan.' };
  }

  const { error } = await auth.supabase
    .from('applications')
    .update({ current_status: 'withdrawn' })
    .eq('id', applicationId)
    .eq('applicant_id', userId);

  if (error) return { error: toSafeErrorMessage(error, 'Gagal membatalkan lamaran.') };

  revalidatePath('/dashboard/aplikasi');
  revalidatePath(`/dashboard/aplikasi/${applicationId}`);
  return { success: true, message: 'Lamaran berhasil dibatalkan.' };
}

export async function getMyApplications() {
  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) return { applications: [], error: auth.error };

  const { data, error } = await auth.supabase
    .from('applications')
    .select(
      `
      *,
      recruitment_positions (id, title),
      recruitment_periods (
        id, title, registration_close_at, recruitment_status, results_published_at,
        organizations (id, name, slug, logo_url)
      )
    `
    )
    .eq('applicant_id', auth.context.user!.id)
    .order('created_at', { ascending: false });

  if (error) {
    logServerError('getMyApplications', error);
    return { applications: [], error: 'Gagal memuat daftar lamaran Anda.' };
  }

  return { applications: data || [] };
}

export async function getMyApplicationDetail(applicationId: string) {
  if (!isValidUuid(applicationId)) return { error: 'ID lamaran tidak valid.' };

  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) return { error: auth.error };

  const userId = auth.context.user!.id;

  const { data: app, error } = await auth.supabase
    .from('applications')
    .select(
      `
      *,
      recruitment_positions (*),
      recruitment_periods (
        *,
        organizations (id, name, slug, logo_url, category)
      )
    `
    )
    .eq('id', applicationId)
    .eq('applicant_id', userId)
    .maybeSingle();

  if (error || !app) {
    return { error: 'Lamaran tidak ditemukan atau Anda tidak memiliki akses.' };
  }

  // Strictly exclude application_reviews (internal-only) from applicant queries
  const [ansRes, docRes, stRes, progRes, histRes, qRes] = await Promise.all([
    auth.supabase.from('application_answers').select('*').eq('application_id', applicationId),
    auth.supabase.from('application_documents').select('*').eq('application_id', applicationId),
    auth.supabase
      .from('recruitment_stages')
      .select('*')
      .eq('recruitment_period_id', app.recruitment_period_id)
      .eq('is_published', true)
      .order('sequence_order', { ascending: true }),
    auth.supabase
      .from('application_stage_progress')
      .select('*')
      .eq('application_id', applicationId)
      .eq('is_published', true),
    auth.supabase
      .from('application_status_history')
      .select('*')
      .eq('application_id', applicationId)
      .order('created_at', { ascending: false }),
    auth.supabase
      .from('recruitment_questions')
      .select('*')
      .eq('recruitment_period_id', app.recruitment_period_id)
      .order('sort_order', { ascending: true }),
  ]);

  return {
    application: app,
    answers: (ansRes.data || []) as ApplicationAnswerRow[],
    documents: (docRes.data || []) as ApplicationDocumentRow[],
    stages: (stRes.data || []) as RecruitmentStageRow[],
    stageProgress: (progRes.data || []) as ApplicationStageProgressRow[],
    statusHistory: (histRes.data || []) as ApplicationStatusHistoryRow[],
    questions: (qRes.data || []) as RecruitmentQuestionRow[],
  };
}

// ==============================================================================
// 2. In-App Notifications
// ==============================================================================
export async function getMyNotifications(): Promise<{ notifications: NotificationRow[] }> {
  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) return { notifications: [] };

  const { data } = await auth.supabase
    .from('notifications')
    .select('*')
    .eq('user_id', auth.context.user!.id)
    .order('created_at', { ascending: false })
    .limit(20);

  return { notifications: (data || []) as NotificationRow[] };
}

export async function markNotificationReadAction(notificationId: string) {
  if (!isValidUuid(notificationId)) return;
  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) return;

  await auth.supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
    .eq('user_id', auth.context.user!.id);

  revalidatePath('/dashboard/aplikasi');
}

// ==============================================================================
// 3. Organization Reviewer & Applicant Management
// ==============================================================================
export async function getOrganizationApplications(
  organizationId: string,
  periodId?: string,
  statusFilter?: string
) {
  if (!isValidUuid(organizationId)) return { applications: [], error: 'ID organisasi tidak valid.' };

  const auth = await requirePermission('recruitment.review_applications', {
    organizationId,
    actionName: 'getOrganizationApplications',
  });
  if (!auth.authorized) return { applications: [], error: auth.error };

  let query = auth.supabase
    .from('applications')
    .select(
      `
      *,
      recruitment_positions (id, title),
      recruitment_periods!inner (id, title, organization_id)
    `
    )
    .eq('recruitment_periods.organization_id', organizationId)
    .order('created_at', { ascending: false });

  if (periodId && isValidUuid(periodId)) {
    query = query.eq('recruitment_period_id', periodId);
  }
  if (statusFilter && VALID_APP_STATUSES.has(statusFilter)) {
    query = query.eq('current_status', statusFilter);
  }

  const { data: apps, error } = await query;
  if (error) {
    logServerError('getOrganizationApplications', error, { organizationId });
    return { applications: [], error: 'Gagal memuat daftar pelamar.' };
  }

  const applicantIds = Array.from(new Set((apps || []).map((a) => a.applicant_id)));
  const profileMap = new Map<string, { full_name: string; student_id_number: string | null; study_program: string | null }>();

  if (applicantIds.length > 0) {
    const { data: profiles } = await auth.supabase
      .from('profiles')
      .select('id, full_name, student_id_number, study_program')
      .in('id', applicantIds);

    for (const p of profiles || []) {
      profileMap.set(p.id, p);
    }
  }

  return {
    applications: (apps || []).map((a) => ({
      ...a,
      applicant_profile: profileMap.get(a.applicant_id) ?? null,
    })),
  };
}

export async function getOrganizationApplicantDetail(organizationId: string, applicationId: string) {
  if (!isValidUuid(organizationId) || !isValidUuid(applicationId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('recruitment.review_applications', {
    organizationId,
    actionName: 'getOrganizationApplicantDetail',
  });
  if (!auth.authorized) return { error: auth.error };

  const { data: app } = await auth.supabase
    .from('applications')
    .select(
      `
      *,
      recruitment_positions (id, title),
      recruitment_periods!inner (id, title, organization_id)
    `
    )
    .eq('id', applicationId)
    .eq('recruitment_periods.organization_id', organizationId)
    .maybeSingle();

  if (!app) return { error: 'Lamaran tidak ditemukan pada organisasi ini.' };

  const [profRes, ansRes, docRes, qRes, stRes, progRes, histRes, revRes] = await Promise.all([
    auth.supabase
      .from('profiles')
      .select('id, full_name, student_id_number, study_program, enrollment_year')
      .eq('id', app.applicant_id)
      .maybeSingle(),
    auth.supabase.from('application_answers').select('*').eq('application_id', applicationId),
    auth.supabase.from('application_documents').select('*').eq('application_id', applicationId),
    auth.supabase
      .from('recruitment_questions')
      .select('*')
      .eq('recruitment_period_id', app.recruitment_period_id)
      .order('sort_order', { ascending: true }),
    auth.supabase
      .from('recruitment_stages')
      .select('*')
      .eq('recruitment_period_id', app.recruitment_period_id)
      .order('sequence_order', { ascending: true }),
    auth.supabase.from('application_stage_progress').select('*').eq('application_id', applicationId),
    auth.supabase
      .from('application_status_history')
      .select('*')
      .eq('application_id', applicationId)
      .order('created_at', { ascending: false }),
    auth.supabase
      .from('application_reviews')
      .select('*')
      .eq('application_id', applicationId)
      .order('created_at', { ascending: false }),
  ]);

  return {
    application: app,
    applicantProfile: profRes.data,
    answers: (ansRes.data || []) as ApplicationAnswerRow[],
    documents: (docRes.data || []) as ApplicationDocumentRow[],
    questions: (qRes.data || []) as RecruitmentQuestionRow[],
    stages: (stRes.data || []) as RecruitmentStageRow[],
    stageProgress: (progRes.data || []) as ApplicationStageProgressRow[],
    statusHistory: (histRes.data || []) as ApplicationStatusHistoryRow[],
    reviews: (revRes.data || []) as ApplicationReviewRow[],
  };
}

export async function getApplicationDocumentSignedUrlAction(
  organizationId: string,
  filePath: string
): Promise<{ url?: string; error?: string }> {
  if (!isValidUuid(organizationId) || !filePath || filePath.includes('..')) {
    return { error: 'Permintaan dokumen tidak valid.' };
  }

  const auth = await requirePermission('recruitment.review_applications', {
    organizationId,
    actionName: 'getApplicationDocumentSignedUrlAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const { data, error } = await auth.supabase.storage
    .from('recruitment-documents')
    .createSignedUrl(filePath, 120);

  if (error || !data?.signedUrl) {
    return { error: 'Gagal membuat tautan dokumen sementara.' };
  }

  return { url: data.signedUrl };
}

export async function transitionApplicationStatusAction(
  organizationId: string,
  applicationId: string,
  newStatus: ApplicationStatus,
  publicExplanation?: string
): Promise<ApplicationActionResult> {
  if (!isValidUuid(organizationId) || !isValidUuid(applicationId)) {
    return { error: 'ID tidak valid.' };
  }
  if (!VALID_APP_STATUSES.has(newStatus)) {
    return { error: 'Status lamaran tidak valid.' };
  }

  const auth = await requirePermission('recruitment.review_applications', {
    organizationId,
    actionName: 'transitionApplicationStatusAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const { error } = await auth.supabase.rpc('transition_application_status', {
    p_application_id: applicationId,
    p_new_status: newStatus,
    p_public_explanation: publicExplanation?.trim() || null,
  });

  if (error) {
    return { error: toSafeErrorMessage(error, 'Gagal memperbarui status lamaran.') };
  }

  revalidatePath(`/organization/${organizationId}/recruitment`);
  revalidatePath(`/dashboard/aplikasi/${applicationId}`);
  revalidatePath('/dashboard/aplikasi');

  return { success: true, message: 'Status lamaran diperbarui dan riwayat tercatat.' };
}

export async function upsertStageProgressAction(formData: FormData): Promise<ApplicationActionResult> {
  const organizationId = String(formData.get('organizationId') || '').trim();
  const applicationId = String(formData.get('applicationId') || '').trim();
  const stageId = String(formData.get('stageId') || '').trim();

  if (!isValidUuid(organizationId) || !isValidUuid(applicationId) || !isValidUuid(stageId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('recruitment.manage_stages', {
    organizationId,
    actionName: 'upsertStageProgressAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const status = String(formData.get('status') || 'in_progress') as StageProgressStatus;
  const applicantMessage = String(formData.get('applicantMessage') || '').trim() || null;
  const scheduleAtRaw = String(formData.get('scheduleAt') || '').trim();
  const scheduleAt = scheduleAtRaw ? new Date(scheduleAtRaw).toISOString() : null;
  const locationOrLink = String(formData.get('locationOrLink') || '').trim() || null;

  const { error } = await auth.supabase.from('application_stage_progress').upsert(
    {
      application_id: applicationId,
      stage_id: stageId,
      status,
      applicant_message: applicantMessage,
      schedule_at: scheduleAt,
      location_or_link: locationOrLink,
      is_published: true,
      updated_by: auth.context.user!.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'application_id,stage_id' }
  );

  if (error) {
    return { error: toSafeErrorMessage(error, 'Gagal menyimpan progres tahap seleksi.') };
  }

  // Send deduplicated notification if schedule or stage update is published
  const { data: app } = await auth.supabase
    .from('applications')
    .select('applicant_id, application_number')
    .eq('id', applicationId)
    .maybeSingle();

  if (app) {
    await auth.supabase.from('notifications').upsert(
      {
        user_id: app.applicant_id,
        type: scheduleAt ? 'schedule_published' : 'stage_announced',
        title: scheduleAt ? 'Jadwal Seleksi Diterbitkan' : 'Pembaruan Tahap Seleksi',
        message: `Ada pembaruan tahap seleksi untuk lamaran ${app.application_number}${scheduleAt ? ' beserta jadwal baru' : ''}.`,
        link_url: `/dashboard/aplikasi/${applicationId}`,
        dedupe_key: `stage:${applicationId}:${stageId}:${status}:${scheduleAt || 'none'}`,
      },
      { onConflict: 'dedupe_key', ignoreDuplicates: true }
    );
  }

  revalidatePath(`/organization/${organizationId}/recruitment`);
  revalidatePath(`/dashboard/aplikasi/${applicationId}`);
  return { success: true, message: 'Progres tahap seleksi berhasil diperbarui.' };
}

export async function addInternalReviewAction(formData: FormData): Promise<ApplicationActionResult> {
  const organizationId = String(formData.get('organizationId') || '').trim();
  const applicationId = String(formData.get('applicationId') || '').trim();

  if (!isValidUuid(organizationId) || !isValidUuid(applicationId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('recruitment.review_applications', {
    organizationId,
    actionName: 'addInternalReviewAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const notesCheck = validateStringField(formData.get('internalNotes'), 'Catatan internal', {
    minLength: 2,
    maxLength: 2000,
  });
  if (!notesCheck.valid) return { error: notesCheck.error };

  const scoreRaw = String(formData.get('score') || '').trim();
  const score = scoreRaw ? Number(scoreRaw) : null;
  const recommendationRaw = String(formData.get('recommendation') || '').trim();
  const recommendation = ['strong_yes', 'yes', 'neutral', 'no'].includes(recommendationRaw)
    ? (recommendationRaw as ApplicationReviewRow['recommendation'])
    : null;

  const { error } = await auth.supabase.from('application_reviews').insert({
    application_id: applicationId,
    reviewer_id: auth.context.user!.id,
    internal_notes: notesCheck.value,
    score: score !== null && !Number.isNaN(score) ? score : null,
    recommendation,
  });

  if (error) return { error: toSafeErrorMessage(error, 'Gagal menyimpan catatan review.') };

  revalidatePath(`/organization/${organizationId}/recruitment`);
  return { success: true, message: 'Catatan review internal tersimpan.' };
}

