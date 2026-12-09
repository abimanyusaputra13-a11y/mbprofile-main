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
import { Course, CourseWithDetails, CourseAttachment } from '@/types/course';

/**
 * Fetch all courses for Admin Dashboard (includes drafts & published)
 */
export async function getAdminCourses(): Promise<{ data: Course[]; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'getAdminCourses',
  });
  if (!auth.authorized) {
    return { data: [], error: auth.error };
  }

  try {
    const { data, error } = await auth.supabase
      .from('courses')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      logServerError('getAdminCourses', error);
      return { data: [], error: toSafeErrorMessage(error, 'Gagal memuat daftar mata kuliah.') };
    }

    return { data: data || [] };
  } catch (err: unknown) {
    logServerError('getAdminCourses', err);
    return { data: [], error: toSafeErrorMessage(err, 'Gagal memuat daftar mata kuliah.') };
  }
}

/**
 * Fetch a single course with all child relations
 */
export async function getAdminCourseDetails(
  courseId: string
): Promise<{ data: CourseWithDetails | null; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'getAdminCourseDetails',
  });
  if (!auth.authorized) {
    return { data: null, error: auth.error };
  }

  if (!isValidUuid(courseId)) {
    return { data: null, error: 'ID mata kuliah tidak valid.' };
  }

  try {
    const { data: course, error: courseError } = await auth.supabase
      .from('courses')
      .select('*')
      .eq('id', courseId)
      .single();

    if (courseError || !course) {
      return { data: null, error: 'Mata kuliah tidak ditemukan.' };
    }

    const [assessmentsRes, topicsRes, summariesRes, referencesRes, attachmentsRes] =
      await Promise.all([
        auth.supabase
          .from('course_assessments')
          .select('*')
          .eq('course_id', courseId)
          .order('display_order', { ascending: true }),
        auth.supabase
          .from('course_weekly_topics')
          .select('*')
          .eq('course_id', courseId)
          .order('display_order', { ascending: true }),
        auth.supabase
          .from('course_summaries')
          .select('*')
          .eq('course_id', courseId)
          .order('created_at', { ascending: true }),
        auth.supabase
          .from('course_references')
          .select('*')
          .eq('course_id', courseId)
          .order('is_primary', { ascending: false }),
        auth.supabase
          .from('course_attachments')
          .select('*')
          .eq('course_id', courseId)
          .order('created_at', { ascending: false }),
      ]);

    return {
      data: {
        ...course,
        assessments: assessmentsRes.data || [],
        weekly_topics: topicsRes.data || [],
        summaries: summariesRes.data || [],
        references: referencesRes.data || [],
        attachments: attachmentsRes.data || [],
      },
    };
  } catch (err: unknown) {
    logServerError('getAdminCourseDetails', err, { courseId });
    return { data: null, error: toSafeErrorMessage(err, 'Gagal memuat detail mata kuliah.') };
  }
}

/**
 * Create or update a course's basic information
 */
export async function saveCourseBasic(
  courseData: Partial<Course> & { name: string }
): Promise<{ data?: Course; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'saveCourseBasic',
  });
  if (!auth.authorized) {
    return { error: auth.error };
  }

  const nameCheck = validateStringField(courseData.name, 'Nama mata kuliah', { maxLength: 255 });
  if (!nameCheck.valid) return { error: nameCheck.error };

  const semesterCheck = validateNumberRange(courseData.semester, 'Semester', {
    min: 1,
    max: 8,
    integer: true,
    required: false,
  });
  if (!semesterCheck.valid) return { error: semesterCheck.error };

  const creditsCheck = validateNumberRange(courseData.credits, 'SKS', {
    min: 1,
    max: 20,
    integer: true,
    required: false,
  });
  if (!creditsCheck.valid) return { error: creditsCheck.error };

  if (courseData.id && !isValidUuid(courseData.id)) {
    return { error: 'ID mata kuliah tidak valid.' };
  }

  try {
    const payload = {
      code: courseData.code?.trim() || null,
      name: nameCheck.value,
      study_program: courseData.study_program?.trim() || null,
      semester: semesterCheck.value,
      credits: creditsCheck.value,
      academic_year: courseData.academic_year?.trim() || null,
      description: courseData.description?.trim() || null,
    };

    if (courseData.id) {
      const { data, error } = await auth.supabase
        .from('courses')
        .update(payload)
        .eq('id', courseData.id)
        .select()
        .single();

      if (error) {
        logServerError('saveCourseBasic:update', error, { courseId: courseData.id });
        return { error: toSafeErrorMessage(error, 'Gagal memperbarui mata kuliah.') };
      }
      revalidatePath('/admin');
      revalidatePath(`/admin/courses/${courseData.id}`);
      revalidatePath('/materi-soal');
      revalidatePath('/courses');
      return { data };
    } else {
      const { data, error } = await auth.supabase
        .from('courses')
        .insert({
          ...payload,
          is_published: false,
        })
        .select()
        .single();

      if (error) {
        logServerError('saveCourseBasic:insert', error);
        return { error: toSafeErrorMessage(error, 'Gagal menambahkan mata kuliah.') };
      }
      revalidatePath('/admin');
      return { data };
    }
  } catch (err: unknown) {
    logServerError('saveCourseBasic', err);
    return { error: toSafeErrorMessage(err, 'Gagal menyimpan mata kuliah.') };
  }
}

