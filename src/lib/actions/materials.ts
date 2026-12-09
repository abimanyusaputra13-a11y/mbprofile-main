'use server';

import { connection } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient, createAdminClient, createPublicClient } from '@/lib/supabase/server';
import { getAuthContext, requirePermission } from '@/lib/auth';
import { logSecurityEvent, logServerError, toSafeErrorMessage } from '@/lib/errors';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  MAX_UPLOAD_SIZE_BYTES,
  isSafeHttpOrRelativeUrl,
  isValidUuid,
  sanitizeStorageFilename,
  validateFileUpload,
  validateNumberRange,
  validateStringField,
} from '@/lib/validation';
import { Resource, ResourceType, FileFormat, TimeframeFilter } from '@/types';
import { mockResources } from '@/data/resources';

export interface MaterialInput {
  title: string;
  courseCode: string;
  courseName: string;
  semester: number;
  type: ResourceType;
  academicYear: string;
  fileFormat: FileFormat;
  fileSize: string;
  author: string;
  description: string;
  sampleUrl?: string;
  tags: string[];
  isPublished?: boolean;
}

export interface AdminMaterialItem extends Resource {
  viewsToday: number;
  viewsWeek: number;
  viewsMonth: number;
}

interface LearningMaterialRow {
  id: string;
  title: string;
  course_code: string;
  course_name: string;
  semester: number;
  type: string;
  academic_year: string;
  file_format: string;
  file_size: string;
  author: string;
  description: string;
  sample_url: string | null;
  tags: string[] | null;
  is_published: boolean;
  verification_status: 'PENDING' | 'APPROVED' | 'REJECTED' | null;
  download_count: number;
  total_views: number;
  timeframe_views?: number | string | null;
  created_at: string;
  updated_at?: string;
}

interface MaterialViewRow {
  material_id: string;
  viewed_at: string;
}

/**
 * Public action: Fetch all approved and published materials from learning_materials.
 */
export async function getPublicPublishedMaterials(): Promise<{
  data: Resource[];
  error?: string;
  isLiveDb: boolean;
}> {
  await connection();
  try {
    const supabase = createPublicClient();

    if (!supabase) {
      return { data: [], isLiveDb: false };
    }

    const { data: rawMaterials, error: matError } = await supabase
      .from('learning_materials')
      .select('*')
      .eq('is_published', true)
      .order('created_at', { ascending: false });

    if (matError) {
      logServerError('getPublicPublishedMaterials', matError);
      return {
        data: [],
        error: toSafeErrorMessage(matError, 'Gagal memuat materi dari database.'),
        isLiveDb: true,
      };
    }

    const mapped: Resource[] = ((rawMaterials || []) as LearningMaterialRow[]).map((row) =>
      mapLearningMaterialRow(row, row.total_views)
    );

    return { data: mapped, isLiveDb: true };
  } catch (err: unknown) {
    logServerError('getPublicPublishedMaterials', err);
    return {
      data: [],
      error: toSafeErrorMessage(err, 'Gagal memuat materi dari database.'),
      isLiveDb: false,
    };
  }
}

/**
 * Fetch popular materials filtered and sorted by visit count in a timeframe.
 */
