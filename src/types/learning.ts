import type { OrganizationRow } from '@/types/organization';

export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced';
export type CoursePublicationStatus =
  | 'draft'
  | 'pending_review'
  | 'published'
  | 'rejected'
  | 'archived';
export type CourseAccessType = 'free';
export type LessonType = 'video' | 'text';
export type VideoProviderType = 'youtube' | 'supabase_storage' | 'external_url' | 'text';

export interface LearningCategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
}

export interface LearningCourseRow {
  id: string;
  organization_id: string;
  category_id: string | null;
  title: string;
  slug: string;
  short_description: string;
  full_description: string;
  learning_objectives: string;
  thumbnail_url: string | null;
  difficulty_level: DifficultyLevel;
  estimated_duration: string;
  publication_status: CoursePublicationStatus;
  rejection_reason: string | null;
  access_type: CourseAccessType;
  enrollment_count: number;
  instructor_name?: string;
  instructor_title?: string;
  instructor_bio?: string;
  is_demo?: boolean;
  created_by: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LearningSectionRow {
  id: string;
  course_id: string;
  title: string;
  description: string;
  sort_order: number;
}

export interface LearningVideoRow {
  id: string;
  section_id: string;
  course_id: string;
  title: string;
  description: string;
  lesson_type?: LessonType;
  content_markdown?: string;
  video_provider: VideoProviderType;
  video_source: string;
  storage_path: string | null;
  duration_seconds: number | null;
  mime_type: string | null;
  file_size_bytes: number | null;
  is_preview: boolean;
  sort_order: number;
}

export interface LearningEnrollmentRow {
  id: string;
  course_id: string;
  user_id: string;
  enrolled_at: string;
  last_accessed_at: string;
  completed_at: string | null;
}

export interface LearningProgressRow {
  id: string;
  enrollment_id: string;
  course_id: string;
  video_id: string;
  user_id: string;
  is_completed: boolean;
  watched_seconds: number;
  last_position_seconds: number;
  completed_at: string | null;
  updated_at: string;
}

export interface LearningReviewRow {
  id: string;
  course_id: string;
  user_id: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface PublicCourseCardItem {
  course: LearningCourseRow;
  organization: Pick<OrganizationRow, 'id' | 'name' | 'slug' | 'logo_url' | 'verification_status'>;
  category: Pick<LearningCategoryRow, 'id' | 'name' | 'slug'> | null;
}

export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  beginner: 'Pemula',
  intermediate: 'Menengah',
  advanced: 'Lanjutan',
};

export const COURSE_STATUS_LABELS: Record<CoursePublicationStatus, string> = {
  draft: 'Draft',
  pending_review: 'Menunggu Moderasi',
  published: 'Dipublikasikan',
  rejected: 'Ditolak',
  archived: 'Diarsipkan',
};

