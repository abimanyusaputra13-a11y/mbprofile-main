'use server';

import { revalidatePath } from 'next/cache';
import { createPublicClient, createAdminClient } from '@/lib/supabase/server';
import {
  requireAuthenticatedUser,
  requirePermission,
  requirePlatformAdmin,
  type ServerSupabaseClient,
} from '@/lib/auth';
import { logSecurityEvent, logServerError, toSafeErrorMessage } from '@/lib/errors';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  isSafeHttpOrRelativeUrl,
  isValidUuid,
  validateEmail,
  validateStringField,
} from '@/lib/validation';
import { slugifyOrganizationName } from '@/lib/organizations/helpers';
import {
  ORGANIZATION_CATEGORIES,
  ORGANIZATION_TYPES,
  type OrganizationActivityRow,
  type OrganizationActivityType,
  type OrganizationCategory,
  type OrganizationDivisionRow,
  type OrganizationRow,
  type OrganizationType,
  type OrganizationVerificationRow,
  type PublicOrganizationDetail,
} from '@/types/organization';

export interface OrgActionState {
  success?: boolean;
  error?: string;
  message?: string;
  organizationId?: string;
}

const MAX_VERIFICATION_DOC_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_ASSET_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const VALID_CATEGORIES = new Set<string>(ORGANIZATION_CATEGORIES);
const VALID_TYPES = new Set<string>(ORGANIZATION_TYPES.map((t) => t.value));
const VALID_ACTIVITY_TYPES = new Set<string>(['activity', 'achievement', 'event', 'program']);

async function writeAuditLog(
  supabase: ServerSupabaseClient,
  entry: {
    organizationId: string;
    actorId: string;
    action: string;
    targetType: string;
    targetId?: string;
    metadata?: Record<string, unknown>;
  }
) {
  const { error } = await supabase.from('organization_audit_logs').insert({
    organization_id: entry.organizationId,
    actor_id: entry.actorId,
    action: entry.action,
    target_type: entry.targetType,
    target_id: entry.targetId ?? null,
    metadata: entry.metadata ?? {},
  });

  if (error) {
    logServerError('organizationAuditLog', error, {
      organizationId: entry.organizationId,
      action: entry.action,
    });
  }
}

function validateOrganizationPayload(formData: FormData) {
  const name = validateStringField(formData.get('name'), 'Nama organisasi', {
    minLength: 3,
    maxLength: 120,
  });
  if (!name.valid) return { valid: false as const, error: name.error };

  const shortDescription = validateStringField(
    formData.get('shortDescription'),
    'Deskripsi singkat',
    { minLength: 10, maxLength: 240 }
  );
  if (!shortDescription.valid) return { valid: false as const, error: shortDescription.error };

  const fullDescription = validateStringField(
    formData.get('fullDescription'),
    'Deskripsi lengkap',
    { required: false, minLength: 10, maxLength: 4000 }
  );
  if (!fullDescription.valid) return { valid: false as const, error: fullDescription.error };

  const categoryRaw = String(formData.get('category') || '').trim();
  if (!VALID_CATEGORIES.has(categoryRaw)) {
    return { valid: false as const, error: 'Kategori organisasi tidak valid.' };
  }

  const typeRaw = String(formData.get('organizationType') || '').trim();
  if (!VALID_TYPES.has(typeRaw)) {
    return { valid: false as const, error: 'Tipe organisasi tidak valid.' };
  }

  const vision = validateStringField(formData.get('vision'), 'Visi', {
    required: false,
    maxLength: 1500,
  });
  if (!vision.valid) return { valid: false as const, error: vision.error };

  const mission = validateStringField(formData.get('mission'), 'Misi', {
    required: false,
    maxLength: 2500,
  });
  if (!mission.valid) return { valid: false as const, error: mission.error };

  const contactEmailRaw = String(formData.get('contactEmail') || '').trim();
  let contactEmail: string | null = null;
  if (contactEmailRaw) {
    const emailCheck = validateEmail(contactEmailRaw, 'Email kontak');
    if (!emailCheck.valid) return { valid: false as const, error: emailCheck.error };
    contactEmail = emailCheck.value;
  }

  const instagramRaw = String(formData.get('instagramUrl') || '').trim();
  if (instagramRaw && !isSafeHttpOrRelativeUrl(instagramRaw)) {
    return { valid: false as const, error: 'Tautan Instagram harus berupa URL http/https yang valid.' };
  }

  const websiteRaw = String(formData.get('websiteUrl') || '').trim();
  if (websiteRaw && !isSafeHttpOrRelativeUrl(websiteRaw)) {
    return { valid: false as const, error: 'Tautan website harus berupa URL http/https yang valid.' };
  }

  const campus = validateStringField(formData.get('campus') || 'ITS Sukolilo', 'Kampus', {
    required: false,
    maxLength: 120,
  });
  if (!campus.valid) return { valid: false as const, error: campus.error };

  const slug = slugifyOrganizationName(name.value);
  if (!slug || slug.length < 2) {
    return { valid: false as const, error: 'Nama organisasi harus mengandung huruf atau angka yang valid.' };
  }

  return {
    valid: true as const,
    data: {
      name: name.value,
      slug,
      short_description: shortDescription.value,
      full_description: fullDescription.value || shortDescription.value,
      category: categoryRaw as OrganizationCategory,
      organization_type: typeRaw as OrganizationType,
      vision: vision.value || null,
      mission: mission.value || null,
      contact_email: contactEmail,
      instagram_url: instagramRaw || null,
      website_url: websiteRaw || null,
      campus: campus.value || 'ITS Sukolilo',
    },
  };
}

