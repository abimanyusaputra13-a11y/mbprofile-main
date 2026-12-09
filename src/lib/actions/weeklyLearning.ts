'use server';

import { connection } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient, createAdminClient, createPublicClient } from '@/lib/supabase/server';
import { getAuthContext, requirePermission } from '@/lib/auth';
import { logSecurityEvent, logServerError, toSafeErrorMessage } from '@/lib/errors';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  MAX_UPLOAD_SIZE_BYTES,
  isValidUuid,
  sanitizeStorageFilename,
  validateFileUpload,
  validateNumberRange,
  validateStringField,
} from '@/lib/validation';
import {
  WeeklyMaterial,
  CourseQuiz,
  QuizQuestion,
  QuizQuestionOption,
  CourseWeeklyTopic,
  CourseAttachment,
  Course,
  QuestionType,
} from '@/types/course';

// ==============================================================================
// 1. Weekly Topic & Learning Data Fetchers
// ==============================================================================

export interface WeeklyLearningPageData {
  course: Course;
  allWeeklyTopics: CourseWeeklyTopic[];
  currentTopic: CourseWeeklyTopic;
  materials: WeeklyMaterial[];
  attachments: CourseAttachment[];
  quizzes: CourseQuiz[];
  isAdmin: boolean;
  error?: string;
}

export async function getWeeklyTopicLearningData(
  courseId: string,
  topicId: string
): Promise<WeeklyLearningPageData | { error: string }> {
  await connection();
  if (!isValidUuid(courseId) || !isValidUuid(topicId)) {
    return { error: 'ID mata kuliah atau topik tidak valid.' };
  }

  const { context, supabase: sessionClient } = await getAuthContext();
  const isAdmin = context.isPlatformAdmin;
  const adminClient = createAdminClient();
  const supabase = isAdmin
    ? sessionClient
    : adminClient || createPublicClient() || sessionClient;

  if (!supabase) return { error: 'Konfigurasi database belum tersedia.' };

  try {
    const { data: course, error: courseError } = await supabase
      .from('courses')
      .select('*')
      .eq('id', courseId)
      .single();

    if (courseError || !course) {
      return { error: 'Mata kuliah tidak ditemukan.' };
    }

    if (!course.is_published && !isAdmin) {
      return { error: 'Mata kuliah ini belum dipublikasikan.' };
    }

    let topicsQuery = supabase
      .from('course_weekly_topics')
      .select('*')
      .eq('course_id', courseId)
      .order('display_order', { ascending: true });

    if (!isAdmin) {
      topicsQuery = topicsQuery.eq('is_published', true);
    }

    const { data: allTopics, error: topicsError } = await topicsQuery;
    if (topicsError) {
      logServerError('getWeeklyTopicLearningData:topics', topicsError, { courseId });
      return { error: toSafeErrorMessage(topicsError, 'Gagal memuat topik mingguan.') };
    }

    const currentTopic = (allTopics || []).find((t) => t.id === topicId);
    if (!currentTopic) {
      return { error: 'Topik mingguan tidak ditemukan atau belum dipublikasikan.' };
    }

    let materialsQuery = supabase
      .from('weekly_materials')
      .select('*')
      .eq('weekly_topic_id', topicId)
      .order('sort_order', { ascending: true });

    if (!isAdmin) {
      materialsQuery = materialsQuery.eq('is_published', true);
    }

    const { data: materials, error: materialsError } = await materialsQuery;
    if (materialsError) {
      logServerError('getWeeklyTopicLearningData:materials', materialsError, { topicId });
      return { error: toSafeErrorMessage(materialsError, 'Gagal memuat materi mingguan.') };
    }

    let attachmentsQuery = supabase
      .from('course_attachments')
      .select('*')
      .eq('weekly_topic_id', topicId)
      .order('created_at', { ascending: false });

    if (!isAdmin) {
      attachmentsQuery = attachmentsQuery.eq('is_published', true);
    }

    const { data: attachmentsRaw, error: attError } = await attachmentsQuery;
    if (attError) {
      logServerError('getWeeklyTopicLearningData:attachments', attError, { topicId });
      return { error: toSafeErrorMessage(attError, 'Gagal memuat lampiran mingguan.') };
    }

    // Generate signed URLs only for already-filtered/authorized attachments
    const adminClient = createAdminClient();
    const storageClient = adminClient || supabase;

    const attachments: CourseAttachment[] = await Promise.all(
      (attachmentsRaw || []).map(async (att) => {
        const { data: signedData } = await storageClient.storage
          .from('course-attachments')
          .createSignedUrl(att.storage_path, 3600);
        return {
          ...att,
          signedUrl: signedData?.signedUrl || undefined,
        };
      })
    );

    let quizzesQuery = supabase
      .from('course_quizzes')
      .select('*, quiz_questions(id, points)')
      .eq('weekly_topic_id', topicId)
      .order('created_at', { ascending: true });

    if (!isAdmin) {
      quizzesQuery = quizzesQuery.eq('is_published', true);
    }

    const { data: quizzesRaw, error: quizError } = await quizzesQuery;
    if (quizError) {
      logServerError('getWeeklyTopicLearningData:quizzes', quizError, { topicId });
      return { error: toSafeErrorMessage(quizError, 'Gagal memuat daftar kuis.') };
    }

    const quizzes: CourseQuiz[] = (quizzesRaw || []).map((q) => {
      const qList = (q.quiz_questions as { id: string; points: number }[]) || [];
      const totalPoints = qList.reduce((sum, item) => sum + (Number(item.points) || 0), 0);
      return {
        ...q,
        question_count: qList.length,
        total_points: totalPoints,
        quiz_questions: undefined,
      };
    });

    return {
      course,
      allWeeklyTopics: allTopics || [],
      currentTopic,
      materials: materials || [],
      attachments,
      quizzes,
      isAdmin,
    };
  } catch (err: unknown) {
    logServerError('getWeeklyTopicLearningData', err, { courseId, topicId });
    return { error: toSafeErrorMessage(err, 'Gagal memuat halaman pembelajaran mingguan.') };
  }
}

// ==============================================================================
// 2. Weekly Material Management (Admin)
// ==============================================================================