/**
 * Toggle published state of a course
 */
export async function toggleCoursePublish(
  courseId: string,
  isPublished: boolean
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('courses:publish', {
    actionName: 'toggleCoursePublish',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!isValidUuid(courseId)) {
    return { success: false, error: 'ID mata kuliah tidak valid.' };
  }

  try {
    const { error } = await auth.supabase
      .from('courses')
      .update({ is_published: Boolean(isPublished) })
      .eq('id', courseId);

    if (error) {
      logServerError('toggleCoursePublish', error, { courseId });
      return { success: false, error: toSafeErrorMessage(error, 'Gagal mengubah status publikasi.') };
    }

    revalidatePath('/admin');
    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath('/materi-soal');
    revalidatePath('/courses');
    return { success: true };
  } catch (err: unknown) {
    logServerError('toggleCoursePublish', err, { courseId });
    return { success: false, error: toSafeErrorMessage(err, 'Gagal mengubah status publikasi.') };
  }
}

/**
 * Delete a course and its storage attachments deliberately
 */
export async function deleteCourse(
  courseId: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'deleteCourse',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!isValidUuid(courseId)) {
    return { success: false, error: 'ID mata kuliah tidak valid.' };
  }

  try {
    const { data: attachments } = await auth.supabase
      .from('course_attachments')
      .select('storage_path')
      .eq('course_id', courseId);

    if (attachments && attachments.length > 0) {
      const paths = attachments.map((a) => a.storage_path).filter(Boolean);
      if (paths.length > 0) {
        await auth.supabase.storage.from('course-attachments').remove(paths);
      }
    }

    const { error } = await auth.supabase.from('courses').delete().eq('id', courseId);

    if (error) {
      logServerError('deleteCourse', error, { courseId });
      return { success: false, error: toSafeErrorMessage(error, 'Gagal menghapus mata kuliah.') };
    }

    revalidatePath('/admin');
    revalidatePath('/materi-soal');
    revalidatePath('/courses');
    return { success: true };
  } catch (err: unknown) {
    logServerError('deleteCourse', err, { courseId });
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menghapus mata kuliah.') };
  }
}

/**
 * Bulk update publication status of courses (publish or archive/draft)
 */
