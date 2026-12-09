'use server';

import { revalidatePath } from 'next/cache';
import { createPublicClient } from '@/lib/supabase/server';
import {
  requireAuthenticatedUser,
  requirePermission,
  requirePlatformAdmin,
} from '@/lib/auth';
import { logServerError, toSafeErrorMessage } from '@/lib/errors';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  isValidUuid,
  validateStringField,
} from '@/lib/validation';
import { slugifyOrganizationName } from '@/lib/organizations/helpers';
import {
  ALLOWED_VIDEO_MIME_TYPES,
  MAX_VIDEO_SIZE_BYTES,
  extractYouTubeEmbedUrl,
  validateVideoSource,
  type ResolvedPlaybackSource,
} from '@/lib/learning/video-provider';
import type {
  DifficultyLevel,
  LearningCategoryRow,
  LearningCourseRow,
  LearningEnrollmentRow,
  LearningProgressRow,
  LearningReviewRow,
  LearningSectionRow,
  LearningVideoRow,
  PublicCourseCardItem,
  VideoProviderType,
} from '@/types/learning';

export interface LearningActionResult {
  success?: boolean;
  error?: string;
  message?: string;
  courseId?: string;
  slug?: string;
}

const VALID_DIFFICULTIES = new Set<string>(['beginner', 'intermediate', 'advanced']);
const VALID_PROVIDERS = new Set<string>(['youtube', 'supabase_storage', 'external_url', 'text']);

// ==============================================================================
// 1. Public Catalog & Course Detail
// ==============================================================================
export async function getLearningCategories(): Promise<LearningCategoryRow[]> {
  const supabase = createPublicClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from('learning_categories')
    .select('*')
    .order('sort_order', { ascending: true });
  return (data || []) as LearningCategoryRow[];
}

export async function getPublicLearningCourses(options?: {
  search?: string;
  categoryId?: string;
  organizationId?: string;
  difficulty?: string;
  sort?: 'newest' | 'popular';
  page?: number;
  pageSize?: number;
}): Promise<{
  items: PublicCourseCardItem[];
  total: number;
  error?: string;
}> {
  const supabase = createPublicClient();
  if (!supabase) {
    return { items: [], total: 0, error: 'Konfigurasi database belum tersedia.' };
  }

  let query = supabase
    .from('learning_courses')
    .select(
      `
      *,
      organizations!inner (
        id, name, slug, logo_url, verification_status, publication_status
      ),
      learning_categories (
        id, name, slug
      )
    `
    )
    .eq('publication_status', 'published')
    .eq('access_type', 'free')
    .eq('organizations.verification_status', 'verified')
    .eq('organizations.publication_status', 'published');

  if (options?.categoryId && isValidUuid(options.categoryId)) {
    query = query.eq('category_id', options.categoryId);
  }
  if (options?.organizationId && isValidUuid(options.organizationId)) {
    query = query.eq('organization_id', options.organizationId);
  }
  if (options?.difficulty && VALID_DIFFICULTIES.has(options.difficulty)) {
    query = query.eq('difficulty_level', options.difficulty);
  }

  if (options?.sort === 'popular') {
    query = query.order('enrollment_count', { ascending: false });
  } else {
    query = query.order('published_at', { ascending: false, nullsFirst: false });
  }

  const { data, error } = await query;
  if (error) {
    logServerError('getPublicLearningCourses', error);
    return {
      items: [],
      total: 0,
      error: toSafeErrorMessage(error, 'Gagal memuat katalog pembelajaran.'),
    };
  }

  let items: PublicCourseCardItem[] = (data || []).map((row: Record<string, unknown>) => {
    const org = row.organizations as PublicCourseCardItem['organization'];
    const cat = row.learning_categories as PublicCourseCardItem['category'];
    const course = { ...row } as Record<string, unknown>;
    delete course.organizations;
    delete course.learning_categories;
    return {
      course: course as unknown as LearningCourseRow,
      organization: org,
      category: cat,
    };
  });

  if (options?.search?.trim()) {
    const q = options.search.trim().toLowerCase();
    items = items.filter(
      (i) =>
        i.course.title.toLowerCase().includes(q) ||
        i.course.short_description.toLowerCase().includes(q) ||
        i.organization.name.toLowerCase().includes(q)
    );
  }

  const total = items.length;
  const page = Math.max(1, options?.page || 1);
  const pageSize = Math.min(24, Math.max(1, options?.pageSize || 9));
  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    total,
  };
}