export async function saveWeeklyMaterial(data: {
  id?: string;
  course_id: string;
  weekly_topic_id: string;
  title: string;
  content: string;
  content_format?: 'markdown' | 'plain';
  sort_order?: number;
  status?: 'draft' | 'published';
  is_published?: boolean;
}): Promise<{ data?: WeeklyMaterial; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'saveWeeklyMaterial',
  });
  if (!auth.authorized) return { error: auth.error };

  if (!isValidUuid(data.course_id) || !isValidUuid(data.weekly_topic_id)) {
    return { error: 'ID mata kuliah atau topik mingguan tidak valid.' };
  }
  if (data.id && !isValidUuid(data.id)) {
    return { error: 'ID materi tidak valid.' };
  }

  const titleCheck = validateStringField(data.title, 'Judul materi', { maxLength: 255 });
  if (!titleCheck.valid) return { error: titleCheck.error };

  const contentCheck = validateStringField(data.content, 'Konten materi', { maxLength: 200000 });
  if (!contentCheck.valid) return { error: contentCheck.error };

  try {
    const isPub = data.is_published ?? data.status === 'published';
    const record = {
      course_id: data.course_id,
      weekly_topic_id: data.weekly_topic_id,
      title: titleCheck.value,
      content: contentCheck.value,
      content_format: data.content_format || 'markdown',
      sort_order: data.sort_order ?? 0,
      status: isPub ? 'published' : 'draft',
      is_published: isPub,
      created_by: auth.context.user?.id || null,
      updated_at: new Date().toISOString(),
    };

    if (data.id) {
      const { data: updated, error } = await auth.supabase
        .from('weekly_materials')
        .update(record)
        .eq('id', data.id)
        .eq('course_id', data.course_id)
        .select()
        .single();

      if (error) {
        logServerError('saveWeeklyMaterial:update', error);
        return { error: toSafeErrorMessage(error, 'Gagal memperbarui materi mingguan.') };
      }
      revalidatePath(`/courses/${data.course_id}/weeks/${data.weekly_topic_id}`);
      revalidatePath(`/admin/courses/${data.course_id}`);
      return { data: updated };
    } else {
      const { data: inserted, error } = await auth.supabase
        .from('weekly_materials')
        .insert(record)
        .select()
        .single();

      if (error) {
        logServerError('saveWeeklyMaterial:insert', error);
        return { error: toSafeErrorMessage(error, 'Gagal menyimpan materi mingguan.') };
      }
      revalidatePath(`/courses/${data.course_id}/weeks/${data.weekly_topic_id}`);
      revalidatePath(`/admin/courses/${data.course_id}`);
      return { data: inserted };
    }
  } catch (err: unknown) {
    logServerError('saveWeeklyMaterial', err);
    return { error: toSafeErrorMessage(err, 'Gagal menyimpan materi mingguan.') };
  }
}

export async function deleteWeeklyMaterial(
  materialId: string,
  courseId: string,
  topicId: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'deleteWeeklyMaterial',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!isValidUuid(materialId) || !isValidUuid(courseId) || !isValidUuid(topicId)) {
    return { success: false, error: 'ID tidak valid.' };
  }

  try {
    const { error } = await auth.supabase
      .from('weekly_materials')
      .delete()
      .eq('id', materialId)
      .eq('course_id', courseId);

    if (error) {
      logServerError('deleteWeeklyMaterial', error);
      return { success: false, error: toSafeErrorMessage(error, 'Gagal menghapus materi mingguan.') };
    }

    revalidatePath(`/courses/${courseId}/weeks/${topicId}`);
    revalidatePath(`/admin/courses/${courseId}`);
    return { success: true };
  } catch (err: unknown) {
    logServerError('deleteWeeklyMaterial', err);
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menghapus materi mingguan.') };
  }
}

// ==============================================================================
// 3. Weekly Topic Details Management (Admin)
// ==============================================================================

export async function saveWeeklyTopicExtended(data: {
  id?: string;
  course_id: string;
  week_number: string;
  topic_title: string;
  description?: string | null;
  learning_objectives?: string | null;
  subtopics?: string | null;
  display_order?: number;
  is_published?: boolean;
}): Promise<{ data?: CourseWeeklyTopic; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'saveWeeklyTopicExtended',
  });
  if (!auth.authorized) return { error: auth.error };

  if (!isValidUuid(data.course_id) || (data.id && !isValidUuid(data.id))) {
    return { error: 'ID tidak valid.' };
  }

  const weekCheck = validateStringField(data.week_number, 'Minggu ke-', { maxLength: 50 });
  if (!weekCheck.valid) return { error: weekCheck.error };

  const titleCheck = validateStringField(data.topic_title, 'Judul topik', { maxLength: 255 });
  if (!titleCheck.valid) return { error: titleCheck.error };

  try {
    const record = {
      course_id: data.course_id,
      week_number: weekCheck.value,
      topic_title: titleCheck.value,
      description: data.description?.trim() || null,
      learning_objectives: data.learning_objectives?.trim() || null,
      subtopics: data.subtopics?.trim() || null,
      display_order: data.display_order ?? 0,
      is_published: data.is_published ?? true,
      updated_at: new Date().toISOString(),
    };

    if (data.id) {
      const { data: updated, error } = await auth.supabase
        .from('course_weekly_topics')
        .update(record)
        .eq('id', data.id)
        .eq('course_id', data.course_id)
        .select()
        .single();

      if (error) {
        logServerError('saveWeeklyTopicExtended:update', error);
        return { error: toSafeErrorMessage(error, 'Gagal memperbarui topik mingguan.') };
      }
      revalidatePath(`/courses/${data.course_id}/weeks/${data.id}`);
      revalidatePath(`/admin/courses/${data.course_id}`);
      return { data: updated };
    } else {
      const { data: inserted, error } = await auth.supabase
        .from('course_weekly_topics')
        .insert(record)
        .select()
        .single();

      if (error) {
        logServerError('saveWeeklyTopicExtended:insert', error);
        return { error: toSafeErrorMessage(error, 'Gagal menyimpan topik mingguan.') };
      }
      revalidatePath(`/admin/courses/${data.course_id}`);
      return { data: inserted };
    }
  } catch (err: unknown) {
    logServerError('saveWeeklyTopicExtended', err);
    return { error: toSafeErrorMessage(err, 'Gagal menyimpan topik mingguan.') };
  }
}

// ==============================================================================
// 4. Weekly Attachment Upload & Link to Topic (Admin)
// ==============================================================================