// ==============================================================================
// 1. Public Directory & Profile Queries
// ==============================================================================
export async function getPublicOrganizations(options?: {
  search?: string;
  category?: string;
  organizationType?: string;
  verificationStatus?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
}): Promise<{
  organizations: OrganizationRow[];
  total: number;
  error?: string;
}> {
  const supabase = createPublicClient();
  if (!supabase) {
    return { organizations: [], total: 0, error: 'Konfigurasi database belum tersedia.' };
  }

  const page = Math.max(1, options?.page || 1);
  const pageSize = Math.min(24, Math.max(1, options?.pageSize || 9));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('organizations')
    .select('*', { count: 'exact' })
    .eq('verification_status', 'verified')
    .eq('publication_status', 'published');

  if (options?.search?.trim()) {
    const term = options.search.trim().replace(/[%_]/g, '');
    if (term) {
      query = query.or(`name.ilike.%${term}%,short_description.ilike.%${term}%`);
    }
  }

  if (options?.category && VALID_CATEGORIES.has(options.category)) {
    query = query.eq('category', options.category);
  }

  if (options?.organizationType && VALID_TYPES.has(options.organizationType)) {
    query = query.eq('organization_type', options.organizationType);
  }

  if (options?.verificationStatus === 'verified') {
    query = query.eq('verification_status', 'verified');
  }

  switch (options?.sort) {
    case 'name_desc':
      query = query.order('name', { ascending: false });
      break;
    case 'newest':
      query = query.order('verified_at', { ascending: false, nullsFirst: false });
      break;
    case 'name_asc':
    default:
      query = query.order('name', { ascending: true });
      break;
  }

  const { data, count, error } = await query.range(from, to);

  if (error) {
    logServerError('getPublicOrganizations', error);
    return {
      organizations: [],
      total: 0,
      error: toSafeErrorMessage(error, 'Gagal memuat direktori organisasi.'),
    };
  }

  return {
    organizations: (data || []) as OrganizationRow[],
    total: count || 0,
  };
}

export async function getPublicOrganizationBySlug(
  slug: string
): Promise<{ data: PublicOrganizationDetail | null; error?: string }> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug) return { data: null };

  const supabase = createPublicClient();
  if (!supabase) {
    return { data: null, error: 'Konfigurasi database belum tersedia.' };
  }

  const { data: org, error: orgErr } = await supabase
    .from('organizations')
    .select('*')
    .eq('slug', cleanSlug)
    .eq('verification_status', 'verified')
    .eq('publication_status', 'published')
    .maybeSingle();

  if (orgErr) {
    logServerError('getPublicOrganizationBySlug', orgErr, { slug: cleanSlug });
    return { data: null, error: 'Gagal memuat profil organisasi.' };
  }

  if (!org) {
    return { data: null };
  }

  const [divRes, actRes] = await Promise.all([
    supabase
      .from('organization_divisions')
      .select('*')
      .eq('organization_id', org.id)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    supabase
      .from('organization_activities')
      .select('*')
      .eq('organization_id', org.id)
      .eq('is_published', true)
      .order('activity_date', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false }),
  ]);

  return {
    data: {
      organization: org as OrganizationRow,
      divisions: (divRes.data || []) as OrganizationDivisionRow[],
      activities: (actRes.data || []) as OrganizationActivityRow[],
    },
  };
}