export async function getPublicLearningCoursesByOrg(
  organizationId: string
): Promise<LearningCourseRow[]> {
  if (!isValidUuid(organizationId)) return [];
  const supabase = createPublicClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from('learning_courses')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('publication_status', 'published')
    .order('published_at', { ascending: false });

  return (data || []) as LearningCourseRow[];
}

export async function getPublicLearningCourseBySlug(slug: string) {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug) return { data: null };

  const supabase = createPublicClient();
  if (!supabase) return { data: null, error: 'Konfigurasi database belum tersedia.' };

  const { data: courseRow, error } = await supabase
    .from('learning_courses')
    .select(
      `
      *,
      organizations!inner (
        id, name, slug, logo_url, short_description, verification_status, publication_status
      ),
      learning_categories (
        id, name, slug
      )
    `
    )
    .eq('slug', cleanSlug)
    .eq('publication_status', 'published')
    .eq('organizations.verification_status', 'verified')
    .eq('organizations.publication_status', 'published')
    .maybeSingle();

  if (error || !courseRow) return { data: null };

  const org = courseRow.organizations as PublicCourseCardItem['organization'] & {
    short_description?: string;
  };
  const cat = courseRow.learning_categories as PublicCourseCardItem['category'];
  const cleanCourse = { ...courseRow } as Record<string, unknown>;
  delete cleanCourse.organizations;
  delete cleanCourse.learning_categories;

  const [secRes, vidRes, revRes] = await Promise.all([
    supabase
      .from('learning_sections')
      .select('*')
      .eq('course_id', courseRow.id)
      .order('sort_order', { ascending: true }),
    supabase
      .from('learning_videos')
      .select('id, section_id, course_id, title, description, duration_seconds, is_preview, sort_order')
      .eq('course_id', courseRow.id)
      .order('sort_order', { ascending: true }),
    supabase
      .from('learning_reviews')
      .select('*')
      .eq('course_id', courseRow.id)
      .order('created_at', { ascending: false })
      .limit(10),
  ]);

  return {
    data: {
      course: cleanCourse as unknown as LearningCourseRow,
      organization: org,
      category: cat,
      sections: (secRes.data || []) as LearningSectionRow[],
      videos: (vidRes.data || []) as Partial<LearningVideoRow>[],
      reviews: (revRes.data || []) as LearningReviewRow[],
    },
  };
}

// ==============================================================================
// 2. Student Enrollment, Video Player & Progress
// ==============================================================================
export async function enrollInCourseAction(courseId: string): Promise<LearningActionResult> {
  if (!isValidUuid(courseId)) return { error: 'ID kursus tidak valid.' };

  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) return { error: auth.error };

  const userId = auth.context.user!.id;

  const { data: course } = await auth.supabase
    .from('learning_courses')
    .select('id, slug, publication_status, access_type')
    .eq('id', courseId)
    .maybeSingle();

  if (!course || course.publication_status !== 'published') {
    return { error: 'Kursus tidak tersedia atau belum dipublikasikan.' };
  }

  const { data: existing } = await auth.supabase
    .from('learning_enrollments')
    .select('id')
    .eq('course_id', courseId)
    .eq('user_id', userId)
    .maybeSingle();

  if (existing) {
    return {
      success: true,
      slug: course.slug,
      message: 'Anda sudah terdaftar di kursus ini.',
    };
  }

  const { error } = await auth.supabase.from('learning_enrollments').insert({
    course_id: courseId,
    user_id: userId,
  });

  if (error) {
    return { error: toSafeErrorMessage(error, 'Gagal mendaftar ke kursus.') };
  }

  revalidatePath(`/learning/${course.slug}`);
  revalidatePath('/dashboard/pembelajaran');

  return {
    success: true,
    slug: course.slug,
    message: 'Berhasil mendaftar kursus gratis!',
  };
}