export async function uploadWeeklyAttachment(
  courseId: string,
  topicId: string,
  formData: FormData,
  materialId?: string
): Promise<{ data?: CourseAttachment; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'uploadWeeklyAttachment',
  });
  if (!auth.authorized) return { error: auth.error };

  if (!isValidUuid(courseId) || !isValidUuid(topicId)) {
    return { error: 'ID mata kuliah atau topik tidak valid.' };
  }
  if (materialId && !isValidUuid(materialId)) {
    return { error: 'ID materi tidak valid.' };
  }

  const fileCheck = validateFileUpload(formData.get('file') as File | null, {
    label: 'Berkas lampiran',
    allowedMimeTypes: ALLOWED_DOCUMENT_MIME_TYPES,
    maxSizeBytes: MAX_UPLOAD_SIZE_BYTES,
    required: true,
  });
  if (!fileCheck.valid || !fileCheck.file) {
    return { error: fileCheck.valid ? 'Berkas tidak boleh kosong.' : fileCheck.error };
  }

  const file = fileCheck.file;
  const category = ((formData.get('category') as string) || 'Slide Dosen').trim().slice(0, 50);
  const sanitizedName = sanitizeStorageFilename(file.name);
  const storagePath = `courses/${courseId}/weeks/${topicId}/${Date.now()}_${sanitizedName}`;

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const { error: uploadError } = await auth.supabase.storage
      .from('course-attachments')
      .upload(storagePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      logServerError('uploadWeeklyAttachment:storage', uploadError, { courseId, topicId });
      return { error: 'Gagal mengunggah berkas ke penyimpanan.' };
    }

    const { data: attachmentRecord, error: dbError } = await auth.supabase
      .from('course_attachments')
      .insert({
        course_id: courseId,
        weekly_topic_id: topicId,
        material_id: materialId || null,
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
      logServerError('uploadWeeklyAttachment:db', dbError, { courseId, topicId });
      await auth.supabase.storage.from('course-attachments').remove([storagePath]);
      return { error: toSafeErrorMessage(dbError, 'Gagal menyimpan metadata berkas.') };
    }

    const storageClient = createAdminClient() || auth.supabase;
    const { data: signedData } = await storageClient.storage
      .from('course-attachments')
      .createSignedUrl(storagePath, 3600);

    revalidatePath(`/courses/${courseId}/weeks/${topicId}`);
    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath('/materi-soal');
    return {
      data: {
        ...attachmentRecord,
        signedUrl: signedData?.signedUrl || undefined,
      },
    };
  } catch (err: unknown) {
    logServerError('uploadWeeklyAttachment', err, { courseId, topicId });
    return { error: toSafeErrorMessage(err, 'Gagal mengunggah berkas lampiran.') };
  }
}

export async function updateWeeklyAttachment(
  courseId: string,
  topicId: string,
  attachmentId: string,
  data: {
    file_name: string;
    file_category: string;
    is_published?: boolean;
  },
  newFileFormData?: FormData
): Promise<{ data?: CourseAttachment; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'updateWeeklyAttachment',
  });
  if (!auth.authorized) return { error: auth.error };

  if (!isValidUuid(courseId) || !isValidUuid(topicId) || !isValidUuid(attachmentId)) {
    return { error: 'ID tidak valid.' };
  }

  const nameCheck = validateStringField(data.file_name, 'Nama berkas', { maxLength: 255 });
  if (!nameCheck.valid) return { error: nameCheck.error };

  try {
    const { data: currentAtt, error: fetchErr } = await auth.supabase
      .from('course_attachments')
      .select('*')
      .eq('id', attachmentId)
      .eq('course_id', courseId)
      .single();

    if (fetchErr || !currentAtt) {
      return { error: 'Berkas tidak ditemukan.' };
    }

    let storagePath = currentAtt.storage_path;
    let mimeType = currentAtt.mime_type;
    let fileSizeBytes = currentAtt.file_size_bytes;

    if (newFileFormData) {
      const fileCheck = validateFileUpload(newFileFormData.get('file') as File | null, {
        label: 'Berkas pengganti',
        allowedMimeTypes: ALLOWED_DOCUMENT_MIME_TYPES,
        maxSizeBytes: MAX_UPLOAD_SIZE_BYTES,
        required: false,
      });
      if (!fileCheck.valid) return { error: fileCheck.error };

      if (fileCheck.file) {
        const file = fileCheck.file;
        const sanitizedName = sanitizeStorageFilename(file.name);
        const newStoragePath = `courses/${courseId}/weeks/${topicId}/${Date.now()}_${sanitizedName}`;

        const buffer = Buffer.from(await file.arrayBuffer());
        const { error: uploadError } = await auth.supabase.storage
          .from('course-attachments')
          .upload(newStoragePath, buffer, {
            contentType: file.type,
            upsert: false,
          });

        if (uploadError) {
          logServerError('updateWeeklyAttachment:upload', uploadError, { attachmentId });
          return { error: 'Gagal mengunggah berkas pengganti.' };
        }

        await auth.supabase.storage.from('course-attachments').remove([currentAtt.storage_path]);

        storagePath = newStoragePath;
        mimeType = file.type;
        fileSizeBytes = file.size;
      }
    }

    const { data: updated, error: updateErr } = await auth.supabase
      .from('course_attachments')
      .update({
        file_name: nameCheck.value,
        file_category: data.file_category.trim().slice(0, 50),
        storage_path: storagePath,
        mime_type: mimeType,
        file_size_bytes: fileSizeBytes,
        is_published: data.is_published ?? currentAtt.is_published,
      })
      .eq('id', attachmentId)
      .eq('course_id', courseId)
      .select()
      .single();

    if (updateErr) {
      logServerError('updateWeeklyAttachment:db', updateErr, { attachmentId });
      return { error: toSafeErrorMessage(updateErr, 'Gagal memperbarui lampiran.') };
    }

    const storageClient = createAdminClient() || auth.supabase;
    const { data: signedData } = await storageClient.storage
      .from('course-attachments')
      .createSignedUrl(storagePath, 3600);

    revalidatePath(`/courses/${courseId}/weeks/${topicId}`);
    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath('/materi-soal');

    return {
      data: {
        ...updated,
        signedUrl: signedData?.signedUrl || undefined,
      },
    };
  } catch (err: unknown) {
    logServerError('updateWeeklyAttachment', err, { attachmentId });
    return { error: toSafeErrorMessage(err, 'Gagal memperbarui lampiran.') };
  }
}

