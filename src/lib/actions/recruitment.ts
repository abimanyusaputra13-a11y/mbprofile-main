'use server';

import { revalidatePath } from 'next/cache';
import { createPublicClient } from '@/lib/supabase/server';
import { requirePermission } from '@/lib/auth';
import { logServerError, toSafeErrorMessage } from '@/lib/errors';
import { isValidUuid, validateStringField } from '@/lib/validation';
import type {
  PublicRecruitmentDetail,
  PublicRecruitmentItem,
  QuestionType,
  RecruitmentFaq,
  RecruitmentPeriodRow,
  RecruitmentPositionRow,
  RecruitmentQuestionRow,
  RecruitmentRequirementRow,
  RecruitmentStageRow,
  RecruitmentStatus,
} from '@/types/recruitment';

export interface RecruitmentActionResult {
  success?: boolean;
  error?: string;
  message?: string;
  periodId?: string;
}

// ==============================================================================
// 1. Public Directory & Detail
// ==============================================================================
export async function getPublicRecruitments(options?: {
  search?: string;
  category?: string;
  status?: 'open' | 'upcoming' | 'closed' | 'all';
  division?: string;
  sort?: 'deadline_asc' | 'deadline_desc' | 'newest';
  page?: number;
  pageSize?: number;
}): Promise<{
  items: PublicRecruitmentItem[];
  total: number;
  error?: string;
}> {
  const supabase = createPublicClient();
  if (!supabase) {
    return { items: [], total: 0, error: 'Konfigurasi database belum tersedia.' };
  }

  const { data: periods, error } = await supabase
    .from('recruitment_periods')
    .select(
      `
      *,
      organizations!inner (
        id, name, slug, logo_url, category, verification_status, publication_status, campus
      ),
      recruitment_positions (*)
    `
    )
    .in('recruitment_status', ['published', 'closed'])
    .eq('organizations.verification_status', 'verified')
    .eq('organizations.publication_status', 'published');

  if (error) {
    logServerError('getPublicRecruitments', error);
    return {
      items: [],
      total: 0,
      error: toSafeErrorMessage(error, 'Gagal memuat daftar rekrutmen.'),
    };
  }

  const now = Date.now();
  let items: PublicRecruitmentItem[] = (periods || []).map((row: Record<string, unknown>) => {
    const org = row.organizations as PublicRecruitmentItem['organization'];
    const positions = (row.recruitment_positions || []) as RecruitmentPositionRow[];
    const period = { ...row } as Record<string, unknown>;
    delete period.organizations;
    delete period.recruitment_positions;
    return {
      period: period as unknown as RecruitmentPeriodRow,
      organization: org,
      positions,
    };
  });

  if (options?.search?.trim()) {
    const q = options.search.trim().toLowerCase();
    items = items.filter(
      (i) =>
        i.organization.name.toLowerCase().includes(q) ||
        i.period.title.toLowerCase().includes(q) ||
        i.positions.some((p) => p.title.toLowerCase().includes(q))
    );
  }

  if (options?.category?.trim()) {
    items = items.filter((i) => i.organization.category === options.category);
  }

  if (options?.division?.trim()) {
    const divQ = options.division.trim().toLowerCase();
    items = items.filter((i) =>
      i.positions.some((p) => p.title.toLowerCase().includes(divQ))
    );
  }

  if (options?.status && options.status !== 'all') {
    items = items.filter((i) => {
      const openMs = new Date(i.period.registration_open_at).getTime();
      const closeMs = new Date(i.period.registration_close_at).getTime();
      const isClosed = i.period.recruitment_status === 'closed' || now > closeMs;
      if (options.status === 'closed') return isClosed;
      if (options.status === 'upcoming') return !isClosed && now < openMs;
      return !isClosed && now >= openMs && now <= closeMs;
    });
  }

  items.sort((a, b) => {
    if (options?.sort === 'deadline_desc') {
      return (
        new Date(b.period.registration_close_at).getTime() -
        new Date(a.period.registration_close_at).getTime()
      );
    }
    if (options?.sort === 'newest') {
      return (
        new Date(b.period.created_at).getTime() - new Date(a.period.created_at).getTime()
      );
    }
    return (
      new Date(a.period.registration_close_at).getTime() -
      new Date(b.period.registration_close_at).getTime()
    );
  });

  const total = items.length;
  const page = Math.max(1, options?.page || 1);
  const pageSize = Math.min(24, Math.max(1, options?.pageSize || 9));
  const paged = items.slice((page - 1) * pageSize, page * pageSize);

  return { items: paged, total };
}