export async function getCoursePlayerData(slug: string, activeVideoId?: string) {
  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) return { error: auth.error, unauthenticated: true };

  const userId = auth.context.user!.id;
  const cleanSlug = slug.trim().toLowerCase();

  const { data: course } = await auth.supabase
    .from('learning_courses')
    .select('*, organizations (id, name, slug)')
    .eq('slug', cleanSlug)
    .maybeSingle();

  if (!course || course.publication_status !== 'published') {
    return { error: 'Kursus tidak ditemukan atau belum dipublikasikan.' };
  }

  const { data: enrollment } = await auth.supabase
    .from('learning_enrollments')
    .select('*')
    .eq('course_id', course.id)
    .eq('user_id', userId)
    .maybeSingle();

  if (!enrollment) {
    return { error: 'Silakan daftar (Enroll) terlebih dahulu untuk mengakses materi kursus.', notEnrolled: true };
  }

  // Update last_accessed_at
  await auth.supabase
    .from('learning_enrollments')
    .update({ last_accessed_at: new Date().toISOString() })
    .eq('id', enrollment.id);

  const [secRes, vidRes, progRes] = await Promise.all([
    auth.supabase
      .from('learning_sections')
      .select('*')
      .eq('course_id', course.id)
      .order('sort_order', { ascending: true }),
    auth.supabase
      .from('learning_videos')
      .select('*')
      .eq('course_id', course.id)
      .order('sort_order', { ascending: true }),
    auth.supabase
      .from('learning_progress')
      .select('*')
      .eq('enrollment_id', enrollment.id),
  ]);

  const sections = (secRes.data || []) as LearningSectionRow[];
  const videos = (vidRes.data || []) as LearningVideoRow[];
  const progress = (progRes.data || []) as LearningProgressRow[];

  const currentVideo =
    (activeVideoId && videos.find((v) => v.id === activeVideoId)) || videos[0] || null;

  let playback: ResolvedPlaybackSource | null = null;
  if (currentVideo) {
    if (currentVideo.lesson_type === 'text' || currentVideo.video_provider === 'text') {
      playback = {
        provider: 'text',
        playable: true,
        contentMarkdown: currentVideo.content_markdown || currentVideo.description || '',
      };
    } else if (currentVideo.video_provider === 'youtube') {
      const embedUrl = extractYouTubeEmbedUrl(currentVideo.video_source);
      playback = embedUrl
        ? { provider: 'youtube', playable: true, embedUrl }
        : { provider: 'youtube', playable: false, error: 'URL YouTube tidak valid.' };
    } else if (currentVideo.video_provider === 'external_url') {
      playback = {
        provider: 'external_url',
        playable: true,
        streamUrl: currentVideo.video_source,
      };
    } else if (currentVideo.video_provider === 'supabase_storage' && currentVideo.storage_path) {
      const { data: signed, error: signErr } = await auth.supabase.storage
        .from('learning-videos')
        .createSignedUrl(currentVideo.storage_path, 3600);
      playback =
        !signErr && signed?.signedUrl
          ? { provider: 'supabase_storage', playable: true, streamUrl: signed.signedUrl }
          : {
              provider: 'supabase_storage',
              playable: false,
              error: 'Gagal memuat tautan video dari penyimpanan.',
            };
    }
  }

  return {
    course: course as LearningCourseRow & { organizations: { id: string; name: string; slug: string } },
    enrollment: enrollment as LearningEnrollmentRow,
    sections,
    videos,
    progress,
    currentVideo,
    playback,
  };
}

