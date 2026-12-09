'use server';

import { revalidatePath } from 'next/cache';
import { createClient, createAdminClient, createPublicClient } from '@/lib/supabase/server';
import { requirePermission, getAuthContext } from '@/lib/auth';
import { logSecurityEvent, logServerError, toSafeErrorMessage } from '@/lib/errors';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  MAX_UPLOAD_SIZE_BYTES,
  isValidUuid,
  sanitizeStorageFilename,
  validateFileUpload,
  validateNumberRange,
  validateStringField,
} from '@/lib/validation';
import { Achievement, AchievementCategory, AchievementLevel } from '@/types';
import { mockAchievements } from '@/data/achievements';

interface AchievementRow {
  id: string;
  title: string;
  category: string;
  level: string;
  year: number | string;
  award: string;
  team_name: string | null;
  members: string[] | string | null;
  advisor: string | null;
  description: string | null;
  event_organizer: string | null;
  badge_variant: 'gold' | 'blue' | 'purple' | 'green' | null;
  certificate_storage_key: string | null;
  photo_storage_key: string | null;
  verification_status: 'PENDING' | 'APPROVED' | 'REJECTED' | null;
  created_at: string;
  updated_at: string;
}

const VALID_CATEGORIES: readonly AchievementCategory[] = [
  'Kompetisi',
  'Beasiswa',
  'Riset & Publikasi',
  'Proyek & Startup',
];

const VALID_LEVELS: readonly AchievementLevel[] = [
  'Internasional',
  'Nasional',
  'Regional',
];