export async function getPopularMaterials(
  timeframe: TimeframeFilter = 'all',
  limit = 6
): Promise<{ data: Resource[]; error?: string; isLiveDb: boolean }> {
  await connection();
  const safeLimit = Math.min(Math.max(1, Math.floor(limit || 6)), 50);

  try {
    const supabase = createPublicClient();

    if (!supabase) {
      return {
        data: getMockPopularMaterials(timeframe, safeLimit),
        isLiveDb: false,
      };
    }

    const { data: rpcData, error: rpcError } = await supabase.rpc('get_popular_materials', {
      timeframe,
      item_limit: safeLimit,
    });

    if (!rpcError && rpcData && rpcData.length > 0) {
      const resources: Resource[] = (rpcData as LearningMaterialRow[]).map((row) =>
        mapLearningMaterialRow(row, Number(row.timeframe_views || 0))
      );
      return { data: resources, isLiveDb: true };
    }

    const { data: rawMaterials, error: matError } = await supabase
      .from('learning_materials')
      .select('*')
      .eq('is_published', true)
      .order('total_views', { ascending: false })
      .limit(safeLimit);

    if (matError || !rawMaterials || rawMaterials.length === 0) {
      return {
        data: getMockPopularMaterials(timeframe, safeLimit),
        isLiveDb: false,
      };
    }

    const mapped: Resource[] = (rawMaterials as LearningMaterialRow[]).map((row) =>
      mapLearningMaterialRow(row, row.total_views)
    );

    return { data: mapped, isLiveDb: true };
  } catch (err: unknown) {
    logServerError('getPopularMaterials', err);
    return {
      data: getMockPopularMaterials(timeframe, safeLimit),
      error: toSafeErrorMessage(err, 'Gagal memuat materi populer.'),
      isLiveDb: false,
    };
  }
}

/**
 * Record a visit to a published material.
 */
export async function recordMaterialVisit(
  materialId: string
): Promise<{ success: boolean; error?: string }> {
  if (!isValidUuid(materialId)) {
    return { success: false, error: 'ID materi tidak valid.' };
  }

  try {
    const adminClient = createAdminClient();
    const publicClient = createPublicClient();
    const supabase = adminClient || publicClient;

    if (!supabase) {
      return { success: true };
    }

    // Only record views for published materials
    const { data: material, error: checkErr } = await supabase
      .from('learning_materials')
      .select('id, total_views, is_published')
      .eq('id', materialId)
      .eq('is_published', true)
      .maybeSingle();

    if (checkErr || !material) {
      return { success: false, error: 'Materi tidak ditemukan.' };
    }

    const { error: rpcError } = await supabase.rpc('record_material_view', {
      p_material_id: materialId,
    });

    if (rpcError) {
      await supabase.from('material_views').insert({
        material_id: materialId,
        viewed_at: new Date().toISOString(),
      });

      await supabase
        .from('learning_materials')
        .update({ total_views: (material.total_views || 0) + 1 })
        .eq('id', materialId);
    }

    revalidatePath('/');
    return { success: true };
  } catch (err: unknown) {
    logServerError('recordMaterialVisit', err, { materialId });
    return { success: false, error: toSafeErrorMessage(err, 'Gagal mencatat kunjungan.') };
  }
}

/**
 * Fetch all materials with timeframe analytics for Admin.
 */
export async function getAdminMaterials(): Promise<{ data: AdminMaterialItem[]; error?: string }> {
  const auth = await requirePermission('materials:manage', {
    actionName: 'getAdminMaterials',
  });
  if (!auth.authorized) {
    return { data: [], error: auth.error };
  }

  try {
    const { data: materials, error: matError } = await auth.supabase
      .from('learning_materials')
      .select('*')
      .order('created_at', { ascending: false });

    if (matError) {
      logServerError('getAdminMaterials', matError);
      return { data: [], error: toSafeErrorMessage(matError, 'Gagal memuat daftar materi.') };
    }

    const past30Days = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const past7Days = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const past24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const { data: viewsData } = await auth.supabase
      .from('material_views')
      .select('material_id, viewed_at')
      .gte('viewed_at', past30Days);

    const viewsList = (viewsData || []) as MaterialViewRow[];

    const result: AdminMaterialItem[] = ((materials || []) as LearningMaterialRow[]).map((m) => {
      const matViews = viewsList.filter((v) => v.material_id === m.id);
      const viewsToday = matViews.filter((v) => v.viewed_at >= past24Hours).length;
      const viewsWeek = matViews.filter((v) => v.viewed_at >= past7Days).length;
      const viewsMonth = matViews.length;

      return {
        ...mapLearningMaterialRow(m),
        viewsToday,
        viewsWeek,
        viewsMonth,
      };
    });

    return { data: result };
  } catch (err: unknown) {
    logServerError('getAdminMaterials', err);
    return { data: [], error: toSafeErrorMessage(err, 'Gagal memuat daftar materi.') };
  }
}