// ==============================================================================
// 2. Student Organization Registration & Resubmission
// ==============================================================================
export async function getMySubmittedOrganizations(): Promise<{
  organizations: OrganizationRow[];
  verifications: Record<string, OrganizationVerificationRow[]>;
  error?: string;
}> {
  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) {
    return { organizations: [], verifications: {}, error: auth.error };
  }

  const { data: orgs, error } = await auth.supabase
    .from('organizations')
    .select('*')
    .eq('created_by', auth.context.user!.id)
    .order('created_at', { ascending: false });

  if (error) {
    logServerError('getMySubmittedOrganizations', error);
    return {
      organizations: [],
      verifications: {},
      error: toSafeErrorMessage(error, 'Gagal memuat pengajuan organisasi Anda.'),
    };
  }

  const orgIds = (orgs || []).map((o) => o.id);
  const verificationsByOrg: Record<string, OrganizationVerificationRow[]> = {};

  if (orgIds.length > 0) {
    const { data: vers } = await auth.supabase
      .from('organization_verifications')
      .select('*')
      .in('organization_id', orgIds)
      .order('created_at', { ascending: false });

    for (const v of (vers || []) as OrganizationVerificationRow[]) {
      if (!verificationsByOrg[v.organization_id]) verificationsByOrg[v.organization_id] = [];
      verificationsByOrg[v.organization_id].push(v);
    }
  }

  return {
    organizations: (orgs || []) as OrganizationRow[],
    verifications: verificationsByOrg,
  };
}

async function uploadVerificationDocument(
  supabase: ServerSupabaseClient,
  userId: string,
  file: File | null
): Promise<{ path: string | null; error?: string }> {
  if (!file || file.size === 0) {
    return { path: null };
  }

  if (file.size > MAX_VERIFICATION_DOC_BYTES) {
    return { path: null, error: 'Ukuran dokumen pendukung maksimal 10 MB.' };
  }

  if (!ALLOWED_DOCUMENT_MIME_TYPES.includes(file.type as (typeof ALLOWED_DOCUMENT_MIME_TYPES)[number])) {
    return {
      path: null,
      error: 'Format dokumen harus berupa PDF, Word, Excel, atau gambar (PNG/JPG/WEBP).',
    };
  }

  const safeExt = (file.name.split('.').pop() || 'pdf').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;

  const { error: uploadErr } = await supabase.storage
    .from('organization-verifications')
    .upload(path, file, { contentType: file.type, upsert: false });

  if (uploadErr) {
    logServerError('uploadVerificationDocument', uploadErr, { userId });
    return { path: null, error: 'Gagal mengunggah dokumen pendukung. Pastikan bucket penyimpanan siap.' };
  }

  return { path };
}

export async function submitOrganizationAction(
  prevState: OrgActionState | null,
  formData: FormData
): Promise<OrgActionState> {
  void prevState;

  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) {
    return { error: auth.error };
  }

  const parsed = validateOrganizationPayload(formData);
  if (!parsed.valid) {
    return { error: parsed.error };
  }

  const notesCheck = validateStringField(formData.get('supportingNotes'), 'Catatan verifikasi', {
    required: false,
    maxLength: 1000,
  });
  if (!notesCheck.valid) return { error: notesCheck.error };

  const userId = auth.context.user!.id;

  // Prevent duplicate organization name or slug
  const { data: duplicate } = await auth.supabase
    .from('organizations')
    .select('id, name')
    .or(`slug.eq.${parsed.data.slug},name.ilike.${parsed.data.name}`)
    .maybeSingle();

  if (duplicate) {
    return {
      error: `Organisasi dengan nama atau slug serupa ("${duplicate.name}") sudah terdaftar atau sedang menunggu verifikasi.`,
    };
  }

  const docFile = formData.get('supportingDocument') as File | null;
  const docUpload = await uploadVerificationDocument(auth.supabase, userId, docFile);
  if (docUpload.error) {
    return { error: docUpload.error };
  }

  const { data: createdOrg, error: insertErr } = await auth.supabase
    .from('organizations')
    .insert({
      ...parsed.data,
      verification_status: 'pending',
      publication_status: 'draft',
      created_by: userId,
    })
    .select('*')
    .single();

  if (insertErr || !createdOrg) {
    logServerError('submitOrganizationAction:insert', insertErr, { userId });
    return {
      error: toSafeErrorMessage(insertErr, 'Gagal mengajukan pendaftaran organisasi.'),
    };
  }

  const { error: verErr } = await auth.supabase.from('organization_verifications').insert({
    organization_id: createdOrg.id,
    submitted_by: userId,
    supporting_document_path: docUpload.path,
    supporting_notes: notesCheck.value || null,
    status: 'pending',
  });

  if (verErr) {
    logServerError('submitOrganizationAction:verification', verErr, { orgId: createdOrg.id });
  }

  await writeAuditLog(auth.supabase, {
    organizationId: createdOrg.id,
    actorId: userId,
    action: 'organization_submitted',
    targetType: 'organization',
    targetId: createdOrg.id,
    metadata: { name: createdOrg.name, category: createdOrg.category },
  });

  revalidatePath('/organisasi/daftar');
  revalidatePath('/admin/organizations');

  return {
    success: true,
    organizationId: createdOrg.id,
    message: `Pengajuan organisasi "${createdOrg.name}" berhasil dikirim dan menunggu peninjauan Administrator Platform.`,
  };
}