function mapAchievementRow(row: AchievementRow, photoUrl?: string | null): Achievement {
  return {
    id: row.id,
    title: row.title,
    category: row.category as AchievementCategory,
    level: row.level as AchievementLevel,
    year: Number(row.year) || new Date().getFullYear(),
    award: row.award,
    teamName: row.team_name || undefined,
    members: Array.isArray(row.members)
      ? row.members
      : typeof row.members === 'string'
      ? [row.members]
      : [],
    advisor: row.advisor || undefined,
    description: row.description || '',
    eventOrganizer: row.event_organizer || '',
    badgeVariant: row.badge_variant || 'gold',
    certificateStorageKey: row.certificate_storage_key || null,
    photoStorageKey: row.photo_storage_key || null,
    photoUrl: photoUrl || null,
    verificationStatus: row.verification_status || 'PENDING',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Public action: Get verified & approved achievements for Wall of Fame.
 * Uses createPublicClient() so it never triggers connection()/cookies() inside `'use cache'`.
 */
export async function getPublicAchievements(): Promise<{
  data: Achievement[];
  error?: string;
  isLiveDb: boolean;
}> {
  try {
    const publicClient = createPublicClient();

    if (!publicClient) {
      return { data: mockAchievements, isLiveDb: false };
    }

    const { data, error } = await publicClient
      .from('student_achievements')
      .select('*')
      .eq('verification_status', 'APPROVED')
      .order('year', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      logServerError('getPublicAchievements', error);
      return { data: mockAchievements, isLiveDb: false };
    }

    if (!data || data.length === 0) {
      return { data: mockAchievements, isLiveDb: true };
    }

    // Signing photos of already-approved public records requires service-role only because
    // the course-attachments bucket is private. Never use admin client for the table query.
    const storageSigner = createAdminClient();
    const rows = data as AchievementRow[];

    const enriched = await Promise.all(
      rows.map(async (row) => {
        let photoUrl: string | null = null;
        if (row.photo_storage_key && storageSigner) {
          try {
            const { data: signData } = await storageSigner.storage
              .from('course-attachments')
              .createSignedUrl(row.photo_storage_key, 60 * 60 * 24);
            photoUrl = signData?.signedUrl || null;
          } catch {
            photoUrl = null;
          }
        }
        return mapAchievementRow(row, photoUrl);
      })
    );

    return { data: enriched, isLiveDb: true };
  } catch (err: unknown) {
    logServerError('getPublicAchievements', err);
    return {
      data: mockAchievements,
      error: toSafeErrorMessage(err, 'Gagal memuat daftar prestasi.'),
      isLiveDb: false,
    };
  }
}

/**
 * Public action: Student or team submits a new achievement report.
 * Always forces verification_status = 'PENDING' and validates uploaded files.
 */
export async function submitAchievementReport(
  formData: FormData
): Promise<{ success: boolean; data?: AchievementRow; error?: string }> {
  try {
    const titleCheck = validateStringField(formData.get('title'), 'Nama ajang/prestasi', { maxLength: 255 });
    if (!titleCheck.valid) return { success: false, error: titleCheck.error };

    const awardCheck = validateStringField(formData.get('award'), 'Penghargaan/gelar juara', { maxLength: 150 });
    if (!awardCheck.valid) return { success: false, error: awardCheck.error };

    const membersCheck = validateStringField(formData.get('members'), 'Nama mahasiswa', { maxLength: 1000 });
    if (!membersCheck.valid) return { success: false, error: membersCheck.error };

    const rawCategory = (formData.get('category') as string) || 'Kompetisi';
    const category: AchievementCategory = VALID_CATEGORIES.includes(rawCategory as AchievementCategory)
      ? (rawCategory as AchievementCategory)
      : 'Kompetisi';

    const rawLevel = (formData.get('level') as string) || 'Nasional';
    const level: AchievementLevel = VALID_LEVELS.includes(rawLevel as AchievementLevel)
      ? (rawLevel as AchievementLevel)
      : 'Nasional';

    const yearCheck = validateNumberRange(formData.get('year'), 'Tahun prestasi', {
      min: 1990,
      max: 2100,
      integer: true,
    });
    if (!yearCheck.valid) return { success: false, error: yearCheck.error };
    const year = yearCheck.value ?? new Date().getFullYear();

    const eventOrganizer = ((formData.get('eventOrganizer') as string) || '').trim().slice(0, 255);
    const description = ((formData.get('description') as string) || '').trim().slice(0, 3000);
    const teamName = ((formData.get('teamName') as string) || '').trim().slice(0, 150);
    const advisor = ((formData.get('advisor') as string) || '').trim().slice(0, 150);

    const certFileCheck = validateFileUpload(formData.get('file') as File | null, {
      label: 'Berkas sertifikat/SK',
      allowedMimeTypes: ALLOWED_DOCUMENT_MIME_TYPES,
      maxSizeBytes: MAX_UPLOAD_SIZE_BYTES,
      required: false,
    });
    if (!certFileCheck.valid) return { success: false, error: certFileCheck.error };

    const photoFileCheck = validateFileUpload(formData.get('photo') as File | null, {
      label: 'Foto dokumentasi',
      allowedMimeTypes: ALLOWED_IMAGE_MIME_TYPES,
      maxSizeBytes: MAX_IMAGE_SIZE_BYTES,
      required: false,
    });
    if (!photoFileCheck.valid) return { success: false, error: photoFileCheck.error };

    const members = membersCheck.value
      .split(/[,;\n]+/)
      .map((m) => m.trim())
      .filter(Boolean);

    if (members.length === 0) {
      return { success: false, error: 'Minimal satu nama mahasiswa harus dicantumkan.' };
    }

    const adminClient = createAdminClient();
    const supabase = adminClient || (await createClient());

    if (!supabase) {
      return { success: false, error: 'Database tidak terhubung.' };
    }

    const uploadedPaths: string[] = [];
    let certificateStorageKey: string | null = null;
    let photoStorageKey: string | null = null;

    if (certFileCheck.file) {
      const sanitizedName = sanitizeStorageFilename(certFileCheck.file.name);
      const storagePath = `certificates/${Date.now()}_${sanitizedName}`;
      const buffer = Buffer.from(await certFileCheck.file.arrayBuffer());

      const { error: uploadError } = await supabase.storage
        .from('course-attachments')
        .upload(storagePath, buffer, {
          contentType: certFileCheck.file.type,
          upsert: false,
        });

      if (uploadError) {
        logServerError('submitAchievementReport:certUpload', uploadError);
        return { success: false, error: 'Gagal mengunggah berkas sertifikat.' };
      }
      certificateStorageKey = storagePath;
      uploadedPaths.push(storagePath);
    }

    if (photoFileCheck.file) {
      const sanitizedPhotoName = sanitizeStorageFilename(photoFileCheck.file.name);
      const photoPath = `achievement-photos/${Date.now()}_${sanitizedPhotoName}`;
      const photoBuffer = Buffer.from(await photoFileCheck.file.arrayBuffer());

      const { error: photoUploadError } = await supabase.storage
        .from('course-attachments')
        .upload(photoPath, photoBuffer, {
          contentType: photoFileCheck.file.type,
          upsert: false,
        });

      if (photoUploadError) {
        logServerError('submitAchievementReport:photoUpload', photoUploadError);
        if (uploadedPaths.length > 0) {
          await supabase.storage.from('course-attachments').remove(uploadedPaths);
        }
        return { success: false, error: 'Gagal mengunggah foto dokumentasi.' };
      }
      photoStorageKey = photoPath;
      uploadedPaths.push(photoPath);
    }

    const awardLower = awardCheck.value.toLowerCase();
    let badgeVariant: 'gold' | 'blue' | 'purple' | 'green' = 'gold';
    if (
      awardLower.includes('silver') ||
      awardLower.includes('2nd') ||
      awardLower.includes('juara 2') ||
      awardLower.includes('runner-up')
    ) {
      badgeVariant = 'blue';
    } else if (
      awardLower.includes('bronze') ||
      awardLower.includes('3rd') ||
      awardLower.includes('juara 3')
    ) {
      badgeVariant = 'purple';
    }

    const autoDescription =
      eventOrganizer && eventOrganizer !== titleCheck.value
        ? `Meraih predikat ${awardCheck.value} pada ajang ${titleCheck.value} yang diselenggarakan oleh ${eventOrganizer}.`
        : `Meraih predikat ${awardCheck.value} pada ajang ${titleCheck.value}.`;

    const finalDescription = description || autoDescription;

    const { data, error: insertError } = await supabase
      .from('student_achievements')
      .insert({
        title: titleCheck.value,
        category,
        level,
        year,
        award: awardCheck.value,
        team_name: teamName || null,
        members,
        advisor: advisor || null,
        event_organizer: eventOrganizer || titleCheck.value,
        description: finalDescription,
        certificate_storage_key: certificateStorageKey,
        photo_storage_key: photoStorageKey,
        badge_variant: badgeVariant,
        verification_status: 'PENDING',
      })
      .select()
      .single();

    if (insertError) {
      logServerError('submitAchievementReport:insert', insertError);
      if (uploadedPaths.length > 0) {
        await supabase.storage.from('course-attachments').remove(uploadedPaths);
      }
      return { success: false, error: toSafeErrorMessage(insertError, 'Gagal mengirim laporan prestasi.') };
    }

    revalidatePath('/wall-of-fame');
    revalidatePath('/admin/achievements');
    return { success: true, data: data as AchievementRow };
  } catch (err: unknown) {
    logServerError('submitAchievementReport', err);
    return {
      success: false,
      error: toSafeErrorMessage(err, 'Terjadi kesalahan pada sistem saat mengirim laporan.'),
    };
  }
}

/**
 * Admin action: Fetch all achievements (including PENDING, APPROVED, REJECTED)
 */
export async function getAdminAchievements(): Promise<{
  data: Achievement[];
  error?: string;
}> {
  const auth = await requirePermission('achievements:moderate', {
    actionName: 'getAdminAchievements',
  });
  if (!auth.authorized) {
    return { data: [], error: auth.error };
  }

  try {
    const { data, error } = await auth.supabase
      .from('student_achievements')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      logServerError('getAdminAchievements', error);
      return { data: [], error: toSafeErrorMessage(error, 'Gagal memuat data prestasi.') };
    }

    const storageClient = createAdminClient() || auth.supabase;
    const rows = (data || []) as AchievementRow[];

    const enriched = await Promise.all(
      rows.map(async (row) => {
        let photoUrl: string | null = null;
        if (row.photo_storage_key) {
          try {
            const { data: signData } = await storageClient.storage
              .from('course-attachments')
              .createSignedUrl(row.photo_storage_key, 60 * 60 * 24);
            photoUrl = signData?.signedUrl || null;
          } catch {
            photoUrl = null;
          }
        }
        return mapAchievementRow(row, photoUrl);
      })
    );

    return { data: enriched };
  } catch (err: unknown) {
    logServerError('getAdminAchievements', err);
    return { data: [], error: toSafeErrorMessage(err, 'Gagal memuat data prestasi.') };
  }
}

/**
 * Admin action: Approve or reject an achievement
 */
export async function reviewAchievement(
  id: string,
  newStatus: 'APPROVED' | 'REJECTED'
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('achievements:moderate', {
    actionName: 'reviewAchievement',
  });
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  if (!isValidUuid(id)) {
    return { success: false, error: 'ID prestasi tidak valid.' };
  }

  if (newStatus !== 'APPROVED' && newStatus !== 'REJECTED') {
    return { success: false, error: 'Status verifikasi tidak valid.' };
  }

  try {
    const { error } = await auth.supabase
      .from('student_achievements')
      .update({
        verification_status: newStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (error) {
      logServerError('reviewAchievement', error, { id, userId: auth.context.user?.id });
      return { success: false, error: toSafeErrorMessage(error, 'Gagal memperbarui status prestasi.') };
    }

    revalidatePath('/wall-of-fame');
    revalidatePath('/admin/achievements');
    return { success: true };
  } catch (err: unknown) {
    logServerError('reviewAchievement', err, { id });
    return { success: false, error: toSafeErrorMessage(err, 'Gagal memperbarui status prestasi.') };
  }
}

/**
 * Admin action: Delete an achievement report and clean up uploaded storage files.
 */
export async function deleteAchievement(
  id: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('achievements:moderate', {
    actionName: 'deleteAchievement',
  });
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  if (!isValidUuid(id)) {
    return { success: false, error: 'ID prestasi tidak valid.' };
  }

  try {
    const { data: existing } = await auth.supabase
      .from('student_achievements')
      .select('certificate_storage_key, photo_storage_key')
      .eq('id', id)
      .maybeSingle();

    const { error } = await auth.supabase
      .from('student_achievements')
      .delete()
      .eq('id', id);

    if (error) {
      logServerError('deleteAchievement', error, { id, userId: auth.context.user?.id });
      return { success: false, error: toSafeErrorMessage(error, 'Gagal menghapus prestasi.') };
    }

    const keysToRemove = [
      existing?.certificate_storage_key,
      existing?.photo_storage_key,
    ].filter((k): k is string => Boolean(k));

    if (keysToRemove.length > 0) {
      await auth.supabase.storage.from('course-attachments').remove(keysToRemove);
    }

    revalidatePath('/wall-of-fame');
    revalidatePath('/admin/achievements');
    return { success: true };
  } catch (err: unknown) {
    logServerError('deleteAchievement', err, { id });
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menghapus prestasi.') };
  }
}

/**
 * Get signed download URL for an achievement certificate.
 * Only allows signing certificates that belong to an APPROVED achievement,
 * or any certificate when requested by an authorized administrator.
 */
export async function getCertificateDownloadUrl(
  storageKey: string
): Promise<{ url?: string; error?: string }> {
  try {
    const cleanedKey = typeof storageKey === 'string' ? storageKey.trim() : '';
    if (!cleanedKey) {
      return { error: 'Berkas tidak ditemukan.' };
    }

    const publicClient = createPublicClient();
    const adminClient = createAdminClient();
    const lookupClient = publicClient || adminClient;

    if (!lookupClient) {
      return { error: 'Database tidak terhubung.' };
    }

    const { data: approvedRecord, error: lookupError } = await lookupClient
      .from('student_achievements')
      .select('id')
      .eq('certificate_storage_key', cleanedKey)
      .eq('verification_status', 'APPROVED')
      .limit(1)
      .maybeSingle();

    if (lookupError) {
      logServerError('getCertificateDownloadUrl:lookup', lookupError);
    }

    if (!approvedRecord) {
      const { context, supabase: sessionClient } = await getAuthContext();
      if (!context.isPlatformAdmin || !sessionClient) {
        logSecurityEvent('unauthorized_certificate_download', { storageKey: cleanedKey });
        return { error: 'Akses ditolak: Sertifikat tidak tersedia untuk publik.' };
      }

      const { data: anyRecord } = await sessionClient
        .from('student_achievements')
        .select('id')
        .eq('certificate_storage_key', cleanedKey)
        .limit(1)
        .maybeSingle();

      if (!anyRecord) {
        return { error: 'Berkas sertifikat tidak terdaftar.' };
      }

      const storageClient = adminClient || sessionClient;
      const { data: signedData, error: signError } = await storageClient.storage
        .from('course-attachments')
        .createSignedUrl(cleanedKey, 3600);

      if (signError || !signedData?.signedUrl) {
        return { error: 'Gagal membuat tautan unduhan sertifikat.' };
      }
      return { url: signedData.signedUrl };
    }

    const storageClient = adminClient || lookupClient;
    const { data: signedData, error: signError } = await storageClient.storage
      .from('course-attachments')
      .createSignedUrl(cleanedKey, 3600);

    if (signError || !signedData?.signedUrl) {
      return { error: 'Gagal membuat tautan unduhan sertifikat.' };
    }

    return { url: signedData.signedUrl };
  } catch (err: unknown) {
    logServerError('getCertificateDownloadUrl', err);
    return { error: toSafeErrorMessage(err, 'Gagal memuat tautan sertifikat.') };
  }
}