export async function bulkUpdateCoursePublish(
  courseIds: string[],
  isPublished: boolean
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('courses:publish', {
    actionName: 'bulkUpdateCoursePublish',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!courseIds || courseIds.length === 0) return { success: true };
  if (!courseIds.every(isValidUuid)) {
    return { success: false, error: 'Terdapat ID mata kuliah yang tidak valid.' };
  }

  try {
    const { error } = await auth.supabase
      .from('courses')
      .update({ is_published: Boolean(isPublished) })
      .in('id', courseIds);

    if (error) {
      logServerError('bulkUpdateCoursePublish', error);
      return { success: false, error: toSafeErrorMessage(error, 'Gagal memperbarui status mata kuliah.') };
    }

    revalidatePath('/admin');
    revalidatePath('/courses');
    revalidatePath('/materi-soal');
    revalidatePath('/');
    return { success: true };
  } catch (err: unknown) {
    logServerError('bulkUpdateCoursePublish', err);
    return { success: false, error: toSafeErrorMessage(err, 'Gagal memperbarui status mata kuliah.') };
  }
}

/**
 * Bulk delete courses and their storage attachments (all stored in course_attachments).
 */
export async function bulkDeleteCourses(
  courseIds: string[]
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'bulkDeleteCourses',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!courseIds || courseIds.length === 0) return { success: true };
  if (!courseIds.every(isValidUuid)) {
    return { success: false, error: 'Terdapat ID mata kuliah yang tidak valid.' };
  }

  try {
    const { data: attachments } = await auth.supabase
      .from('course_attachments')
      .select('storage_path')
      .in('course_id', courseIds);

    if (attachments && attachments.length > 0) {
      const paths = attachments.map((a) => a.storage_path).filter(Boolean);
      if (paths.length > 0) {
        await auth.supabase.storage.from('course-attachments').remove(paths);
      }
    }

    const { error } = await auth.supabase.from('courses').delete().in('id', courseIds);

    if (error) {
      logServerError('bulkDeleteCourses', error);
      return { success: false, error: toSafeErrorMessage(error, 'Gagal menghapus mata kuliah terpilih.') };
    }

    revalidatePath('/admin');
    revalidatePath('/courses');
    revalidatePath('/materi-soal');
    revalidatePath('/');
    return { success: true };
  } catch (err: unknown) {
    logServerError('bulkDeleteCourses', err);
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menghapus mata kuliah terpilih.') };
  }
}

/**
 * Save Assessment Component
 */
export async function saveAssessment(
  courseId: string,
  assessment: {
    id?: string;
    component_name: string;
    percentage: number | null;
    description?: string | null;
    display_order?: number;
  }
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'saveAssessment',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!isValidUuid(courseId) || (assessment.id && !isValidUuid(assessment.id))) {
    return { success: false, error: 'ID mata kuliah atau komponen penilaian tidak valid.' };
  }

  const nameCheck = validateStringField(assessment.component_name, 'Nama komponen penilaian', {
    maxLength: 150,
  });
  if (!nameCheck.valid) return { success: false, error: nameCheck.error };

  const pctCheck = validateNumberRange(assessment.percentage, 'Persentase bobot', {
    min: 0,
    max: 1000,
    required: false,
  });
  if (!pctCheck.valid) return { success: false, error: pctCheck.error };

  try {
    if (assessment.id) {
      const { error } = await auth.supabase
        .from('course_assessments')
        .update({
          component_name: nameCheck.value,
          percentage: pctCheck.value,
          description: assessment.description?.trim() || null,
          display_order: assessment.display_order ?? 0,
        })
        .eq('id', assessment.id)
        .eq('course_id', courseId);

      if (error) {
        logServerError('saveAssessment:update', error);
        return { success: false, error: toSafeErrorMessage(error, 'Gagal memperbarui komponen penilaian.') };
      }
    } else {
      const { error } = await auth.supabase.from('course_assessments').insert({
        course_id: courseId,
        component_name: nameCheck.value,
        percentage: pctCheck.value,
        description: assessment.description?.trim() || null,
        display_order: assessment.display_order ?? 0,
      });

      if (error) {
        logServerError('saveAssessment:insert', error);
        return { success: false, error: toSafeErrorMessage(error, 'Gagal menambahkan komponen penilaian.') };
      }
    }

    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath('/materi-soal');
    return { success: true };
  } catch (err: unknown) {
    logServerError('saveAssessment', err);
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menyimpan komponen penilaian.') };
  }
}

export async function deleteAssessment(
  courseId: string,
  assessmentId: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'deleteAssessment',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!isValidUuid(courseId) || !isValidUuid(assessmentId)) {
    return { success: false, error: 'ID tidak valid.' };
  }

  try {
    const { error } = await auth.supabase
      .from('course_assessments')
      .delete()
      .eq('id', assessmentId)
      .eq('course_id', courseId);

    if (error) {
      logServerError('deleteAssessment', error);
      return { success: false, error: toSafeErrorMessage(error, 'Gagal menghapus komponen penilaian.') };
    }

    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath('/materi-soal');
    return { success: true };
  } catch (err: unknown) {
    logServerError('deleteAssessment', err);
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menghapus komponen penilaian.') };
  }
}