export async function updateLessonProgressAction(input: {
  enrollmentId: string;
  courseId: string;
  videoId: string;
  isCompleted: boolean;
  lastPositionSeconds?: number;
}): Promise<LearningActionResult> {
  if (!isValidUuid(input.enrollmentId) || !isValidUuid(input.courseId) || !isValidUuid(input.videoId)) {
    return { error: 'ID progres tidak valid.' };
  }

  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) return { error: auth.error };

  const userId = auth.context.user!.id;

  const { error } = await auth.supabase.from('learning_progress').upsert(
    {
      enrollment_id: input.enrollmentId,
      course_id: input.courseId,
      video_id: input.videoId,
      user_id: userId,
      is_completed: Boolean(input.isCompleted),
      last_position_seconds: Math.max(0, Math.floor(input.lastPositionSeconds || 0)),
      completed_at: input.isCompleted ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'enrollment_id,video_id' }
  );

  if (error) {
    return { error: toSafeErrorMessage(error, 'Gagal menyimpan progres belajar.') };
  }

  // Check if all videos in course are completed
  const [{ count: totalVideos }, { count: completedVideos }] = await Promise.all([
    auth.supabase
      .from('learning_videos')
      .select('id', { count: 'exact', head: true })
      .eq('course_id', input.courseId),
    auth.supabase
      .from('learning_progress')
      .select('id', { count: 'exact', head: true })
      .eq('enrollment_id', input.enrollmentId)
      .eq('is_completed', true),
  ]);

  const allDone = Boolean(totalVideos && totalVideos > 0 && completedVideos === totalVideos);
  await auth.supabase
    .from('learning_enrollments')
    .update({
      last_accessed_at: new Date().toISOString(),
      completed_at: allDone ? new Date().toISOString() : null,
    })
    .eq('id', input.enrollmentId)
    .eq('user_id', userId);

  revalidatePath('/dashboard/pembelajaran');
  return { success: true };
}

export async function submitCourseReviewAction(formData: FormData): Promise<LearningActionResult> {
  const courseId = String(formData.get('courseId') || '').trim();
  const rating = Number(formData.get('rating') || 5);
  const comment = String(formData.get('comment') || '').trim();

  if (!isValidUuid(courseId) || rating < 1 || rating > 5) {
    return { error: 'Data ulasan tidak valid.' };
  }

  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) return { error: auth.error };

  const { error } = await auth.supabase.from('learning_reviews').upsert(
    {
      course_id: courseId,
      user_id: auth.context.user!.id,
      rating,
      comment,
    },
    { onConflict: 'course_id,user_id' }
  );

  if (error) return { error: toSafeErrorMessage(error, 'Gagal menyimpan ulasan.') };
  return { success: true, message: 'Ulasan Anda tersimpan.' };
}