/**
 * Admin action: create a new learning material
 */
export async function createMaterial(
  input: MaterialInput
): Promise<{ success: boolean; data?: LearningMaterialRow; error?: string }> {
  const auth = await requirePermission('materials:manage', {
    actionName: 'createMaterial',
  });
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  const titleCheck = validateStringField(input.title, 'Judul materi', { maxLength: 255 });
  if (!titleCheck.valid) return { success: false, error: titleCheck.error };

  const codeCheck = validateStringField(input.courseCode, 'Kode mata kuliah', { maxLength: 30 });
  if (!codeCheck.valid) return { success: false, error: codeCheck.error };

  const courseNameCheck = validateStringField(input.courseName, 'Nama mata kuliah', { maxLength: 255 });
  if (!courseNameCheck.valid) return { success: false, error: courseNameCheck.error };

  const authorCheck = validateStringField(input.author, 'Penulis/kontributor', { maxLength: 150 });
  if (!authorCheck.valid) return { success: false, error: authorCheck.error };

  const semesterCheck = validateNumberRange(input.semester, 'Semester', {
    min: 1,
    max: 8,
    integer: true,
    required: true,
  });
  if (!semesterCheck.valid || semesterCheck.value === null) {
    return { success: false, error: semesterCheck.valid ? 'Semester wajib diisi.' : semesterCheck.error };
  }

  const sampleUrl = input.sampleUrl?.trim() || '';
  if (sampleUrl && (sampleUrl.startsWith('http') || sampleUrl.startsWith('/')) && !isSafeHttpOrRelativeUrl(sampleUrl)) {
    return { success: false, error: 'Tautan berkas tidak aman.' };
  }

  try {
    const isPub = input.isPublished ?? true;
    const { data, error } = await auth.supabase
      .from('learning_materials')
      .insert({
        title: titleCheck.value,
        course_code: codeCheck.value,
        course_name: courseNameCheck.value,
        semester: semesterCheck.value,
        type: input.type,
        academic_year: input.academicYear.trim(),
        file_format: input.fileFormat,
        file_size: input.fileSize.trim(),
        author: authorCheck.value,
        description: input.description.trim(),
        sample_url: sampleUrl,
        tags: Array.isArray(input.tags) ? input.tags : [],
        is_published: isPub,
        verification_status: isPub ? 'APPROVED' : 'PENDING',
      })
      .select()
      .single();

    if (error) {
      logServerError('createMaterial', error, { userId: auth.context.user?.id });
      return { success: false, error: toSafeErrorMessage(error, 'Gagal menambahkan materi.') };
    }

    revalidatePath('/');
    revalidatePath('/materi-soal');
    revalidatePath('/admin/materials');
    return { success: true, data: data as LearningMaterialRow };
  } catch (err: unknown) {
    logServerError('createMaterial', err);
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menambahkan materi.') };
  }
}

/**
 * Public action: submit student/contributor material from /materi-soal.
 * Validates file type & size and forces is_published = false, verification_status = 'PENDING'.
 */