export async function getPublicRecruitmentsByOrganization(
  organizationId: string
): Promise<RecruitmentPeriodRow[]> {
  if (!isValidUuid(organizationId)) return [];
  const supabase = createPublicClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from('recruitment_periods')
    .select('*')
    .eq('organization_id', organizationId)
    .in('recruitment_status', ['published', 'closed'])
    .order('registration_close_at', { ascending: true });

  return (data || []) as RecruitmentPeriodRow[];
}

export async function getPublicRecruitmentById(
  id: string
): Promise<{ data: PublicRecruitmentDetail | null; error?: string }> {
  if (!isValidUuid(id)) return { data: null };

  const supabase = createPublicClient();
  if (!supabase) return { data: null, error: 'Konfigurasi database belum tersedia.' };

  const { data: periodRow, error } = await supabase
    .from('recruitment_periods')
    .select(
      `
      *,
      organizations!inner (
        id, name, slug, logo_url, short_description, category, verification_status, publication_status, campus
      )
    `
    )
    .eq('id', id)
    .in('recruitment_status', ['published', 'closed'])
    .eq('organizations.verification_status', 'verified')
    .eq('organizations.publication_status', 'published')
    .maybeSingle();

  if (error || !periodRow) {
    return { data: null };
  }

  const org = periodRow.organizations as PublicRecruitmentDetail['organization'];
  const cleanPeriod = { ...periodRow } as Record<string, unknown>;
  delete cleanPeriod.organizations;

  const [posRes, reqRes, qRes, stRes] = await Promise.all([
    supabase
      .from('recruitment_positions')
      .select('*')
      .eq('recruitment_period_id', id)
      .order('created_at', { ascending: true }),
    supabase
      .from('recruitment_requirements')
      .select('*')
      .eq('recruitment_period_id', id)
      .order('sort_order', { ascending: true }),
    supabase
      .from('recruitment_questions')
      .select('*')
      .eq('recruitment_period_id', id)
      .order('sort_order', { ascending: true }),
    supabase
      .from('recruitment_stages')
      .select('*')
      .eq('recruitment_period_id', id)
      .eq('is_published', true)
      .order('sequence_order', { ascending: true }),
  ]);

  return {
    data: {
      period: cleanPeriod as unknown as RecruitmentPeriodRow,
      organization: org,
      positions: (posRes.data || []) as RecruitmentPositionRow[],
      requirements: (reqRes.data || []) as RecruitmentRequirementRow[],
      questions: (qRes.data || []) as RecruitmentQuestionRow[],
      stages: (stRes.data || []) as RecruitmentStageRow[],
    },
  };
}

// ==============================================================================
// 2. Organization Recruitment Management
// ==============================================================================
export async function getOrganizationRecruitmentOverview(organizationId: string) {
  if (!isValidUuid(organizationId)) {
    return { error: 'ID organisasi tidak valid.' };
  }

  const auth = await requirePermission('organization.view', {
    organizationId,
    actionName: 'getOrganizationRecruitmentOverview',
  });
  if (!auth.authorized) return { error: auth.error };

  const [orgRes, periodsRes, divisionsRes] = await Promise.all([
    auth.supabase.from('organizations').select('*').eq('id', organizationId).maybeSingle(),
    auth.supabase
      .from('recruitment_periods')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false }),
    auth.supabase
      .from('organization_divisions')
      .select('id, name')
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
  ]);

  if (!orgRes.data) return { error: 'Organisasi tidak ditemukan.' };

  const periods = (periodsRes.data || []) as RecruitmentPeriodRow[];
  const periodIds = periods.map((p) => p.id);

  let positions: RecruitmentPositionRow[] = [];
  let stages: RecruitmentStageRow[] = [];

  if (periodIds.length > 0) {
    const [posRes, stRes] = await Promise.all([
      auth.supabase
        .from('recruitment_positions')
        .select('*')
        .in('recruitment_period_id', periodIds)
        .order('created_at', { ascending: true }),
      auth.supabase
        .from('recruitment_stages')
        .select('*')
        .in('recruitment_period_id', periodIds)
        .order('sequence_order', { ascending: true }),
    ]);
    positions = (posRes.data || []) as RecruitmentPositionRow[];
    stages = (stRes.data || []) as RecruitmentStageRow[];
  }

  return {
    organization: orgRes.data,
    periods,
    positions,
    stages,
    divisions: divisionsRes.data || [],
  };
}

export interface CreateRecruitmentWizardPayload {
  organizationId: string;
  title: string;
  description: string;
  selectionTimeline?: string;
  applicationInstructions?: string;
  registrationOpenAt: string;
  registrationCloseAt: string;
  allowMultiplePositions: boolean;
  publishImmediately: boolean;
  faqs: RecruitmentFaq[];
  positions: {
    divisionId?: string | null;
    title: string;
    description: string;
    requirements: string;
    quota?: number | null;
  }[];
  stages: {
    name: string;
    description: string;
    sequenceOrder: number;
    startDate?: string | null;
    endDate?: string | null;
  }[];
  questions: {
    questionText: string;
    questionType: QuestionType;
    options: string[];
    isRequired: boolean;
  }[];
}