// ==============================================================================
// 3. Student Learning Dashboard
// ==============================================================================
export async function getMyLearningDashboard() {
  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) return { enrollments: [], error: auth.error };

  const userId = auth.context.user!.id;

  const { data: enrollments, error } = await auth.supabase
    .from('learning_enrollments')
    .select(
      `
      *,
      learning_courses (
        id, title, slug, thumbnail_url, difficulty_level, estimated_duration,
        organizations (id, name, slug)
      )
    `
    )
    .eq('user_id', userId)
    .order('last_accessed_at', { ascending: false });

  if (error) {
    logServerError('getMyLearningDashboard', error);
    return { enrollments: [], error: 'Gagal memuat dashboard pembelajaran.' };
  }

  const courseIds = (enrollments || []).map((e) => e.course_id);
  const videoCounts = new Map<string, number>();
  const completedCounts = new Map<string, number>();

  if (courseIds.length > 0) {
    const [vidRes, progRes] = await Promise.all([
      auth.supabase.from('learning_videos').select('id, course_id').in('course_id', courseIds),
      auth.supabase
        .from('learning_progress')
        .select('course_id, is_completed')
        .eq('user_id', userId)
        .eq('is_completed', true)
        .in('course_id', courseIds),
    ]);

    for (const v of vidRes.data || []) {
      videoCounts.set(v.course_id, (videoCounts.get(v.course_id) || 0) + 1);
    }
    for (const p of progRes.data || []) {
      completedCounts.set(p.course_id, (completedCounts.get(p.course_id) || 0) + 1);
    }
  }

  return {
    enrollments: (enrollments || []).map((e) => {
      const total = videoCounts.get(e.course_id) || 0;
      const done = completedCounts.get(e.course_id) || 0;
      const percent = total > 0 ? Math.round((done / total) * 100) : 0;
      return {
        ...e,
        totalLessons: total,
        completedLessons: done,
        progressPercent: percent,
      };
    }),
  };
}

// ==============================================================================
// 4. Organization Learning Management
// ==============================================================================
export async function getOrgLearningDashboard(organizationId: string) {
  if (!isValidUuid(organizationId)) return { error: 'ID organisasi tidak valid.' };

  const auth = await requirePermission('organization.view', {
    organizationId,
    actionName: 'getOrgLearningDashboard',
  });
  if (!auth.authorized) return { error: auth.error };

  const [orgRes, catRes, coursesRes] = await Promise.all([
    auth.supabase.from('organizations').select('*').eq('id', organizationId).maybeSingle(),
    auth.supabase.from('learning_categories').select('*').order('sort_order', { ascending: true }),
    auth.supabase
      .from('learning_courses')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false }),
  ]);

  if (!orgRes.data) return { error: 'Organisasi tidak ditemukan.' };

  const courses = (coursesRes.data || []) as LearningCourseRow[];
  const courseIds = courses.map((c) => c.id);

  let sections: LearningSectionRow[] = [];
  let videos: LearningVideoRow[] = [];

  if (courseIds.length > 0) {
    const [secRes, vidRes] = await Promise.all([
      auth.supabase
        .from('learning_sections')
        .select('*')
        .in('course_id', courseIds)
        .order('sort_order', { ascending: true }),
      auth.supabase
        .from('learning_videos')
        .select('*')
        .in('course_id', courseIds)
        .order('sort_order', { ascending: true }),
    ]);
    sections = (secRes.data || []) as LearningSectionRow[];
    videos = (vidRes.data || []) as LearningVideoRow[];
  }

  return {
    organization: orgRes.data,
    categories: (catRes.data || []) as LearningCategoryRow[],
    courses,
    sections,
    videos,
  };
}