export async function deleteWeeklyAttachment(
  courseId: string,
  topicId: string,
  attachmentId: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('courses:manage', {
    actionName: 'deleteWeeklyAttachment',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!isValidUuid(courseId) || !isValidUuid(topicId) || !isValidUuid(attachmentId)) {
    return { success: false, error: 'ID tidak valid.' };
  }

  try {
    const { data: attachment, error: fetchErr } = await auth.supabase
      .from('course_attachments')
      .select('storage_path')
      .eq('id', attachmentId)
      .eq('course_id', courseId)
      .single();

    if (fetchErr || !attachment) {
      return { success: false, error: 'Berkas tidak ditemukan.' };
    }

    await auth.supabase.storage.from('course-attachments').remove([attachment.storage_path]);

    const { error: delErr } = await auth.supabase
      .from('course_attachments')
      .delete()
      .eq('id', attachmentId)
      .eq('course_id', courseId);

    if (delErr) {
      logServerError('deleteWeeklyAttachment', delErr, { attachmentId });
      return { success: false, error: toSafeErrorMessage(delErr, 'Gagal menghapus lampiran.') };
    }

    revalidatePath(`/courses/${courseId}/weeks/${topicId}`);
    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath('/materi-soal');
    return { success: true };
  } catch (err: unknown) {
    logServerError('deleteWeeklyAttachment', err, { attachmentId });
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menghapus lampiran.') };
  }
}

// ==============================================================================
// 5. Quiz Authoring & Management (Admin)
// ==============================================================================

export async function getAdminQuizDetails(quizId: string): Promise<{
  data?: CourseQuiz;
  error?: string;
}> {
  const auth = await requirePermission('quizzes:manage', {
    actionName: 'getAdminQuizDetails',
  });
  if (!auth.authorized) return { error: auth.error };

  if (!isValidUuid(quizId)) {
    return { error: 'ID kuis tidak valid.' };
  }

  try {
    const { data: quiz, error: quizError } = await auth.supabase
      .from('course_quizzes')
      .select(
        '*, course:courses(id, name, code), weekly_topic:course_weekly_topics(id, week_number, topic_title)'
      )
      .eq('id', quizId)
      .single();

    if (quizError || !quiz) return { error: 'Kuis tidak ditemukan.' };

    const { data: questions, error: qError } = await auth.supabase
      .from('quiz_questions')
      .select('*, quiz_question_options(*)')
      .eq('quiz_id', quizId)
      .order('display_order', { ascending: true });

    if (qError) {
      logServerError('getAdminQuizDetails:questions', qError, { quizId });
      return { error: toSafeErrorMessage(qError, 'Gagal memuat soal kuis.') };
    }

    const formattedQuestions: QuizQuestion[] = (questions || []).map((q) => {
      const opts = (q.quiz_question_options as QuizQuestionOption[]) || [];
      opts.sort((a, b) => a.display_order - b.display_order);
      return {
        ...q,
        options: opts,
        quiz_question_options: undefined,
      };
    });

    const totalPoints = formattedQuestions.reduce(
      (sum, item) => sum + (Number(item.points) || 0),
      0
    );

    return {
      data: {
        ...quiz,
        questions: formattedQuestions,
        question_count: formattedQuestions.length,
        total_points: totalPoints,
      },
    };
  } catch (err: unknown) {
    logServerError('getAdminQuizDetails', err, { quizId });
    return { error: toSafeErrorMessage(err, 'Gagal memuat detail kuis.') };
  }
}

export async function saveQuizBasic(data: {
  id?: string;
  course_id: string;
  weekly_topic_id: string;
  title: string;
  description?: string | null;
  time_limit_minutes?: number | null;
  passing_score?: number;
  max_attempts?: number;
  shuffle_questions?: boolean;
  shuffle_options?: boolean;
  show_correct_answers_after_submission?: boolean;
  is_published?: boolean;
}): Promise<{ data?: CourseQuiz; error?: string }> {
  const auth = await requirePermission('quizzes:manage', {
    actionName: 'saveQuizBasic',
  });
  if (!auth.authorized) return { error: auth.error };

  if (!isValidUuid(data.course_id) || !isValidUuid(data.weekly_topic_id)) {
    return { error: 'ID mata kuliah atau topik mingguan tidak valid.' };
  }
  if (data.id && !isValidUuid(data.id)) {
    return { error: 'ID kuis tidak valid.' };
  }

  const titleCheck = validateStringField(data.title, 'Judul kuis', { maxLength: 255 });
  if (!titleCheck.valid) return { error: titleCheck.error };

  const passingCheck = validateNumberRange(data.passing_score ?? 70, 'Nilai batas kelulusan', {
    min: 0,
    max: 100,
  });
  if (!passingCheck.valid) return { error: passingCheck.error };

  const timeLimitCheck = validateNumberRange(data.time_limit_minutes, 'Batas waktu (menit)', {
    min: 1,
    max: 600,
    integer: true,
    required: false,
  });
  if (!timeLimitCheck.valid) return { error: timeLimitCheck.error };

  const attemptsCheck = validateNumberRange(data.max_attempts ?? 3, 'Maksimal percobaan', {
    min: 1,
    max: 100,
    integer: true,
  });
  if (!attemptsCheck.valid) return { error: attemptsCheck.error };

  try {
    const isPub = data.is_published ?? true;
    const record = {
      course_id: data.course_id,
      weekly_topic_id: data.weekly_topic_id,
      title: titleCheck.value,
      description: data.description?.trim() || null,
      time_limit_minutes: timeLimitCheck.value,
      passing_score: passingCheck.value ?? 70.0,
      max_attempts: attemptsCheck.value ?? 3,
      shuffle_questions: Boolean(data.shuffle_questions),
      shuffle_options: Boolean(data.shuffle_options),
      show_correct_answers_after_submission: data.show_correct_answers_after_submission ?? true,
      status: isPub ? 'published' : 'draft',
      is_published: isPub,
      created_by: auth.context.user?.id || null,
      updated_at: new Date().toISOString(),
    };

    if (data.id) {
      const { data: updated, error } = await auth.supabase
        .from('course_quizzes')
        .update(record)
        .eq('id', data.id)
        .eq('course_id', data.course_id)
        .select()
        .single();

      if (error) {
        logServerError('saveQuizBasic:update', error);
        return { error: toSafeErrorMessage(error, 'Gagal memperbarui kuis.') };
      }
      revalidatePath(`/courses/${data.course_id}/weeks/${data.weekly_topic_id}`);
      revalidatePath(`/admin/courses/${data.course_id}`);
      return { data: updated };
    } else {
      const { data: inserted, error } = await auth.supabase
        .from('course_quizzes')
        .insert(record)
        .select()
        .single();

      if (error) {
        logServerError('saveQuizBasic:insert', error);
        return { error: toSafeErrorMessage(error, 'Gagal membuat kuis.') };
      }
      revalidatePath(`/courses/${data.course_id}/weeks/${data.weekly_topic_id}`);
      revalidatePath(`/admin/courses/${data.course_id}`);
      return { data: inserted };
    }
  } catch (err: unknown) {
    logServerError('saveQuizBasic', err);
    return { error: toSafeErrorMessage(err, 'Gagal menyimpan kuis.') };
  }
}

export async function saveQuizQuestion(data: {
  id?: string;
  quiz_id: string;
  question_text: string;
  question_type: QuestionType;
  points: number;
  display_order?: number;
  explanation?: string | null;
  options: {
    id?: string;
    option_text: string;
    is_correct: boolean;
    display_order: number;
  }[];
}): Promise<{ data?: QuizQuestion; error?: string }> {
  const auth = await requirePermission('quizzes:manage', {
    actionName: 'saveQuizQuestion',
  });
  if (!auth.authorized) return { error: auth.error };

  if (!isValidUuid(data.quiz_id) || (data.id && !isValidUuid(data.id))) {
    return { error: 'ID kuis atau soal tidak valid.' };
  }

  const questionTextCheck = validateStringField(data.question_text, 'Teks soal', {
    maxLength: 5000,
  });
  if (!questionTextCheck.valid) return { error: questionTextCheck.error };

  if (!Array.isArray(data.options) || data.options.length < 2) {
    return { error: 'Soal minimal harus memiliki 2 pilihan jawaban.' };
  }

  if (data.options.some((opt) => !opt.option_text || !opt.option_text.trim())) {
    return { error: 'Semua teks pilihan jawaban wajib diisi.' };
  }

  const correctCount = data.options.filter((o) => o.is_correct).length;
  if (data.question_type === 'single_choice' && correctCount !== 1) {
    return { error: 'Soal Pilihan Ganda Tunggal harus memiliki tepat 1 jawaban benar.' };
  }
  if (data.question_type === 'true_false' && correctCount !== 1) {
    return { error: 'Soal Benar/Salah harus memiliki tepat 1 jawaban benar.' };
  }
  if (data.question_type === 'multiple_choice' && correctCount < 1) {
    return { error: 'Soal Pilihan Ganda Berganda minimal memiliki 1 jawaban benar.' };
  }

  const pointsCheck = validateNumberRange(data.points, 'Poin soal', {
    min: 1,
    max: 1000,
    required: true,
  });
  if (!pointsCheck.valid || pointsCheck.value === null) {
    return { error: pointsCheck.valid ? 'Poin soal wajib diisi.' : pointsCheck.error };
  }

  try {
    let questionId = data.id;
    const qRecord = {
      quiz_id: data.quiz_id,
      question_text: questionTextCheck.value,
      question_type: data.question_type,
      points: pointsCheck.value,
      display_order: data.display_order ?? 0,
      explanation: data.explanation?.trim() || null,
    };

    if (questionId) {
      const { error: qUpdateError } = await auth.supabase
        .from('quiz_questions')
        .update(qRecord)
        .eq('id', questionId)
        .eq('quiz_id', data.quiz_id);
      if (qUpdateError) {
        logServerError('saveQuizQuestion:update', qUpdateError);
        return { error: toSafeErrorMessage(qUpdateError, 'Gagal memperbarui soal.') };
      }
    } else {
      const { data: qInserted, error: qInsertError } = await auth.supabase
        .from('quiz_questions')
        .insert(qRecord)
        .select()
        .single();
      if (qInsertError || !qInserted) {
        logServerError('saveQuizQuestion:insert', qInsertError);
        return { error: toSafeErrorMessage(qInsertError, 'Gagal menyimpan soal.') };
      }
      questionId = qInserted.id;
    }

    const { error: delOptErr } = await auth.supabase
      .from('quiz_question_options')
      .delete()
      .eq('question_id', questionId);

    if (delOptErr) {
      logServerError('saveQuizQuestion:deleteOptions', delOptErr);
      return { error: toSafeErrorMessage(delOptErr, 'Gagal memperbarui pilihan jawaban.') };
    }

    const optionsToInsert = data.options.map((opt, idx) => ({
      question_id: questionId!,
      option_text: opt.option_text.trim(),
      is_correct: Boolean(opt.is_correct),
      display_order: opt.display_order ?? idx,
    }));

    const { data: insertedOptions, error: optError } = await auth.supabase
      .from('quiz_question_options')
      .insert(optionsToInsert)
      .select();

    if (optError) {
      logServerError('saveQuizQuestion:insertOptions', optError);
      return { error: toSafeErrorMessage(optError, 'Gagal menyimpan pilihan jawaban.') };
    }

    const { data: quizMeta } = await auth.supabase
      .from('course_quizzes')
      .select('course_id, weekly_topic_id')
      .eq('id', data.quiz_id)
      .single();

    if (quizMeta) {
      revalidatePath(`/courses/${quizMeta.course_id}/weeks/${quizMeta.weekly_topic_id}`);
      revalidatePath(
        `/courses/${quizMeta.course_id}/weeks/${quizMeta.weekly_topic_id}/quiz/${data.quiz_id}`
      );
      revalidatePath(`/admin/courses/${quizMeta.course_id}`);
    }
    revalidatePath(`/admin/quizzes/${data.quiz_id}`);
    revalidatePath('/admin/quizzes');

    return {
      data: {
        id: questionId!,
        quiz_id: data.quiz_id,
        question_text: qRecord.question_text,
        question_type: data.question_type,
        points: qRecord.points,
        display_order: qRecord.display_order,
        explanation: qRecord.explanation,
        created_at: new Date().toISOString(),
        options: (insertedOptions as QuizQuestionOption[]) || [],
      },
    };
  } catch (err: unknown) {
    logServerError('saveQuizQuestion', err);
    return { error: toSafeErrorMessage(err, 'Gagal menyimpan soal kuis.') };
  }
}

export async function deleteQuizQuestion(
  questionId: string,
  quizId: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('quizzes:manage', {
    actionName: 'deleteQuizQuestion',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!isValidUuid(questionId) || !isValidUuid(quizId)) {
    return { success: false, error: 'ID tidak valid.' };
  }

  try {
    const { data: quizMeta } = await auth.supabase
      .from('course_quizzes')
      .select('course_id, weekly_topic_id')
      .eq('id', quizId)
      .single();

    const { error } = await auth.supabase
      .from('quiz_questions')
      .delete()
      .eq('id', questionId)
      .eq('quiz_id', quizId);

    if (error) {
      logServerError('deleteQuizQuestion', error);
      return { success: false, error: toSafeErrorMessage(error, 'Gagal menghapus soal.') };
    }

    if (quizMeta) {
      revalidatePath(`/courses/${quizMeta.course_id}/weeks/${quizMeta.weekly_topic_id}`);
      revalidatePath(
        `/courses/${quizMeta.course_id}/weeks/${quizMeta.weekly_topic_id}/quiz/${quizId}`
      );
      revalidatePath(`/admin/courses/${quizMeta.course_id}`);
    }
    revalidatePath(`/admin/quizzes/${quizId}`);
    revalidatePath('/admin/quizzes');

    return { success: true };
  } catch (err: unknown) {
    logServerError('deleteQuizQuestion', err);
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menghapus soal.') };
  }
}

export async function deleteQuiz(
  quizId: string,
  courseId: string,
  topicId: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('quizzes:manage', {
    actionName: 'deleteQuiz',
  });
  if (!auth.authorized) return { success: false, error: auth.error };

  if (!isValidUuid(quizId) || !isValidUuid(courseId) || !isValidUuid(topicId)) {
    return { success: false, error: 'ID tidak valid.' };
  }

  try {
    const { error } = await auth.supabase
      .from('course_quizzes')
      .delete()
      .eq('id', quizId)
      .eq('course_id', courseId);

    if (error) {
      logServerError('deleteQuiz', error);
      return { success: false, error: toSafeErrorMessage(error, 'Gagal menghapus kuis.') };
    }

    revalidatePath(`/courses/${courseId}/weeks/${topicId}`);
    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath('/admin/quizzes');
    return { success: true };
  } catch (err: unknown) {
    logServerError('deleteQuiz', err);
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menghapus kuis.') };
  }
}

export async function toggleQuizPublishStatus(
  quizId: string,
  isPublished: boolean
): Promise<{ data?: CourseQuiz; error?: string }> {
  const auth = await requirePermission('quizzes:manage', {
    actionName: 'toggleQuizPublishStatus',
  });
  if (!auth.authorized) return { error: auth.error };

  if (!isValidUuid(quizId)) {
    return { error: 'ID kuis tidak valid.' };
  }

  try {
    const { data: updated, error } = await auth.supabase
      .from('course_quizzes')
      .update({
        is_published: Boolean(isPublished),
        status: isPublished ? 'published' : 'draft',
        updated_at: new Date().toISOString(),
      })
      .eq('id', quizId)
      .select()
      .single();

    if (error) {
      logServerError('toggleQuizPublishStatus', error);
      return { error: toSafeErrorMessage(error, 'Gagal mengubah status publikasi kuis.') };
    }

    if (updated) {
      revalidatePath(`/courses/${updated.course_id}/weeks/${updated.weekly_topic_id}`);
      revalidatePath(`/admin/courses/${updated.course_id}`);
      revalidatePath(`/admin/quizzes/${quizId}`);
      revalidatePath('/admin/quizzes');
    }

    return { data: updated };
  } catch (err: unknown) {
    logServerError('toggleQuizPublishStatus', err);
    return { error: toSafeErrorMessage(err, 'Gagal mengubah status publikasi kuis.') };
  }
}

export async function getAllAdminQuizzes(): Promise<{
  data?: CourseQuiz[];
  error?: string;
}> {
  const auth = await requirePermission('quizzes:manage', {
    actionName: 'getAllAdminQuizzes',
  });
  if (!auth.authorized) return { error: auth.error };

  try {
    const { data: quizzes, error } = await auth.supabase
      .from('course_quizzes')
      .select(
        '*, course:courses(id, name, code), weekly_topic:course_weekly_topics(id, week_number, topic_title), quiz_questions(id, points)'
      )
      .order('created_at', { ascending: false });

    if (error) {
      logServerError('getAllAdminQuizzes', error);
      return { error: toSafeErrorMessage(error, 'Gagal memuat daftar kuis.') };
    }

    const formatted: CourseQuiz[] = (quizzes || []).map((q) => {
      const qList = (q.quiz_questions as { id: string; points: number }[]) || [];
      const totalPoints = qList.reduce((sum, item) => sum + (Number(item.points) || 0), 0);
      return {
        ...q,
        question_count: qList.length,
        total_points: totalPoints,
        quiz_questions: undefined,
      };
    });

    return { data: formatted };
  } catch (err: unknown) {
    logServerError('getAllAdminQuizzes', err);
    return { error: toSafeErrorMessage(err, 'Gagal memuat daftar kuis.') };
  }
}

// ==============================================================================
// 6. Student Quiz Experience & Scoring (Secure Server-Side Logic)
// ==============================================================================

export interface StudentQuizPayload {
  id: string;
  course_id: string;
  weekly_topic_id: string;
  title: string;
  description: string | null;
  time_limit_minutes: number | null;
  passing_score: number;
  max_attempts: number;
  total_points: number;
  question_count: number;
  course?: { id: string; name: string; code?: string };
  weekly_topic?: { id: string; week_number: string; topic_title: string };
  questions: {
    id: string;
    question_text: string;
    question_type: QuestionType;
    points: number;
    display_order: number;
    options: {
      id: string;
      option_text: string;
      display_order: number;
    }[];
  }[];
}

export async function getStudentQuiz(quizId: string): Promise<{
  data?: StudentQuizPayload;
  error?: string;
}> {
  await connection();
  if (!isValidUuid(quizId)) {
    return { error: 'ID kuis tidak valid.' };
  }

  const { context, supabase: sessionClient } = await getAuthContext();
  const isAdmin = context.isPlatformAdmin;
  const adminClient = createAdminClient();
  const supabase = isAdmin
    ? sessionClient
    : adminClient || createPublicClient() || sessionClient;

  if (!supabase) return { error: 'Konfigurasi database belum tersedia.' };

  try {
    const { data: quiz, error: quizError } = await supabase
      .from('course_quizzes')
      .select(
        '*, course:courses(id, name, code, is_published), weekly_topic:course_weekly_topics(id, week_number, topic_title, is_published)'
      )
      .eq('id', quizId)
      .single();

    if (quizError || !quiz) {
      return { error: 'Kuis tidak ditemukan.' };
    }

    const courseMeta = quiz.course as {
      id: string;
      name: string;
      code?: string;
      is_published?: boolean;
    } | null;
    const topicMeta = quiz.weekly_topic as {
      id: string;
      week_number: string;
      topic_title: string;
      is_published?: boolean;
    } | null;

    if (
      !isAdmin &&
      (!quiz.is_published || !courseMeta?.is_published || !topicMeta?.is_published)
    ) {
      logSecurityEvent('unauthorized_unpublished_quiz_access', { quizId });
      return { error: 'Kuis tidak tersedia.' };
    }

    // Explicitly project ONLY non-sensitive columns; never request is_correct or explanation.
    const { data: questions, error: qError } = await supabase
      .from('quiz_questions')
      .select(
        'id, quiz_id, question_text, question_type, points, display_order, quiz_question_options(id, option_text, display_order)'
      )
      .eq('quiz_id', quizId)
      .order('display_order', { ascending: true });

    if (qError) {
      logServerError('getStudentQuiz:questions', qError, { quizId });
      return { error: toSafeErrorMessage(qError, 'Gagal memuat daftar soal kuis.') };
    }

    let formattedQuestions = (questions || []).map((q) => {
      const rawOpts =
        (q.quiz_question_options as { id: string; option_text: string; display_order: number }[]) ||
        [];
      // Sanitize each option strictly to only public fields
      let opts = rawOpts.map((o) => ({
        id: o.id,
        option_text: o.option_text,
        display_order: o.display_order,
      }));

      if (quiz.shuffle_options) {
        opts = [...opts].sort(() => Math.random() - 0.5);
      } else {
        opts.sort((a, b) => a.display_order - b.display_order);
      }

      return {
        id: q.id,
        question_text: q.question_text,
        question_type: q.question_type as QuestionType,
        points: Number(q.points) || 10,
        display_order: q.display_order,
        options: opts,
      };
    });

    if (quiz.shuffle_questions) {
      formattedQuestions = [...formattedQuestions].sort(() => Math.random() - 0.5);
    }

    const totalPoints = formattedQuestions.reduce((sum, item) => sum + item.points, 0);

    return {
      data: {
        id: quiz.id,
        course_id: quiz.course_id,
        weekly_topic_id: quiz.weekly_topic_id,
        title: quiz.title,
        description: quiz.description,
        time_limit_minutes: quiz.time_limit_minutes,
        passing_score: Number(quiz.passing_score) || 70,
        max_attempts: quiz.max_attempts || 3,
        total_points: totalPoints,
        question_count: formattedQuestions.length,
        course: courseMeta
          ? { id: courseMeta.id, name: courseMeta.name, code: courseMeta.code }
          : undefined,
        weekly_topic: topicMeta
          ? {
              id: topicMeta.id,
              week_number: topicMeta.week_number,
              topic_title: topicMeta.topic_title,
            }
          : undefined,
        questions: formattedQuestions,
      },
    };
  } catch (err: unknown) {
    logServerError('getStudentQuiz', err, { quizId });
    return { error: toSafeErrorMessage(err, 'Gagal memuat kuis.') };
  }
}

export interface QuizSubmissionData {
  quiz_id: string;
  student_name: string;
  student_identifier?: string;
  answers: {
    question_id: string;
    selected_option_ids: string[];
  }[];
}

export interface QuizAttemptResult {
  attempt_id: string;
  quiz_id: string;
  student_name: string;
  score: number;
  max_score: number;
  percentage: number;
  is_passed: boolean;
  passing_score: number;
  feedback: string;
  detailed_results?: {
    question_id: string;
    question_text: string;
    question_type: QuestionType;
    points: number;
    awarded_points: number;
    is_correct: boolean;
    user_selected_ids: string[];
    correct_option_ids: string[];
    explanation?: string | null;
    options: { id: string; option_text: string; is_correct: boolean }[];
  }[];
}

export async function submitQuizAttempt(
  submission: QuizSubmissionData
): Promise<{ data?: QuizAttemptResult; error?: string }> {
  await connection();

  if (!isValidUuid(submission?.quiz_id)) {
    return { error: 'ID kuis tidak valid.' };
  }

  const nameCheck = validateStringField(submission.student_name, 'Nama mahasiswa', {
    maxLength: 150,
  });
  if (!nameCheck.valid) {
    return { error: 'Nama mahasiswa wajib diisi untuk mencatat pengerjaan kuis.' };
  }

  const studentIdentifier = submission.student_identifier?.trim().slice(0, 50) || null;

  if (!Array.isArray(submission.answers)) {
    return { error: 'Format jawaban kuis tidak valid.' };
  }

  const { context, supabase: sessionClient } = await getAuthContext();
  const isAdmin = context.isPlatformAdmin;
  // Server-side grading requires reading authoritative is_correct and writing quiz_attempts
  // when RLS restricts public access to answer keys and attempt records.
  const adminClient = createAdminClient();
  const gradingClient = adminClient || sessionClient || (await createClient());

  if (!gradingClient) {
    return { error: 'Konfigurasi database belum tersedia.' };
  }

  try {
    // 1. Fetch Quiz with parent course & topic publication status
    const { data: quiz, error: quizError } = await gradingClient
      .from('course_quizzes')
      .select(
        '*, course:courses(is_published), weekly_topic:course_weekly_topics(is_published)'
      )
      .eq('id', submission.quiz_id)
      .single();

    if (quizError || !quiz) {
      return { error: 'Kuis tidak ditemukan.' };
    }

    const courseMeta = quiz.course as { is_published?: boolean } | null;
    const topicMeta = quiz.weekly_topic as { is_published?: boolean } | null;

    if (
      !isAdmin &&
      (!quiz.is_published || !courseMeta?.is_published || !topicMeta?.is_published)
    ) {
      logSecurityEvent('unauthorized_quiz_submission', { quizId: submission.quiz_id });
      return { error: 'Kuis belum dipublikasikan atau tidak tersedia.' };
    }

    const now = Date.now();
    if (quiz.available_from && now < new Date(quiz.available_from).getTime()) {
      return { error: 'Kuis belum dibuka untuk pengerjaan.' };
    }
    if (quiz.available_until && now > new Date(quiz.available_until).getTime()) {
      return { error: 'Batas waktu akses kuis telah berakhir.' };
    }

    // Track attempt number & enforce max_attempts when authenticated user exists
    let attemptNumber = 1;
    if (context.user?.id) {
      const { count } = await gradingClient
        .from('quiz_attempts')
        .select('id', { count: 'exact', head: true })
        .eq('quiz_id', submission.quiz_id)
        .eq('user_id', context.user.id);

      const previousCount = count ?? 0;
      if (quiz.max_attempts && previousCount >= quiz.max_attempts) {
        return {
          error: `Anda telah mencapai batas maksimal percobaan (${quiz.max_attempts}x) untuk kuis ini.`,
        };
      }
      attemptNumber = previousCount + 1;
    }

    // 2. Fetch Authoritative Questions and Options with is_correct strictly on Server
    const { data: dbQuestions, error: qError } = await gradingClient
      .from('quiz_questions')
      .select('*, quiz_question_options(*)')
      .eq('quiz_id', submission.quiz_id);

    if (qError || !dbQuestions || dbQuestions.length === 0) {
      logServerError('submitQuizAttempt:questions', qError, { quizId: submission.quiz_id });
      return { error: 'Tidak dapat memvalidasi soal kuis.' };
    }

    // 3. Calculate Score on Server Side
    let totalScore = 0;
    let totalMaxScore = 0;
    const responseRecordsToInsert: {
      question_id: string;
      selected_option_ids: string[];
      is_correct: boolean;
      awarded_points: number;
    }[] = [];

    const detailedResults: NonNullable<QuizAttemptResult['detailed_results']> = [];

    const answersMap = new Map<string, string[]>();
    for (const ans of submission.answers) {
      if (!isValidUuid(ans?.question_id)) continue;
      const validIds = Array.isArray(ans.selected_option_ids)
        ? Array.from(new Set(ans.selected_option_ids.filter(isValidUuid)))
        : [];
      answersMap.set(ans.question_id, validIds);
    }

    for (const q of dbQuestions) {
      const qPoints = Number(q.points) || 10;
      totalMaxScore += qPoints;

      const options = (q.quiz_question_options as QuizQuestionOption[]) || [];
      const validOptionSet = new Set(options.map((o) => o.id));
      const correctOptionIds = options.filter((o) => o.is_correct).map((o) => o.id);
      const userSelectedIds = (answersMap.get(q.id) || []).filter((id) =>
        validOptionSet.has(id)
      );

      let isCorrect = false;
      let awardedPoints = 0;

      if (q.question_type === 'single_choice' || q.question_type === 'true_false') {
        if (
          userSelectedIds.length === 1 &&
          correctOptionIds.length === 1 &&
          userSelectedIds[0] === correctOptionIds[0]
        ) {
          isCorrect = true;
          awardedPoints = qPoints;
        }
      } else if (q.question_type === 'multiple_choice') {
        const sortedUser = [...userSelectedIds].sort();
        const sortedCorrect = [...correctOptionIds].sort();
        if (
          sortedUser.length === sortedCorrect.length &&
          sortedUser.every((val, idx) => val === sortedCorrect[idx])
        ) {
          isCorrect = true;
          awardedPoints = qPoints;
        }
      }

      totalScore += awardedPoints;

      responseRecordsToInsert.push({
        question_id: q.id,
        selected_option_ids: userSelectedIds,
        is_correct: isCorrect,
        awarded_points: awardedPoints,
      });

      detailedResults.push({
        question_id: q.id,
        question_text: q.question_text,
        question_type: q.question_type as QuestionType,
        points: qPoints,
        awarded_points: awardedPoints,
        is_correct: isCorrect,
        user_selected_ids: userSelectedIds,
        correct_option_ids: quiz.show_correct_answers_after_submission ? correctOptionIds : [],
        explanation: quiz.show_correct_answers_after_submission ? q.explanation : null,
        options: options.map((opt) => ({
          id: opt.id,
          option_text: opt.option_text,
          is_correct: quiz.show_correct_answers_after_submission
            ? Boolean(opt.is_correct)
            : false,
        })),
      });
    }

    const percentage = totalMaxScore > 0 ? (totalScore / totalMaxScore) * 100 : 0;
    const isPassed = percentage >= (Number(quiz.passing_score) || 70);

    let feedback = '';
    if (percentage === 100) {
      feedback = 'Luar biasa! Anda berhasil menjawab seluruh pertanyaan dengan sempurna (100%).';
    } else if (isPassed) {
      feedback = `Selamat! Anda berhasil mencapai nilai kelulusan dengan skor ${percentage.toFixed(0)}%.`;
    } else {
      feedback = `Nilai Anda (${percentage.toFixed(0)}%) belum mencapai ambang batas kelulusan (${quiz.passing_score}%). Silakan pelajari kembali materi mingguan.`;
    }

    // 4. Record Attempt
    const { data: attemptRecord, error: attemptError } = await gradingClient
      .from('quiz_attempts')
      .insert({
        quiz_id: submission.quiz_id,
        user_id: context.user?.id || null,
        student_name: nameCheck.value,
        student_identifier: studentIdentifier,
        attempt_number: attemptNumber,
        started_at: new Date(Date.now() - 60000).toISOString(),
        submitted_at: new Date().toISOString(),
        status: 'completed',
        score: totalScore,
        max_score: totalMaxScore,
        percentage: Number(percentage.toFixed(2)),
        is_passed: isPassed,
        feedback,
      })
      .select()
      .single();

    if (attemptError || !attemptRecord) {
      logServerError('submitQuizAttempt:attemptInsert', attemptError, {
        quizId: submission.quiz_id,
      });
      return { error: toSafeErrorMessage(attemptError, 'Gagal mencatat hasil kuis.') };
    }

    // 5. Record Individual Responses
    if (responseRecordsToInsert.length > 0) {
      const responsesWithAttempt = responseRecordsToInsert.map((r) => ({
        ...r,
        attempt_id: attemptRecord.id,
      }));
      const { error: respError } = await gradingClient
        .from('quiz_attempt_responses')
        .insert(responsesWithAttempt);

      if (respError) {
        logServerError('submitQuizAttempt:responsesInsert', respError, {
          attemptId: attemptRecord.id,
        });
      }
    }

    return {
      data: {
        attempt_id: attemptRecord.id,
        quiz_id: quiz.id,
        student_name: nameCheck.value,
        score: totalScore,
        max_score: totalMaxScore,
        percentage: Number(percentage.toFixed(1)),
        is_passed: isPassed,
        passing_score: Number(quiz.passing_score) || 70,
        feedback,
        detailed_results: quiz.show_correct_answers_after_submission
          ? detailedResults
          : undefined,
      },
    };
  } catch (err: unknown) {
    logServerError('submitQuizAttempt', err, { quizId: submission.quiz_id });
    return { error: toSafeErrorMessage(err, 'Gagal memproses jawaban kuis.') };
  }
}