export async function resubmitOrganizationAction(
  prevState: OrgActionState | null,
  formData: FormData
): Promise<OrgActionState> {
  void prevState;

  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) return { error: auth.error };

  const organizationId = String(formData.get('organizationId') || '').trim();
  if (!isValidUuid(organizationId)) {
    return { error: 'ID organisasi tidak valid.' };
  }

  const userId = auth.context.user!.id;
  const { data: existing } = await auth.supabase
    .from('organizations')
    .select('*')
    .eq('id', organizationId)
    .maybeSingle();

  if (!existing || existing.created_by !== userId) {
    return { error: 'Pengajuan organisasi tidak ditemukan atau Anda bukan pengaju aslinya.' };
  }

  if (existing.verification_status !== 'rejected') {
    return { error: 'Hanya pengajuan yang berstatus ditolak yang dapat diajukan ulang.' };
  }

  const parsed = validateOrganizationPayload(formData);
  if (!parsed.valid) return { error: parsed.error };

  const notesCheck = validateStringField(formData.get('supportingNotes'), 'Catatan verifikasi', {
    required: false,
    maxLength: 1000,
  });
  if (!notesCheck.valid) return { error: notesCheck.error };

  const docFile = formData.get('supportingDocument') as File | null;
  const docUpload = await uploadVerificationDocument(auth.supabase, userId, docFile);
  if (docUpload.error) return { error: docUpload.error };

  // Use admin client if available to reset verification_status from rejected -> pending cleanly,
  // or fall back to user client (RLS allows creator with rejected status to update to pending).
  const writer = createAdminClient() || auth.supabase;

  const { error: updateErr } = await writer
    .from('organizations')
    .update({
      ...parsed.data,
      verification_status: 'pending',
      rejection_reason: null,
    })
    .eq('id', organizationId);

  if (updateErr) {
    logServerError('resubmitOrganizationAction', updateErr, { organizationId });
    return { error: toSafeErrorMessage(updateErr, 'Gagal mengajukan ulang organisasi.') };
  }

  await auth.supabase.from('organization_verifications').insert({
    organization_id: organizationId,
    submitted_by: userId,
    supporting_document_path: docUpload.path,
    supporting_notes: notesCheck.value || 'Pengajuan ulang setelah revisi.',
    status: 'pending',
  });

  await writeAuditLog(auth.supabase, {
    organizationId,
    actorId: userId,
    action: 'organization_resubmitted',
    targetType: 'organization',
    targetId: organizationId,
  });

  revalidatePath('/organisasi/daftar');
  revalidatePath('/admin/organizations');

  return {
    success: true,
    organizationId,
    message: 'Pengajuan ulang organisasi berhasil dikirim untuk ditinjau kembali.',
  };
}