export async function createLearningCourseAction(formData: FormData): Promise<LearningActionResult> {
  const organizationId = String(formData.get('organizationId') || '').trim();
  if (!isValidUuid(organizationId)) return { error: 'ID organisasi tidak valid.' };

  const auth = await requirePermission('learning.create_course', {
    organizationId,
    actionName: 'createLearningCourseAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const titleCheck = validateStringField(formData.get('title'), 'Judul kursus', {
    minLength: 4,
    maxLength: 150,
  });
  if (!titleCheck.valid) return { error: titleCheck.error };

  const shortDescCheck = validateStringField(
    formData.get('shortDescription'),
    'Deskripsi singkat',
    { minLength: 10, maxLength: 240 }
  );
  if (!shortDescCheck.valid) return { error: shortDescCheck.error };

  const difficulty = String(formData.get('difficultyLevel') || 'beginner').trim();
  if (!VALID_DIFFICULTIES.has(difficulty)) {
    return { error: 'Tingkat kesulitan tidak valid.' };
  }

  const categoryIdRaw = String(formData.get('categoryId') || '').trim();
  const categoryId = isValidUuid(categoryIdRaw) ? categoryIdRaw : null;

  const baseSlug = slugifyOrganizationName(titleCheck.value) || 'kursus';
  const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

  const { data: course, error } = await auth.supabase
    .from('learning_courses')
    .insert({
      organization_id: organizationId,
      category_id: categoryId,
      title: titleCheck.value,
      slug,
      short_description: shortDescCheck.value,
      full_description: String(formData.get('fullDescription') || '').trim(),
      learning_objectives: String(formData.get('learningObjectives') || '').trim(),
      difficulty_level: difficulty as DifficultyLevel,
      estimated_duration: String(formData.get('estimatedDuration') || '1 Jam').trim(),
      publication_status: 'draft',
      access_type: 'free',
      created_by: auth.context.user!.id,
    })
    .select('*')
    .single();

  if (error || !course) {
    return { error: toSafeErrorMessage(error, 'Gagal membuat kursus.') };
  }

  revalidatePath(`/organization/${organizationId}/learning`);
  return {
    success: true,
    courseId: course.id,
    slug: course.slug,
    message: 'Kursus draft berhasil dibuat. Tambahkan bab dan video materi.',
  };
}