export async function submitPublicMaterial(
  formData: FormData
): Promise<{ success: boolean; data?: LearningMaterialRow; error?: string }> {
  try {
    const titleCheck = validateStringField(formData.get('title'), 'Judul materi', { maxLength: 255 });
    if (!titleCheck.valid) return { success: false, error: titleCheck.error };

    const courseNameCheck = validateStringField(formData.get('courseName'), 'Mata kuliah', { maxLength: 255 });
    if (!courseNameCheck.valid) return { success: false, error: courseNameCheck.error };

    const authorCheck = validateStringField(formData.get('author'), 'Nama kontributor', { maxLength: 150 });
    if (!authorCheck.valid) return { success: false, error: authorCheck.error };

    const type = ((formData.get('type') as ResourceType) || 'Catatan Kuliah');

    const fileCheck = validateFileUpload(formData.get('file') as File | null, {
      label: 'Berkas materi',
      allowedMimeTypes: ALLOWED_DOCUMENT_MIME_TYPES,
      maxSizeBytes: MAX_UPLOAD_SIZE_BYTES,
      required: false,
    });
    if (!fileCheck.valid) return { success: false, error: fileCheck.error };

    const adminClient = createAdminClient();
    const supabase = adminClient || (await createClient());

    if (!supabase) {
      return { success: false, error: 'Database Supabase tidak terhubung.' };
    }

    let courseCode = 'MB1000';
    let semester = 1;

    try {
      const { data: matchedCourse } = await supabase
        .from('courses')
        .select('code, semester')
        .ilike('name', courseNameCheck.value)
        .maybeSingle();

      if (matchedCourse) {
        courseCode = matchedCourse.code || courseCode;
        semester = matchedCourse.semester || semester;
      }
    } catch {
      // Use fallback defaults if courses query fails
    }

    let fileFormat: FileFormat = 'PDF';
    let fileSize = '3.5 MB';
    let sampleUrl = '';
    let uploadedStoragePath: string | null = null;

    if (fileCheck.file) {
      const file = fileCheck.file;
      const ext = file.name.split('.').pop()?.toUpperCase() || 'PDF';
      if (['PDF', 'DOCX', 'DOC', 'XLSX', 'XLS', 'ZIP', 'IPYNB'].includes(ext)) {
        fileFormat = (ext === 'DOC' ? 'DOCX' : ext === 'XLS' ? 'XLSX' : ext) as FileFormat;
      }
      fileSize = `${(file.size / (1024 * 1024)).toFixed(1)} MB`;

      const sanitizedName = sanitizeStorageFilename(file.name);
      const storagePath = `materials/${Date.now()}_${sanitizedName}`;

      const buffer = Buffer.from(await file.arrayBuffer());
      const { error: uploadError } = await supabase.storage
        .from('course-attachments')
        .upload(storagePath, buffer, {
          contentType: file.type,
          upsert: false,
        });

      if (uploadError) {
        logServerError('submitPublicMaterial:upload', uploadError);
        return { success: false, error: 'Gagal mengunggah berkas materi.' };
      }

      sampleUrl = storagePath;
      uploadedStoragePath = storagePath;
    }

    const { data, error: insertError } = await supabase
      .from('learning_materials')
      .insert({
        title: titleCheck.value,
        course_code: courseCode,
        course_name: courseNameCheck.value,
        semester,
        type,
        academic_year: '2025/2026',
        file_format: fileFormat,
        file_size: fileSize,
        author: authorCheck.value,
        description: `Materi kontribusi dari ${authorCheck.value} untuk mata kuliah ${courseNameCheck.value}.`,
        sample_url: sampleUrl,
        tags: [courseNameCheck.value, type],
        is_published: false,
        verification_status: 'PENDING',
      })
      .select()
      .single();

    if (insertError) {
      logServerError('submitPublicMaterial:insert', insertError);
      if (uploadedStoragePath) {
        await supabase.storage.from('course-attachments').remove([uploadedStoragePath]);
      }
      return { success: false, error: toSafeErrorMessage(insertError, 'Gagal mengirim pengajuan materi.') };
    }

    revalidatePath('/');
    revalidatePath('/materi-soal');
    revalidatePath('/admin/materials');
    return { success: true, data: data as LearningMaterialRow };
  } catch (err: unknown) {
    logServerError('submitPublicMaterial', err);
    return {
      success: false,
      error: toSafeErrorMessage(err, 'Terjadi kesalahan pada server saat mengirim berkas.'),
    };
  }
}