/**
 * Save Weekly Topic (Supports ranges e.g. "Weeks 1–2")
 */
export async function saveWeeklyTopic(
  courseId: string,
  topic: {
    id?: string;
    week_number: string;
    topic_title: string;
    subtopics?: string | null;
    display_order?: number;
  }
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'saveWeeklyTopic',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!isValidUuid(courseId) || (topic.id && !isValidUuid(topic.id))) {
    return { success: false, error: 'ID tidak valid.' };
  }

  const weekCheck = validateStringField(topic.week_number, 'Minggu ke-', { maxLength: 50 });
  if (!weekCheck.valid) return { success: false, error: weekCheck.error };

  const titleCheck = validateStringField(topic.topic_title, 'Judul topik', { maxLength: 255 });
  if (!titleCheck.valid) return { success: false, error: titleCheck.error };

  try {
    if (topic.id) {
      const { error } = await auth.supabase
        .from('course_weekly_topics')
        .update({
          week_number: weekCheck.value,
          topic_title: titleCheck.value,
          subtopics: topic.subtopics?.trim() || null,
          display_order: topic.display_order ?? 0,
        })
        .eq('id', topic.id)
        .eq('course_id', courseId);

      if (error) {
        logServerError('saveWeeklyTopic:update', error);
        return { success: false, error: toSafeErrorMessage(error, 'Gagal memperbarui topik mingguan.') };
      }
    } else {
      const { error } = await auth.supabase.from('course_weekly_topics').insert({
        course_id: courseId,
        week_number: weekCheck.value,
        topic_title: titleCheck.value,
        subtopics: topic.subtopics?.trim() || null,
        display_order: topic.display_order ?? 0,
      });

      if (error) {
        logServerError('saveWeeklyTopic:insert', error);
        return { success: false, error: toSafeErrorMessage(error, 'Gagal menambahkan topik mingguan.') };
      }
    }

    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath('/materi-soal');
    return { success: true };
  } catch (err: unknown) {
    logServerError('saveWeeklyTopic', err);
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menyimpan topik mingguan.') };
  }
}

export async function deleteWeeklyTopic(
  courseId: string,
  topicId: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'deleteWeeklyTopic',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!isValidUuid(courseId) || !isValidUuid(topicId)) {
    return { success: false, error: 'ID tidak valid.' };
  }

  try {
    const { error } = await auth.supabase
      .from('course_weekly_topics')
      .delete()
      .eq('id', topicId)
      .eq('course_id', courseId);

    if (error) {
      logServerError('deleteWeeklyTopic', error);
      return { success: false, error: toSafeErrorMessage(error, 'Gagal menghapus topik mingguan.') };
    }

    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath('/materi-soal');
    return { success: true };
  } catch (err: unknown) {
    logServerError('deleteWeeklyTopic', err);
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menghapus topik mingguan.') };
  }
}

/**
 * Save Course Summary (Markdown or plain text)
 */
export async function saveSummary(
  courseId: string,
  summary: {
    id?: string;
    title: string;
    content: string;
    content_format?: 'markdown' | 'plain';
    author?: string | null;
    is_published?: boolean;
  }
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'saveSummary',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!isValidUuid(courseId) || (summary.id && !isValidUuid(summary.id))) {
    return { success: false, error: 'ID tidak valid.' };
  }

  const titleCheck = validateStringField(summary.title, 'Judul rangkuman', { maxLength: 255 });
  if (!titleCheck.valid) return { success: false, error: titleCheck.error };

  const contentCheck = validateStringField(summary.content, 'Isi rangkuman', { maxLength: 100000 });
  if (!contentCheck.valid) return { success: false, error: contentCheck.error };

  try {
    if (summary.id) {
      const { error } = await auth.supabase
        .from('course_summaries')
        .update({
          title: titleCheck.value,
          content: contentCheck.value,
          content_format: summary.content_format || 'markdown',
          author: summary.author?.trim() || null,
          is_published: summary.is_published ?? true,
        })
        .eq('id', summary.id)
        .eq('course_id', courseId);

      if (error) {
        logServerError('saveSummary:update', error);
        return { success: false, error: toSafeErrorMessage(error, 'Gagal memperbarui rangkuman.') };
      }
    } else {
      const { error } = await auth.supabase.from('course_summaries').insert({
        course_id: courseId,
        title: titleCheck.value,
        content: contentCheck.value,
        content_format: summary.content_format || 'markdown',
        author: summary.author?.trim() || null,
        is_published: summary.is_published ?? true,
      });

      if (error) {
        logServerError('saveSummary:insert', error);
        return { success: false, error: toSafeErrorMessage(error, 'Gagal menambahkan rangkuman.') };
      }
    }

    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath('/materi-soal');
    return { success: true };
  } catch (err: unknown) {
    logServerError('saveSummary', err);
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menyimpan rangkuman.') };
  }
}