export async function createRecruitmentWizardAction(
  payload: CreateRecruitmentWizardPayload
): Promise<RecruitmentActionResult> {
  if (!isValidUuid(payload.organizationId)) {
    return { error: 'ID organisasi tidak valid.' };
  }

  const auth = await requirePermission('recruitment.create', {
    organizationId: payload.organizationId,
    actionName: 'createRecruitmentWizardAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const titleCheck = validateStringField(payload.title, 'Judul rekrutmen', {
    minLength: 4,
    maxLength: 150,
  });
  if (!titleCheck.valid) return { error: titleCheck.error };

  const openDate = new Date(payload.registrationOpenAt);
  const closeDate = new Date(payload.registrationCloseAt);
  if (Number.isNaN(openDate.getTime()) || Number.isNaN(closeDate.getTime())) {
    return { error: 'Tanggal buka dan tutup pendaftaran harus valid.' };
  }
  if (closeDate <= openDate) {
    return { error: 'Tanggal tutup pendaftaran harus setelah tanggal buka.' };
  }

  if (!payload.positions || payload.positions.length === 0) {
    return { error: 'Minimal satu posisi rekrutmen wajib ditambahkan.' };
  }

  const { data: org } = await auth.supabase
    .from('organizations')
    .select('verification_status')
    .eq('id', payload.organizationId)
    .maybeSingle();

  if (!org) return { error: 'Organisasi tidak ditemukan.' };
  if (payload.publishImmediately && org.verification_status !== 'verified') {
    return { error: 'Hanya organisasi terverifikasi yang dapat langsung mempublikasikan rekrutmen.' };
  }

  const status: RecruitmentStatus = payload.publishImmediately ? 'published' : 'draft';

  const { data: period, error: pErr } = await auth.supabase
    .from('recruitment_periods')
    .insert({
      organization_id: payload.organizationId,
      title: titleCheck.value,
      description: payload.description?.trim() || '',
      selection_timeline: payload.selectionTimeline?.trim() || null,
      application_instructions: payload.applicationInstructions?.trim() || null,
      faqs: payload.faqs || [],
      allow_multiple_positions: Boolean(payload.allowMultiplePositions),
      registration_open_at: openDate.toISOString(),
      registration_close_at: closeDate.toISOString(),
      recruitment_status: status,
      published_at: status === 'published' ? new Date().toISOString() : null,
      created_by: auth.context.user!.id,
    })
    .select('*')
    .single();

  if (pErr || !period) {
    logServerError('createRecruitmentWizardAction', pErr);
    return { error: toSafeErrorMessage(pErr, 'Gagal membuat periode rekrutmen.') };
  }

  await auth.supabase.from('recruitment_positions').insert(
    payload.positions.map((pos) => ({
      recruitment_period_id: period.id,
      division_id: pos.divisionId && isValidUuid(pos.divisionId) ? pos.divisionId : null,
      title: pos.title.trim(),
      description: pos.description?.trim() || '',
      requirements: pos.requirements?.trim() || '',
      quota: pos.quota && pos.quota > 0 ? pos.quota : null,
    }))
  );

  if (payload.stages && payload.stages.length > 0) {
    await auth.supabase.from('recruitment_stages').insert(
      payload.stages.map((st, idx) => ({
        recruitment_period_id: period.id,
        name: st.name.trim(),
        description: st.description?.trim() || '',
        sequence_order: st.sequenceOrder || idx + 1,
        start_date: st.startDate || null,
        end_date: st.endDate || null,
        is_published: true,
      }))
    );
  }

  if (payload.questions && payload.questions.length > 0) {
    await auth.supabase.from('recruitment_questions').insert(
      payload.questions.map((q, idx) => ({
        recruitment_period_id: period.id,
        question_text: q.questionText.trim(),
        question_type: q.questionType,
        options: q.options || [],
        is_required: Boolean(q.isRequired),
        sort_order: idx + 1,
      }))
    );
  }

  revalidatePath('/rekrutmen');
  revalidatePath(`/organization/${payload.organizationId}/recruitment`);

  return {
    success: true,
    periodId: period.id,
    message:
      status === 'published'
        ? 'Rekrutmen berhasil dibuat dan dipublikasikan!'
        : 'Rekrutmen berhasil disimpan sebagai draft.',
  };
}