// ==============================================================================
// 3. Organization Dashboard & Management (Scoped Permissions)
// ==============================================================================
export async function getOrganizationDashboardData(organizationId: string): Promise<{
  organization: OrganizationRow | null;
  divisions: OrganizationDivisionRow[];
  activities: OrganizationActivityRow[];
  verifications: OrganizationVerificationRow[];
  auditLogs: Record<string, unknown>[];
  userRole: string | null;
  error?: string;
}> {
  if (!isValidUuid(organizationId)) {
    return {
      organization: null,
      divisions: [],
      activities: [],
      verifications: [],
      auditLogs: [],
      userRole: null,
      error: 'ID organisasi tidak valid.',
    };
  }

  const auth = await requirePermission('organization.view', {
    organizationId,
    actionName: 'getOrganizationDashboardData',
  });

  if (!auth.authorized) {
    return {
      organization: null,
      divisions: [],
      activities: [],
      verifications: [],
      auditLogs: [],
      userRole: null,
      error: auth.error,
    };
  }

  const membership = auth.context.organizationMemberships.find(
    (m) => m.organizationId === organizationId
  );

  const [orgRes, divRes, actRes, verRes, logRes] = await Promise.all([
    auth.supabase.from('organizations').select('*').eq('id', organizationId).maybeSingle(),
    auth.supabase
      .from('organization_divisions')
      .select('*')
      .eq('organization_id', organizationId)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    auth.supabase
      .from('organization_activities')
      .select('*')
      .eq('organization_id', organizationId)
      .order('activity_date', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false }),
    auth.supabase
      .from('organization_verifications')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false }),
    auth.supabase
      .from('organization_audit_logs')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  if (orgRes.error || !orgRes.data) {
    return {
      organization: null,
      divisions: [],
      activities: [],
      verifications: [],
      auditLogs: [],
      userRole: null,
      error: 'Organisasi tidak ditemukan.',
    };
  }

  return {
    organization: orgRes.data as OrganizationRow,
    divisions: (divRes.data || []) as OrganizationDivisionRow[],
    activities: (actRes.data || []) as OrganizationActivityRow[],
    verifications: (verRes.data || []) as OrganizationVerificationRow[],
    auditLogs: logRes.data || [],
    userRole: auth.context.isPlatformAdmin ? 'platform_admin' : membership?.role || null,
  };
}