export async function deleteSummary(
  courseId: string,
  summaryId: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'deleteSummary',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!isValidUuid(courseId) || !isValidUuid(summaryId)) {
    return { success: false, error: 'ID tidak valid.' };
  }

  try {
    const { error } = await auth.supabase
      .from('course_summaries')
      .delete()
      .eq('id', summaryId)
      .eq('course_id', courseId);

    if (error) {
      logServerError('deleteSummary', error);
      return { success: false, error: toSafeErrorMessage(error, 'Gagal menghapus rangkuman.') };
    }

    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath('/materi-soal');
    return { success: true };
  } catch (err: unknown) {
    logServerError('deleteSummary', err);
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menghapus rangkuman.') };
  }
}

/**
 * Save Course Reference
 */
export async function saveReference(
  courseId: string,
  ref: {
    id?: string;
    title: string;
    author: string;
    publication_year?: string | null;
    publisher?: string | null;
    url?: string | null;
    is_primary?: boolean;
  }
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'saveReference',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!isValidUuid(courseId) || (ref.id && !isValidUuid(ref.id))) {
    return { success: false, error: 'ID tidak valid.' };
  }

  const titleCheck = validateStringField(ref.title, 'Judul referensi', { maxLength: 300 });
  if (!titleCheck.valid) return { success: false, error: titleCheck.error };

  const authorCheck = validateStringField(ref.author, 'Penulis referensi', { maxLength: 255 });
  if (!authorCheck.valid) return { success: false, error: authorCheck.error };

  const refUrl = ref.url?.trim() || '';
  if (refUrl && !isSafeHttpOrRelativeUrl(refUrl)) {
    return { success: false, error: 'URL referensi tidak valid atau tidak aman.' };
  }

  try {
    if (ref.id) {
      const { error } = await auth.supabase
        .from('course_references')
        .update({
          title: titleCheck.value,
          author: authorCheck.value,
          publication_year: ref.publication_year?.trim() || null,
          publisher: ref.publisher?.trim() || null,
          url: refUrl || null,
          is_primary: ref.is_primary ?? true,
        })
        .eq('id', ref.id)
        .eq('course_id', courseId);

      if (error) {
        logServerError('saveReference:update', error);
        return { success: false, error: toSafeErrorMessage(error, 'Gagal memperbarui referensi.') };
      }
    } else {
      const { error } = await auth.supabase.from('course_references').insert({
        course_id: courseId,
        title: titleCheck.value,
        author: authorCheck.value,
        publication_year: ref.publication_year?.trim() || null,
        publisher: ref.publisher?.trim() || null,
        url: refUrl || null,
        is_primary: ref.is_primary ?? true,
      });

      if (error) {
        logServerError('saveReference:insert', error);
        return { success: false, error: toSafeErrorMessage(error, 'Gagal menambahkan referensi.') };
      }
    }

    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath('/materi-soal');
    return { success: true };
  } catch (err: unknown) {
    logServerError('saveReference', err);
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menyimpan referensi.') };
  }
}

export async function deleteReference(
  courseId: string,
  refId: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'deleteReference',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!isValidUuid(courseId) || !isValidUuid(refId)) {
    return { success: false, error: 'ID tidak valid.' };
  }

  try {
    const { error } = await auth.supabase
      .from('course_references')
      .delete()
      .eq('id', refId)
      .eq('course_id', courseId);

    if (error) {
      logServerError('deleteReference', error);
      return { success: false, error: toSafeErrorMessage(error, 'Gagal menghapus referensi.') };
    }

    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath('/materi-soal');
    return { success: true };
  } catch (err: unknown) {
    logServerError('deleteReference', err);
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menghapus referensi.') };
  }
}