export async function uploadCourseThumbnailAction(formData: FormData): Promise<{
  success?: boolean;
  url?: string;
  error?: string;
}> {
  const organizationId = String(formData.get('organizationId') || '').trim();
  const courseId = String(formData.get('courseId') || '').trim();
  const file = formData.get('file') as File | null;

  if (!isValidUuid(organizationId) || !isValidUuid(courseId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('learning.update_course', {
    organizationId,
    actionName: 'uploadCourseThumbnailAction',
  });
  if (!auth.authorized) return { error: auth.error };

  if (!file || file.size === 0) return { error: 'Pilih gambar thumbnail.' };
  if (file.size > 5 * 1024 * 1024) return { error: 'Ukuran thumbnail maksimal 5 MB.' };
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return { error: 'Format thumbnail harus PNG, JPG, atau WEBP.' };
  }

  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${organizationId}/${courseId}-${Date.now()}.${ext}`;

  const { error: upErr } = await auth.supabase.storage
    .from('learning-thumbnails')
    .upload(path, file, { contentType: file.type, upsert: true });

  if (upErr) return { error: 'Gagal mengunggah thumbnail.' };

  const { data: pub } = auth.supabase.storage.from('learning-thumbnails').getPublicUrl(path);

  await auth.supabase
    .from('learning_courses')
    .update({ thumbnail_url: pub.publicUrl })
    .eq('id', courseId)
    .eq('organization_id', organizationId);

  revalidatePath(`/organization/${organizationId}/learning`);
  return { success: true, url: pub.publicUrl };
}

export async function upsertLearningSectionAction(formData: FormData): Promise<LearningActionResult> {
  const organizationId = String(formData.get('organizationId') || '').trim();
  const courseId = String(formData.get('courseId') || '').trim();
  const sectionId = String(formData.get('sectionId') || '').trim();

  if (!isValidUuid(organizationId) || !isValidUuid(courseId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('learning.update_course', {
    organizationId,
    actionName: 'upsertLearningSectionAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const titleCheck = validateStringField(formData.get('title'), 'Judul bab', {
    minLength: 2,
    maxLength: 150,
  });
  if (!titleCheck.valid) return { error: titleCheck.error };

  const payload = {
    course_id: courseId,
    title: titleCheck.value,
    description: String(formData.get('description') || '').trim(),
    sort_order: Math.max(1, Number(formData.get('sortOrder') || 1) || 1),
  };

  if (sectionId && isValidUuid(sectionId)) {
    const { error } = await auth.supabase
      .from('learning_sections')
      .update(payload)
      .eq('id', sectionId)
      .eq('course_id', courseId);
    if (error) return { error: toSafeErrorMessage(error, 'Gagal memperbarui bab.') };
  } else {
    const { error } = await auth.supabase.from('learning_sections').insert(payload);
    if (error) return { error: toSafeErrorMessage(error, 'Gagal menambahkan bab.') };
  }

  revalidatePath(`/organization/${organizationId}/learning`);
  return { success: true, message: 'Bab kursus disimpan.' };
}

export async function createVideoUploadSignedUrlAction(input: {
  organizationId: string;
  courseId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
}): Promise<{ path?: string; token?: string; signedUrl?: string; error?: string }> {
  if (!isValidUuid(input.organizationId) || !isValidUuid(input.courseId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('learning.update_course', {
    organizationId: input.organizationId,
    actionName: 'createVideoUploadSignedUrlAction',
  });
  if (!auth.authorized) return { error: auth.error };

  if (input.fileSizeBytes <= 0 || input.fileSizeBytes > MAX_VIDEO_SIZE_BYTES) {
    return { error: 'Ukuran video maksimal 100 MB.' };
  }
  if (!ALLOWED_VIDEO_MIME_TYPES.includes(input.mimeType as (typeof ALLOWED_VIDEO_MIME_TYPES)[number])) {
    return { error: 'Format video harus MP4 atau WebM.' };
  }

  const ext = input.mimeType === 'video/webm' ? 'webm' : 'mp4';
  const path = `${input.organizationId}/${input.courseId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;

  const { data, error } = await auth.supabase.storage
    .from('learning-videos')
    .createSignedUploadUrl(path);

  if (error || !data) {
    return { error: 'Gagal menyiapkan URL unggahan langsung.' };
  }

  return { path, token: data.token, signedUrl: data.signedUrl };
}

export async function upsertLearningVideoAction(formData: FormData): Promise<LearningActionResult> {
  const organizationId = String(formData.get('organizationId') || '').trim();
  const courseId = String(formData.get('courseId') || '').trim();
  const sectionId = String(formData.get('sectionId') || '').trim();

  if (!isValidUuid(organizationId) || !isValidUuid(courseId) || !isValidUuid(sectionId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('learning.update_course', {
    organizationId,
    actionName: 'upsertLearningVideoAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const titleCheck = validateStringField(formData.get('title'), 'Judul materi video', {
    minLength: 2,
    maxLength: 150,
  });
  if (!titleCheck.valid) return { error: titleCheck.error };

  const lessonType = String(formData.get('lessonType') || 'video').trim() === 'text' ? 'text' : 'video';
  const provider =
    lessonType === 'text'
      ? ('text' as VideoProviderType)
      : (String(formData.get('videoProvider') || 'youtube').trim() as VideoProviderType);
  if (!VALID_PROVIDERS.has(provider)) return { error: 'Provider materi tidak valid.' };

  const rawSource = String(formData.get('videoSource') || '').trim();
  const sourceCheck = validateVideoSource(provider, rawSource);
  if (!sourceCheck.valid) return { error: sourceCheck.error };

  const contentMarkdown = String(formData.get('contentMarkdown') || '').trim();
  if (lessonType === 'text' && !contentMarkdown) {
    return { error: 'Konten bacaan materi wajib diisi untuk materi teks.' };
  }

  const durationSec = Number(formData.get('durationSeconds') || 0);

  const { error } = await auth.supabase.from('learning_videos').insert({
    course_id: courseId,
    section_id: sectionId,
    title: titleCheck.value,
    description: String(formData.get('description') || '').trim(),
    lesson_type: lessonType,
    content_markdown: contentMarkdown,
    video_provider: provider,
    video_source: sourceCheck.normalized,
    storage_path: provider === 'supabase_storage' ? sourceCheck.normalized : null,
    duration_seconds: !Number.isNaN(durationSec) && durationSec > 0 ? durationSec : null,
    sort_order: Math.max(1, Number(formData.get('sortOrder') || 1) || 1),
  });

  if (error) return { error: toSafeErrorMessage(error, 'Gagal menyimpan materi video.') };

  revalidatePath(`/organization/${organizationId}/learning`);
  return { success: true, message: 'Materi video berhasil ditambahkan.' };
}

export async function submitCourseForReviewAction(
  organizationId: string,
  courseId: string
): Promise<LearningActionResult> {
  if (!isValidUuid(organizationId) || !isValidUuid(courseId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('learning.publish_course', {
    organizationId,
    actionName: 'submitCourseForReviewAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const { count } = await auth.supabase
    .from('learning_videos')
    .select('id', { count: 'exact', head: true })
    .eq('course_id', courseId);

  if (!count || count === 0) {
    return { error: 'Tambahkan minimal satu materi video sebelum mengajukan publikasi.' };
  }

  const { error } = await auth.supabase
    .from('learning_courses')
    .update({ publication_status: 'pending_review', rejection_reason: null })
    .eq('id', courseId)
    .eq('organization_id', organizationId);

  if (error) return { error: toSafeErrorMessage(error, 'Gagal mengajukan moderasi kursus.') };

  revalidatePath(`/organization/${organizationId}/learning`);
  revalidatePath('/admin/learning');
  return {
    success: true,
    message: 'Kursus diajukan untuk moderasi Administrator Platform sebelum tampil di katalog.',
  };
}

export async function archiveLearningCourseAction(
  organizationId: string,
  courseId: string
): Promise<LearningActionResult> {
  if (!isValidUuid(organizationId) || !isValidUuid(courseId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('learning.publish_course', {
    organizationId,
    actionName: 'archiveLearningCourseAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const { error } = await auth.supabase
    .from('learning_courses')
    .update({ publication_status: 'archived' })
    .eq('id', courseId)
    .eq('organization_id', organizationId);

  if (error) return { error: toSafeErrorMessage(error, 'Gagal mengarsipkan kursus.') };

  revalidatePath('/learning');
  revalidatePath(`/organization/${organizationId}/learning`);
  return { success: true, message: 'Kursus berhasil diarsipkan.' };
}

// ==============================================================================
// 5. Platform Admin Course Moderation
// ==============================================================================
export async function getAdminLearningCourses() {
  const auth = await requirePlatformAdmin('getAdminLearningCourses');
  if (!auth.authorized) return { courses: [], error: auth.error };

  const { data, error } = await auth.supabase
    .from('learning_courses')
    .select('*, organizations (id, name, slug, verification_status)')
    .order('created_at', { ascending: false });

  if (error) return { courses: [], error: 'Gagal memuat daftar kursus.' };
  return { courses: data || [] };
}

export async function moderateLearningCourseAction(
  courseId: string,
  decision: 'published' | 'rejected',
  reason?: string
): Promise<LearningActionResult> {
  if (!isValidUuid(courseId)) return { error: 'ID kursus tidak valid.' };

  const auth = await requirePlatformAdmin('moderateLearningCourseAction');
  if (!auth.authorized) return { error: auth.error };

  if (decision === 'rejected' && (!reason || reason.trim().length < 5)) {
    return { error: 'Alasan penolakan minimal 5 karakter.' };
  }

  const { error } = await auth.supabase
    .from('learning_courses')
    .update({
      publication_status: decision,
      rejection_reason: decision === 'rejected' ? reason!.trim() : null,
      published_at: decision === 'published' ? new Date().toISOString() : null,
    })
    .eq('id', courseId);

  if (error) return { error: toSafeErrorMessage(error, 'Gagal memoderasi kursus.') };

  revalidatePath('/learning');
  revalidatePath('/admin/learning');
  return {
    success: true,
    message:
      decision === 'published'
        ? 'Kursus disetujui dan dipublikasikan ke katalog Learning Center.'
        : 'Kursus ditolak dengan alasan tercatat.',
  };
}