export async function updateOrganizationProfileAction(
  prevState: OrgActionState | null,
  formData: FormData
): Promise<OrgActionState> {
  void prevState;

  const organizationId = String(formData.get('organizationId') || '').trim();
  if (!isValidUuid(organizationId)) return { error: 'ID organisasi tidak valid.' };

  const auth = await requirePermission('organization.update', {
    organizationId,
    actionName: 'updateOrganizationProfileAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const { data: currentOrg } = await auth.supabase
    .from('organizations')
    .select('id, slug, verification_status')
    .eq('id', organizationId)
    .maybeSingle();

  if (!currentOrg) return { error: 'Organisasi tidak ditemukan.' };

  const parsed = validateOrganizationPayload(formData);
  if (!parsed.valid) return { error: parsed.error };

  const requestedPub = String(formData.get('publicationStatus') || 'published').trim();
  const publicationStatus =
    requestedPub === 'draft' || requestedPub === 'archived' || requestedPub === 'published'
      ? requestedPub
      : 'published';

  if (publicationStatus === 'published' && currentOrg.verification_status !== 'verified') {
    return { error: 'Hanya organisasi terverifikasi yang dapat dipublikasikan ke direktori publik.' };
  }

  const { error: updateErr } = await auth.supabase
    .from('organizations')
    .update({
      name: parsed.data.name,
      short_description: parsed.data.short_description,
      full_description: parsed.data.full_description,
      category: parsed.data.category,
      organization_type: parsed.data.organization_type,
      vision: parsed.data.vision,
      mission: parsed.data.mission,
      contact_email: parsed.data.contact_email,
      instagram_url: parsed.data.instagram_url,
      website_url: parsed.data.website_url,
      campus: parsed.data.campus,
      publication_status: publicationStatus,
    })
    .eq('id', organizationId);

  if (updateErr) {
    logServerError('updateOrganizationProfileAction', updateErr, { organizationId });
    return { error: toSafeErrorMessage(updateErr, 'Gagal memperbarui profil organisasi.') };
  }

  await writeAuditLog(auth.supabase, {
    organizationId,
    actorId: auth.context.user!.id,
    action: 'organization_profile_updated',
    targetType: 'organization',
    targetId: organizationId,
  });

  revalidatePath('/organisasi');
  revalidatePath(`/organisasi/${currentOrg.slug}`);
  revalidatePath(`/organization/${organizationId}/dashboard`);

  return { success: true, message: 'Profil organisasi berhasil diperbarui.' };
}

export async function uploadOrganizationMediaAction(formData: FormData): Promise<{
  success?: boolean;
  url?: string;
  error?: string;
}> {
  const organizationId = String(formData.get('organizationId') || '').trim();
  const kind = String(formData.get('kind') || '').trim(); // 'logo' | 'cover'
  const file = formData.get('file') as File | null;

  if (!isValidUuid(organizationId)) return { error: 'ID organisasi tidak valid.' };
  if (kind !== 'logo' && kind !== 'cover') return { error: 'Tipe media tidak valid.' };

  const auth = await requirePermission('organization.update', {
    organizationId,
    actionName: 'uploadOrganizationMediaAction',
  });
  if (!auth.authorized) return { error: auth.error };

  if (!file || file.size === 0) return { error: 'Pilih berkas gambar terlebih dahulu.' };
  if (file.size > Math.min(MAX_ASSET_IMAGE_BYTES, MAX_IMAGE_SIZE_BYTES)) {
    return { error: 'Ukuran gambar maksimal 5 MB.' };
  }
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return { error: 'Format gambar harus PNG, JPG, atau WEBP.' };
  }

  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const filePath = `${organizationId}/${kind}-${Date.now()}.${ext}`;

  const { error: uploadErr } = await auth.supabase.storage
    .from('organization-assets')
    .upload(filePath, file, { contentType: file.type, upsert: true });

  if (uploadErr) {
    logServerError('uploadOrganizationMediaAction', uploadErr, { organizationId, kind });
    return { error: 'Gagal mengunggah gambar ke penyimpanan.' };
  }

  const { data: urlData } = auth.supabase.storage
    .from('organization-assets')
    .getPublicUrl(filePath);

  const publicUrl = urlData.publicUrl;
  const column = kind === 'logo' ? 'logo_url' : 'cover_image_url';

  const { error: updateErr } = await auth.supabase
    .from('organizations')
    .update({ [column]: publicUrl })
    .eq('id', organizationId);

  if (updateErr) {
    logServerError('uploadOrganizationMediaAction:update', updateErr, { organizationId });
    return { error: 'Gambar terunggah, namun gagal menyimpan tautan ke profil organisasi.' };
  }

  await writeAuditLog(auth.supabase, {
    organizationId,
    actorId: auth.context.user!.id,
    action: `organization_${kind}_updated`,
    targetType: 'organization',
    targetId: organizationId,
  });

  revalidatePath('/organisasi');
  revalidatePath(`/organization/${organizationId}/dashboard`);

  return { success: true, url: publicUrl };
}

export async function upsertDivisionAction(formData: FormData): Promise<OrgActionState> {
  const organizationId = String(formData.get('organizationId') || '').trim();
  const divisionId = String(formData.get('divisionId') || '').trim();

  if (!isValidUuid(organizationId)) return { error: 'ID organisasi tidak valid.' };

  const auth = await requirePermission('organization.update', {
    organizationId,
    actionName: 'upsertDivisionAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const name = validateStringField(formData.get('name'), 'Nama divisi', {
    minLength: 2,
    maxLength: 100,
  });
  if (!name.valid) return { error: name.error };

  const description = validateStringField(formData.get('description'), 'Deskripsi divisi', {
    required: false,
    maxLength: 1000,
  });
  if (!description.valid) return { error: description.error };

  const leadName = validateStringField(formData.get('leadName'), 'Ketua divisi', {
    required: false,
    maxLength: 120,
  });
  if (!leadName.valid) return { error: leadName.error };

  const slug = slugifyOrganizationName(name.value) || `divisi-${Date.now()}`;
  const sortOrder = Number(formData.get('sortOrder') || 0) || 0;

  if (divisionId && isValidUuid(divisionId)) {
    const { error } = await auth.supabase
      .from('organization_divisions')
      .update({
        name: name.value,
        slug,
        description: description.value,
        lead_name: leadName.value || null,
        sort_order: sortOrder,
      })
      .eq('id', divisionId)
      .eq('organization_id', organizationId);

    if (error) {
      return { error: toSafeErrorMessage(error, 'Gagal memperbarui divisi.') };
    }
  } else {
    const { error } = await auth.supabase.from('organization_divisions').insert({
      organization_id: organizationId,
      name: name.value,
      slug,
      description: description.value,
      lead_name: leadName.value || null,
      sort_order: sortOrder,
    });

    if (error) {
      return { error: toSafeErrorMessage(error, 'Gagal menambahkan divisi.') };
    }
  }

  revalidatePath(`/organization/${organizationId}/dashboard`);
  return { success: true, message: 'Divisi berhasil disimpan.' };
}

export async function deleteDivisionAction(
  organizationId: string,
  divisionId: string
): Promise<OrgActionState> {
  if (!isValidUuid(organizationId) || !isValidUuid(divisionId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('organization.update', {
    organizationId,
    actionName: 'deleteDivisionAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const { error } = await auth.supabase
    .from('organization_divisions')
    .delete()
    .eq('id', divisionId)
    .eq('organization_id', organizationId);

  if (error) return { error: toSafeErrorMessage(error, 'Gagal menghapus divisi.') };

  revalidatePath(`/organization/${organizationId}/dashboard`);
  return { success: true, message: 'Divisi berhasil dihapus.' };
}

export async function upsertActivityAction(formData: FormData): Promise<OrgActionState> {
  const organizationId = String(formData.get('organizationId') || '').trim();
  const activityId = String(formData.get('activityId') || '').trim();

  if (!isValidUuid(organizationId)) return { error: 'ID organisasi tidak valid.' };

  const auth = await requirePermission('organization.update', {
    organizationId,
    actionName: 'upsertActivityAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const title = validateStringField(formData.get('title'), 'Judul kegiatan', {
    minLength: 3,
    maxLength: 150,
  });
  if (!title.valid) return { error: title.error };

  const activityType = String(formData.get('activityType') || 'activity').trim();
  if (!VALID_ACTIVITY_TYPES.has(activityType)) {
    return { error: 'Tipe kegiatan tidak valid.' };
  }

  const description = validateStringField(formData.get('description'), 'Deskripsi', {
    required: false,
    maxLength: 2000,
  });
  if (!description.valid) return { error: description.error };

  const location = validateStringField(formData.get('location'), 'Lokasi', {
    required: false,
    maxLength: 150,
  });
  if (!location.valid) return { error: location.error };

  const activityDateRaw = String(formData.get('activityDate') || '').trim();
  const activityDate = /^\d{4}-\d{2}-\d{2}$/.test(activityDateRaw) ? activityDateRaw : null;

  const payload = {
    title: title.value,
    activity_type: activityType as OrganizationActivityType,
    description: description.value,
    activity_date: activityDate,
    location: location.value || null,
    is_published: formData.get('isPublished') !== 'false',
  };

  if (activityId && isValidUuid(activityId)) {
    const { error } = await auth.supabase
      .from('organization_activities')
      .update(payload)
      .eq('id', activityId)
      .eq('organization_id', organizationId);

    if (error) return { error: toSafeErrorMessage(error, 'Gagal memperbarui kegiatan.') };
  } else {
    const { error } = await auth.supabase.from('organization_activities').insert({
      ...payload,
      organization_id: organizationId,
      created_by: auth.context.user!.id,
    });

    if (error) return { error: toSafeErrorMessage(error, 'Gagal menambahkan kegiatan.') };
  }

  revalidatePath(`/organization/${organizationId}/dashboard`);
  return { success: true, message: 'Kegiatan/prestasi berhasil disimpan.' };
}

export async function deleteActivityAction(
  organizationId: string,
  activityId: string
): Promise<OrgActionState> {
  if (!isValidUuid(organizationId) || !isValidUuid(activityId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('organization.update', {
    organizationId,
    actionName: 'deleteActivityAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const { error } = await auth.supabase
    .from('organization_activities')
    .delete()
    .eq('id', activityId)
    .eq('organization_id', organizationId);

  if (error) return { error: toSafeErrorMessage(error, 'Gagal menghapus kegiatan.') };

  revalidatePath(`/organization/${organizationId}/dashboard`);
  return { success: true, message: 'Kegiatan berhasil dihapus.' };
}

// ==============================================================================
// 4. Platform Admin Organization Verification
// ==============================================================================
export async function getAdminOrganizationsData(): Promise<{
  organizations: OrganizationRow[];
  verifications: OrganizationVerificationRow[];
  error?: string;
}> {
  const auth = await requirePlatformAdmin('getAdminOrganizationsData');
  if (!auth.authorized) {
    return { organizations: [], verifications: [], error: auth.error };
  }

  const [orgRes, verRes] = await Promise.all([
    auth.supabase.from('organizations').select('*').order('created_at', { ascending: false }),
    auth.supabase
      .from('organization_verifications')
      .select('*')
      .order('created_at', { ascending: false }),
  ]);

  if (orgRes.error) {
    logServerError('getAdminOrganizationsData', orgRes.error);
    return {
      organizations: [],
      verifications: [],
      error: toSafeErrorMessage(orgRes.error, 'Gagal memuat daftar organisasi.'),
    };
  }

  return {
    organizations: (orgRes.data || []) as OrganizationRow[],
    verifications: (verRes.data || []) as OrganizationVerificationRow[],
  };
}

export async function getVerificationDocumentSignedUrlAction(
  documentPath: string
): Promise<{ url?: string; error?: string }> {
  const auth = await requirePlatformAdmin('getVerificationDocumentSignedUrlAction');
  if (!auth.authorized) return { error: auth.error };

  if (!documentPath || documentPath.includes('..')) {
    return { error: 'Path dokumen tidak valid.' };
  }

  const { data, error } = await auth.supabase.storage
    .from('organization-verifications')
    .createSignedUrl(documentPath, 120);

  if (error || !data?.signedUrl) {
    return { error: 'Gagal membuat tautan dokumen sementara.' };
  }

  return { url: data.signedUrl };
}

export async function approveOrganizationAction(organizationId: string): Promise<OrgActionState> {
  if (!isValidUuid(organizationId)) return { error: 'ID organisasi tidak valid.' };

  const auth = await requirePlatformAdmin('approveOrganizationAction');
  if (!auth.authorized) return { error: auth.error };

  const adminId = auth.context.user!.id;

  const { data: org, error: orgErr } = await auth.supabase
    .from('organizations')
    .select('*')
    .eq('id', organizationId)
    .maybeSingle();

  if (orgErr || !org) {
    return { error: 'Organisasi tidak ditemukan.' };
  }

  const now = new Date().toISOString();

  const { error: updateErr } = await auth.supabase
    .from('organizations')
    .update({
      verification_status: 'verified',
      publication_status: 'published',
      rejection_reason: null,
      verified_at: now,
      verified_by: adminId,
    })
    .eq('id', organizationId);

  if (updateErr) {
    logServerError('approveOrganizationAction:update', updateErr, { organizationId });
    return { error: toSafeErrorMessage(updateErr, 'Gagal menyetujui organisasi.') };
  }

  // Grant owner role to submitting user
  const { error: memberErr } = await auth.supabase.from('organization_members').upsert(
    {
      organization_id: organizationId,
      user_id: org.created_by,
      role: 'owner',
      membership_status: 'active',
      invited_by: adminId,
      joined_at: now,
    },
    { onConflict: 'organization_id,user_id', ignoreDuplicates: true }
  );

  if (memberErr) {
    // Fallback insert if partial unique index does not match upsert inference
    const { data: existingMember } = await auth.supabase
      .from('organization_members')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('user_id', org.created_by)
      .eq('membership_status', 'active')
      .maybeSingle();

    if (!existingMember) {
      await auth.supabase.from('organization_members').insert({
        organization_id: organizationId,
        user_id: org.created_by,
        role: 'owner',
        membership_status: 'active',
        invited_by: adminId,
        joined_at: now,
      });
    }
  }

  await auth.supabase
    .from('organization_verifications')
    .update({
      status: 'approved',
      reviewed_by: adminId,
      reviewed_at: now,
      rejection_reason: null,
    })
    .eq('organization_id', organizationId)
    .eq('status', 'pending');

  await writeAuditLog(auth.supabase, {
    organizationId,
    actorId: adminId,
    action: 'organization_approved',
    targetType: 'organization',
    targetId: organizationId,
    metadata: { ownerUserId: org.created_by },
  });

  logSecurityEvent('organization_verified', { organizationId, adminId });
  revalidatePath('/organisasi');
  revalidatePath(`/organisasi/${org.slug}`);
  revalidatePath('/admin/organizations');
  revalidatePath('/profile');

  return { success: true, message: `Organisasi "${org.name}" disetujui dan dipublikasikan.` };
}

export async function rejectOrganizationAction(
  organizationId: string,
  reason: string
): Promise<OrgActionState> {
  if (!isValidUuid(organizationId)) return { error: 'ID organisasi tidak valid.' };

  const auth = await requirePlatformAdmin('rejectOrganizationAction');
  if (!auth.authorized) return { error: auth.error };

  const reasonCheck = validateStringField(reason, 'Alasan penolakan', {
    minLength: 5,
    maxLength: 1000,
  });
  if (!reasonCheck.valid) return { error: reasonCheck.error };

  const adminId = auth.context.user!.id;
  const now = new Date().toISOString();

  const { error: updateErr } = await auth.supabase
    .from('organizations')
    .update({
      verification_status: 'rejected',
      publication_status: 'draft',
      rejection_reason: reasonCheck.value,
      verified_at: null,
      verified_by: null,
    })
    .eq('id', organizationId);

  if (updateErr) {
    return { error: toSafeErrorMessage(updateErr, 'Gagal menolak pengajuan organisasi.') };
  }

  await auth.supabase
    .from('organization_verifications')
    .update({
      status: 'rejected',
      rejection_reason: reasonCheck.value,
      reviewed_by: adminId,
      reviewed_at: now,
    })
    .eq('organization_id', organizationId)
    .eq('status', 'pending');

  await writeAuditLog(auth.supabase, {
    organizationId,
    actorId: adminId,
    action: 'organization_rejected',
    targetType: 'organization',
    targetId: organizationId,
    metadata: { reason: reasonCheck.value },
  });

  revalidatePath('/admin/organizations');
  revalidatePath('/organisasi/daftar');

  return { success: true, message: 'Pengajuan organisasi ditolak dengan alasan tercatat.' };
}