export async function updateRecruitmentStatusAction(
  organizationId: string,
  periodId: string,
  nextStatus: RecruitmentStatus
): Promise<RecruitmentActionResult> {
  if (!isValidUuid(organizationId) || !isValidUuid(periodId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('recruitment.update', {
    organizationId,
    actionName: 'updateRecruitmentStatusAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const { error } = await auth.supabase
    .from('recruitment_periods')
    .update({
      recruitment_status: nextStatus,
      published_at: nextStatus === 'published' ? new Date().toISOString() : undefined,
    })
    .eq('id', periodId)
    .eq('organization_id', organizationId);

  if (error) {
    return { error: toSafeErrorMessage(error, 'Gagal mengubah status rekrutmen.') };
  }

  revalidatePath('/rekrutmen');
  revalidatePath(`/rekrutmen/${periodId}`);
  revalidatePath(`/organization/${organizationId}/recruitment`);

  return { success: true, message: `Status rekrutmen diubah menjadi ${nextStatus}.` };
}

export async function upsertRecruitmentStageAction(formData: FormData): Promise<RecruitmentActionResult> {
  const organizationId = String(formData.get('organizationId') || '').trim();
  const periodId = String(formData.get('periodId') || '').trim();
  const stageId = String(formData.get('stageId') || '').trim();

  if (!isValidUuid(organizationId) || !isValidUuid(periodId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('recruitment.manage_stages', {
    organizationId,
    actionName: 'upsertRecruitmentStageAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const nameCheck = validateStringField(formData.get('name'), 'Nama tahap seleksi', {
    minLength: 2,
    maxLength: 120,
  });
  if (!nameCheck.valid) return { error: nameCheck.error };

  const payload = {
    recruitment_period_id: periodId,
    name: nameCheck.value,
    description: String(formData.get('description') || '').trim(),
    sequence_order: Math.max(1, Number(formData.get('sequenceOrder') || 1) || 1),
    start_date: String(formData.get('startDate') || '').trim() || null,
    end_date: String(formData.get('endDate') || '').trim() || null,
    applicant_visible_status: String(formData.get('applicantVisibleStatus') || 'Terjadwal').trim(),
    is_published: formData.get('isPublished') !== 'false',
  };

  if (stageId && isValidUuid(stageId)) {
    const { error } = await auth.supabase
      .from('recruitment_stages')
      .update(payload)
      .eq('id', stageId)
      .eq('recruitment_period_id', periodId);
    if (error) return { error: toSafeErrorMessage(error, 'Gagal memperbarui tahap seleksi.') };
  } else {
    const { error } = await auth.supabase.from('recruitment_stages').insert(payload);
    if (error) return { error: toSafeErrorMessage(error, 'Gagal menambahkan tahap seleksi.') };
  }

  revalidatePath(`/rekrutmen/${periodId}`);
  revalidatePath(`/organization/${organizationId}/recruitment`);
  return { success: true, message: 'Tahap seleksi berhasil disimpan.' };
}

export async function publishFinalResultsAction(
  organizationId: string,
  periodId: string
): Promise<RecruitmentActionResult> {
  if (!isValidUuid(organizationId) || !isValidUuid(periodId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('recruitment.publish_results', {
    organizationId,
    actionName: 'publishFinalResultsAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const now = new Date().toISOString();

  const { data: period } = await auth.supabase
    .from('recruitment_periods')
    .select('id, title')
    .eq('id', periodId)
    .eq('organization_id', organizationId)
    .maybeSingle();

  if (!period) return { error: 'Periode rekrutmen tidak ditemukan.' };

  const { error: pErr } = await auth.supabase
    .from('recruitment_periods')
    .update({ results_published_at: now })
    .eq('id', periodId)
    .eq('organization_id', organizationId);

  if (pErr) return { error: toSafeErrorMessage(pErr, 'Gagal mempublikasikan hasil akhir.') };

  const { data: finalizedApps } = await auth.supabase
    .from('applications')
    .select('id, applicant_id, application_number, current_status')
    .eq('recruitment_period_id', periodId)
    .in('current_status', ['accepted', 'rejected']);

  if (finalizedApps && finalizedApps.length > 0) {
    await auth.supabase
      .from('applications')
      .update({ final_result_published: true })
      .in(
        'id',
        finalizedApps.map((a) => a.id)
      );

    await auth.supabase.from('notifications').upsert(
      finalizedApps.map((app) => ({
        user_id: app.applicant_id,
        type: 'final_result_announced',
        title: 'Pengumuman Hasil Akhir Rekrutmen',
        message: `Hasil akhir untuk "${period.title}" (${app.application_number}) telah diumumkan.`,
        link_url: `/dashboard/aplikasi/${app.id}`,
        dedupe_key: `final_result:${app.id}`,
      })),
      { onConflict: 'dedupe_key', ignoreDuplicates: true }
    );
  }

  revalidatePath(`/organization/${organizationId}/recruitment`);
  revalidatePath('/dashboard/aplikasi');

  return {
    success: true,
    message: `Hasil akhir berhasil diumumkan kepada ${finalizedApps?.length || 0} pelamar.`,
  };
}