/**
 * Upload Course Attachment (uses authenticated admin client respecting Storage RLS)
 */
export async function uploadCourseAttachment(
  courseId: string,
  formData: FormData
): Promise<{ data?: CourseAttachment; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'uploadCourseAttachment',
  });
  if (!auth.authorized) return { error: auth.error };

  if (!isValidUuid(courseId)) {
    return { error: 'ID mata kuliah tidak valid.' };
  }

  const fileCheck = validateFileUpload(formData.get('file') as File | null, {
    label: 'Berkas lampiran',
    allowedMimeTypes: ALLOWED_DOCUMENT_MIME_TYPES,
    maxSizeBytes: MAX_UPLOAD_SIZE_BYTES,
    required: true,
  });
  if (!fileCheck.valid || !fileCheck.file) {
    return { error: fileCheck.valid ? 'Berkas wajib dilampirkan.' : fileCheck.error };
  }

  const file = fileCheck.file;
  const category = ((formData.get('category') as string) || 'Dokumen').trim().slice(0, 50);
  const sanitizedName = sanitizeStorageFilename(file.name);
  const storagePath = `courses/${courseId}/${Date.now()}_${sanitizedName}`;

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const { error: uploadError } = await auth.supabase.storage
      .from('course-attachments')
      .upload(storagePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      logServerError('uploadCourseAttachment:storage', uploadError, { courseId });
      return { error: 'Gagal mengunggah berkas ke penyimpanan.' };
    }

    const { data: attachmentRecord, error: dbError } = await auth.supabase
      .from('course_attachments')
      .insert({
        course_id: courseId,
        file_name: file.name,
        storage_path: storagePath,
        mime_type: file.type,
        file_size_bytes: file.size,
        file_category: category,
        is_published: true,
      })
      .select()
      .single();

    if (dbError) {
      logServerError('uploadCourseAttachment:db', dbError, { courseId });
      await auth.supabase.storage.from('course-attachments').remove([storagePath]);
      return { error: toSafeErrorMessage(dbError, 'Gagal menyimpan metadata berkas.') };
    }

    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath('/materi-soal');
    return { data: attachmentRecord };
  } catch (err: unknown) {
    logServerError('uploadCourseAttachment', err, { courseId });
    return { error: toSafeErrorMessage(err, 'Gagal mengunggah berkas lampiran.') };
  }
}

/**
 * Delete Course Attachment
 */
export async function deleteCourseAttachment(
  courseId: string,
  attachmentId: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'deleteCourseAttachment',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!isValidUuid(courseId) || !isValidUuid(attachmentId)) {
    return { success: false, error: 'ID tidak valid.' };
  }

  try {
    const { data: attachment, error: fetchError } = await auth.supabase
      .from('course_attachments')
      .select('storage_path')
      .eq('id', attachmentId)
      .eq('course_id', courseId)
      .single();

    if (fetchError || !attachment) {
      return { success: false, error: 'Lampiran tidak ditemukan.' };
    }

    await auth.supabase.storage.from('course-attachments').remove([attachment.storage_path]);

    const { error: deleteError } = await auth.supabase
      .from('course_attachments')
      .delete()
      .eq('id', attachmentId)
      .eq('course_id', courseId);

    if (deleteError) {
      logServerError('deleteCourseAttachment', deleteError, { courseId, attachmentId });
      return { success: false, error: toSafeErrorMessage(deleteError, 'Gagal menghapus lampiran.') };
    }

    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath('/materi-soal');
    return { success: true };
  } catch (err: unknown) {
    logServerError('deleteCourseAttachment', err, { courseId, attachmentId });
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menghapus lampiran.') };
  }
}

/**
 * Generate a short-lived Signed URL for downloading an attachment.
 * Checks whether the course & attachment are published, OR caller is platform_admin.
 */