/**
 * Admin action: review and approve or reject a learning material
 */
export async function reviewMaterial(
  id: string,
  newStatus: 'APPROVED' | 'REJECTED'
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('materials:moderate', {
    actionName: 'reviewMaterial',
  });
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  if (!isValidUuid(id)) {
    return { success: false, error: 'ID materi tidak valid.' };
  }

  if (newStatus !== 'APPROVED' && newStatus !== 'REJECTED') {
    return { success: false, error: 'Status kurasi tidak valid.' };
  }

  try {
    const isPublished = newStatus === 'APPROVED';

    const { error } = await auth.supabase
      .from('learning_materials')
      .update({
        verification_status: newStatus,
        is_published: isPublished,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (error) {
      logServerError('reviewMaterial', error, { id, userId: auth.context.user?.id });
      return { success: false, error: toSafeErrorMessage(error, 'Gagal memperbarui status materi.') };
    }

    revalidatePath('/');
    revalidatePath('/materi-soal');
    revalidatePath('/admin/materials');
    return { success: true };
  } catch (err: unknown) {
    logServerError('reviewMaterial', err, { id });
    return { success: false, error: toSafeErrorMessage(err, 'Gagal memperbarui status materi.') };
  }
}

/**
 * Get signed download URL for uploaded material file.
 * Verifies the path belongs to a published learning_material (or caller is platform_admin).
 */
export async function getMaterialDownloadUrl(
  storagePath: string
): Promise<{ url?: string; error?: string }> {
  try {
    const cleanedPath = typeof storagePath === 'string' ? storagePath.trim() : '';
    if (!cleanedPath) {
      return { error: 'Berkas tidak ditemukan.' };
    }

    if (cleanedPath.startsWith('/') || cleanedPath.startsWith('http')) {
      if (!isSafeHttpOrRelativeUrl(cleanedPath)) {
        return { error: 'Tautan berkas tidak aman.' };
      }
      return { url: cleanedPath };
    }

    const publicClient = createPublicClient();
    const adminClient = createAdminClient();
    const lookupClient = publicClient || adminClient;

    if (!lookupClient) {
      return { error: 'Database tidak terhubung.' };
    }

    const { data: publishedRecord } = await lookupClient
      .from('learning_materials')
      .select('id')
      .eq('sample_url', cleanedPath)
      .eq('is_published', true)
      .limit(1)
      .maybeSingle();

    if (!publishedRecord) {
      const { context, supabase: sessionClient } = await getAuthContext();
      if (!context.isPlatformAdmin || !sessionClient) {
        logSecurityEvent('unauthorized_material_download', { storagePath: cleanedPath });
        return { error: 'Akses ditolak: Berkas materi belum dipublikasikan atau tidak ditemukan.' };
      }

      const { data: anyRecord } = await sessionClient
        .from('learning_materials')
        .select('id')
        .eq('sample_url', cleanedPath)
        .limit(1)
        .maybeSingle();

      if (!anyRecord) {
        return { error: 'Berkas materi tidak terdaftar.' };
      }

      const storageClient = adminClient || sessionClient;
      const { data, error } = await storageClient.storage
        .from('course-attachments')
        .createSignedUrl(cleanedPath, 3600);

      if (error || !data) {
        return { error: 'Gagal membuat URL berkas.' };
      }
      return { url: data.signedUrl };
    }

    const storageClient = adminClient || lookupClient;
    const { data, error } = await storageClient.storage
      .from('course-attachments')
      .createSignedUrl(cleanedPath, 3600);

    if (error || !data) {
      return { error: 'Gagal membuat URL berkas.' };
    }

    return { url: data.signedUrl };
  } catch (err: unknown) {
    logServerError('getMaterialDownloadUrl', err);
    return { error: toSafeErrorMessage(err, 'Gagal membuat URL berkas.') };
  }
}

/**
 * Admin action: update an existing material
 */
export async function updateMaterial(
  id: string,
  input: Partial<MaterialInput>
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('materials:manage', {
    actionName: 'updateMaterial',
  });
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  if (!isValidUuid(id)) {
    return { success: false, error: 'ID materi tidak valid.' };
  }

  if (input.semester !== undefined) {
    const semCheck = validateNumberRange(input.semester, 'Semester', {
      min: 1,
      max: 8,
      integer: true,
      required: true,
    });
    if (!semCheck.valid) return { success: false, error: semCheck.error };
  }

  try {
    const updatePayload = buildMaterialUpdatePayload(input);

    const { error } = await auth.supabase
      .from('learning_materials')
      .update(updatePayload)
      .eq('id', id);

    if (error) {
      logServerError('updateMaterial', error, { id, userId: auth.context.user?.id });
      return { success: false, error: toSafeErrorMessage(error, 'Gagal memperbarui materi.') };
    }

    revalidatePath('/');
    revalidatePath('/materi-soal');
    revalidatePath('/admin/materials');
    return { success: true };
  } catch (err: unknown) {
    logServerError('updateMaterial', err, { id });
    return { success: false, error: toSafeErrorMessage(err, 'Gagal memperbarui materi.') };
  }
}

/**
 * Admin action: delete a material
 */
export async function deleteMaterial(id: string): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('materials:manage', {
    actionName: 'deleteMaterial',
  });
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  if (!isValidUuid(id)) {
    return { success: false, error: 'ID materi tidak valid.' };
  }

  try {
    const { data: existing } = await auth.supabase
      .from('learning_materials')
      .select('sample_url')
      .eq('id', id)
      .maybeSingle();

    const { error } = await auth.supabase
      .from('learning_materials')
      .delete()
      .eq('id', id);

    if (error) {
      logServerError('deleteMaterial', error, { id, userId: auth.context.user?.id });
      return { success: false, error: toSafeErrorMessage(error, 'Gagal menghapus materi.') };
    }

    if (
      existing?.sample_url &&
      !existing.sample_url.startsWith('http') &&
      !existing.sample_url.startsWith('/')
    ) {
      await auth.supabase.storage.from('course-attachments').remove([existing.sample_url]);
    }

    revalidatePath('/');
    revalidatePath('/materi-soal');
    revalidatePath('/admin/materials');
    return { success: true };
  } catch (err: unknown) {
    logServerError('deleteMaterial', err, { id });
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menghapus materi.') };
  }
}

/**
 * Admin action (non-production only): add simulated visits for testing timeframe popularity
 */
export async function addSimulatedVisits(
  materialId: string,
  timeframe: 'today' | 'week' | 'month',
  count = 5
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('materials:manage', {
    actionName: 'addSimulatedVisits',
  });
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  if (process.env.NODE_ENV === 'production') {
    return { success: false, error: 'Simulasi kunjungan dinonaktifkan di lingkungan produksi.' };
  }

  if (!isValidUuid(materialId)) {
    return { success: false, error: 'ID materi tidak valid.' };
  }

  const countCheck = validateNumberRange(count, 'Jumlah simulasi', {
    min: 1,
    max: 100,
    integer: true,
    required: true,
  });
  if (!countCheck.valid || countCheck.value === null) {
    return { success: false, error: countCheck.valid ? 'Jumlah simulasi tidak valid.' : countCheck.error };
  }

  try {
    const records = [];
    const now = Date.now();
    for (let i = 0; i < countCheck.value; i++) {
      let offsetMs = 0;
      if (timeframe === 'today') {
        offsetMs = Math.random() * (20 * 60 * 60 * 1000);
      } else if (timeframe === 'week') {
        offsetMs = 24 * 60 * 60 * 1000 + Math.random() * (5 * 24 * 60 * 60 * 1000);
      } else {
        offsetMs = 8 * 24 * 60 * 60 * 1000 + Math.random() * (20 * 24 * 60 * 60 * 1000);
      }

      records.push({
        material_id: materialId,
        viewed_at: new Date(now - offsetMs).toISOString(),
      });
    }

    await auth.supabase.from('material_views').insert(records);

    const { data: mat } = await auth.supabase
      .from('learning_materials')
      .select('total_views')
      .eq('id', materialId)
      .single();

    if (mat) {
      await auth.supabase
        .from('learning_materials')
        .update({ total_views: (mat.total_views || 0) + countCheck.value })
        .eq('id', materialId);
    }

    revalidatePath('/');
    revalidatePath('/admin/materials');
    return { success: true };
  } catch (err: unknown) {
    logServerError('addSimulatedVisits', err, { materialId });
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menambahkan simulasi kunjungan.') };
  }
}

function getMockPopularMaterials(timeframe: TimeframeFilter, limit: number): Resource[] {
  const cloned = [...mockResources];
  if (timeframe === 'today') {
    cloned.sort((a, b) => (b.courseCode === 'BD1201' ? 1 : -1));
  } else if (timeframe === 'week') {
    cloned.sort((a, b) => (b.courseCode === 'MB1202' ? 1 : -1));
  } else if (timeframe === 'month') {
    cloned.sort((a, b) => (b.courseCode === 'MB1201' ? 1 : -1));
  } else {
    cloned.sort((a, b) => b.downloadCount - a.downloadCount);
  }

  return cloned.slice(0, limit).map((r, idx) => ({
    ...r,
    total_views: r.downloadCount * 4 + 100,
    timeframe_views: Math.max(10, Math.floor((r.downloadCount * 4) / (idx + 1))),
  }));
}

function formatShortIndonesianDate(dateString: string): string {
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) {
    return dateString;
  }
  return parsed.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function mapLearningMaterialRow(row: LearningMaterialRow, timeframeViews?: number): Resource {
  return {
    id: row.id,
    title: row.title,
    courseCode: row.course_code,
    courseName: row.course_name,
    semester: row.semester,
    type: row.type as ResourceType,
    academicYear: row.academic_year,
    fileFormat: row.file_format as FileFormat,
    fileSize: row.file_size,
    uploadedAt: formatShortIndonesianDate(row.created_at),
    downloadCount: row.download_count,
    total_views: row.total_views,
    timeframe_views: timeframeViews !== undefined ? timeframeViews : Number(row.timeframe_views || 0),
    author: row.author,
    description: row.description,
    sampleUrl: row.sample_url || '',
    tags: Array.isArray(row.tags) ? row.tags : [],
    is_published: row.is_published,
    verificationStatus: row.verification_status || (row.is_published ? 'APPROVED' : 'PENDING'),
  };
}

function buildMaterialUpdatePayload(
  input: Partial<MaterialInput>
): Record<string, string | number | boolean | string[]> {
  const payload: Record<string, string | number | boolean | string[]> = {
    updated_at: new Date().toISOString(),
  };

  if (input.title !== undefined) payload.title = input.title.trim();
  if (input.courseCode !== undefined) payload.course_code = input.courseCode.trim();
  if (input.courseName !== undefined) payload.course_name = input.courseName.trim();
  if (input.semester !== undefined) payload.semester = input.semester;
  if (input.type !== undefined) payload.type = input.type;
  if (input.academicYear !== undefined) payload.academic_year = input.academicYear.trim();
  if (input.fileFormat !== undefined) payload.file_format = input.fileFormat;
  if (input.fileSize !== undefined) payload.file_size = input.fileSize.trim();
  if (input.author !== undefined) payload.author = input.author.trim();
  if (input.description !== undefined) payload.description = input.description.trim();
  if (input.sampleUrl !== undefined) payload.sample_url = input.sampleUrl.trim();
  if (input.tags !== undefined) payload.tags = input.tags;
  if (input.isPublished !== undefined) payload.is_published = input.isPublished;

  return payload;
}