export async function getAttachmentDownloadUrl(
  attachmentId: string
): Promise<{ url?: string; error?: string }> {
  if (!isValidUuid(attachmentId)) {
    return { error: 'ID lampiran tidak valid.' };
  }

  try {
    const sessionClient = await createClient();
    const publicClient = createPublicClient();
    const lookupClient = sessionClient || publicClient;

    if (!lookupClient) return { error: 'Database belum terhubung.' };

    const { data: attachment, error: attError } = await lookupClient
      .from('course_attachments')
      .select('*, courses!inner(is_published)')
      .eq('id', attachmentId)
      .single();

    if (attError || !attachment) {
      return { error: 'Berkas lampiran tidak ditemukan.' };
    }

    const coursesObj = attachment.courses as { is_published?: boolean } | null;
    const isCoursePublished = Boolean(coursesObj?.is_published);
    const isAttachmentPublished = Boolean(attachment.is_published);

    if (!isCoursePublished || !isAttachmentPublished) {
      const { context } = await getAuthContext();
      if (!context.isPlatformAdmin) {
        logSecurityEvent('unauthorized_attachment_download', { attachmentId });
        return { error: 'Akses ditolak: Berkas ini berstatus draf atau privat.' };
      }
    }

    const adminClient = createAdminClient();
    const storageClient = adminClient || lookupClient;

    const { data: signedData, error: signError } = await storageClient.storage
      .from('course-attachments')
      .createSignedUrl(attachment.storage_path, 3600);

    if (signError || !signedData?.signedUrl) {
      return { error: 'Gagal membuat tautan unduhan aman.' };
    }

    // Increment download count using privileged client after authorization check passed
    if (adminClient) {
      await adminClient
        .from('course_attachments')
        .update({ download_count: (attachment.download_count || 0) + 1 })
        .eq('id', attachmentId);
    }

    return { url: signedData.signedUrl };
  } catch (err: unknown) {
    logServerError('getAttachmentDownloadUrl', err, { attachmentId });
    return { error: toSafeErrorMessage(err, 'Gagal membuat tautan unduhan aman.') };
  }
}

/**
 * Public action: Fetch published courses with their published details for /materi-soal
 */
export async function getPublicPublishedCourses(): Promise<{
  data: CourseWithDetails[];
  error?: string;
  isLiveDb: boolean;
}> {
  await connection();
  const supabase = createPublicClient();

  if (!supabase) {
    return { data: [], isLiveDb: false };
  }

  try {
    const { data: courses, error } = await supabase
      .from('courses')
      .select('*')
      .eq('is_published', true)
      .order('code', { ascending: true });

    if (error) {
      logServerError('getPublicPublishedCourses', error);
      return {
        data: [],
        error: toSafeErrorMessage(error, 'Gagal memuat daftar mata kuliah.'),
        isLiveDb: true,
      };
    }

    if (!courses || courses.length === 0) {
      return { data: [], isLiveDb: true };
    }

    const courseIds = courses.map((c) => c.id);

    const [assessmentsRes, topicsRes, summariesRes, referencesRes, attachmentsRes] =
      await Promise.all([
        supabase
          .from('course_assessments')
          .select('*')
          .in('course_id', courseIds)
          .order('display_order', { ascending: true }),
        supabase
          .from('course_weekly_topics')
          .select('*')
          .in('course_id', courseIds)
          .order('display_order', { ascending: true }),
        supabase
          .from('course_summaries')
          .select('*')
          .in('course_id', courseIds)
          .eq('is_published', true)
          .order('created_at', { ascending: true }),
        supabase
          .from('course_references')
          .select('*')
          .in('course_id', courseIds)
          .order('is_primary', { ascending: false }),
        supabase
          .from('course_attachments')
          .select('*')
          .in('course_id', courseIds)
          .eq('is_published', true)
          .order('created_at', { ascending: false }),
      ]);

    const enriched: CourseWithDetails[] = courses.map((c) => ({
      ...c,
      assessments: (assessmentsRes.data || []).filter((a) => a.course_id === c.id),
      weekly_topics: (topicsRes.data || []).filter((t) => t.course_id === c.id),
      summaries: (summariesRes.data || []).filter((s) => s.course_id === c.id),
      references: (referencesRes.data || []).filter((r) => r.course_id === c.id),
      attachments: (attachmentsRes.data || []).filter((at) => at.course_id === c.id),
    }));

    return { data: enriched, isLiveDb: true };
  } catch (err: unknown) {
    logServerError('getPublicPublishedCourses', err);
    return {
      data: [],
      error: toSafeErrorMessage(err, 'Gagal memuat data dari database.'),
      isLiveDb: true,
    };
  }
}
