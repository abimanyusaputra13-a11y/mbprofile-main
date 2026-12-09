import type { OrganizationRow } from '@/types/organization';

export type RecruitmentStatus = 'draft' | 'published' | 'closed' | 'archived';

export type QuestionType =
  | 'short_text'
  | 'long_text'
  | 'single_choice'
  | 'multiple_choice'
  | 'date'
  | 'file_upload';

export type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'in_review'
  | 'shortlisted'
  | 'interview'
  | 'accepted'
  | 'rejected'
  | 'withdrawn';

export type StageProgressStatus = 'pending' | 'in_progress' | 'passed' | 'failed' | 'skipped';

export interface RecruitmentFaq {
  question: string;
  answer: string;
}

export interface RecruitmentPeriodRow {
  id: string;
  organization_id: string;
  title: string;
  description: string;
  banner_url: string | null;
  selection_timeline: string | null;
  application_instructions: string | null;
  faqs: RecruitmentFaq[];
  allow_multiple_positions: boolean;
  registration_open_at: string;
  registration_close_at: string;
  recruitment_status: RecruitmentStatus;
  published_at: string | null;
  results_published_at: string | null;
  is_demo?: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface RecruitmentPositionRow {
  id: string;
  recruitment_period_id: string;
  division_id: string | null;
  title: string;
  description: string;
  requirements: string;
  quota: number | null;
  created_at: string;
  updated_at: string;
}

export interface RecruitmentRequirementRow {
  id: string;
  recruitment_period_id: string;
  title: string;
  description: string;
  is_mandatory: boolean;
  sort_order: number;
  created_at: string;
}

export interface RecruitmentQuestionRow {
  id: string;
  recruitment_period_id: string;
  question_text: string;
  question_type: QuestionType;
  options: string[];
  is_required: boolean;
  sort_order: number;
  created_at: string;
}

export interface RecruitmentStageRow {
  id: string;
  recruitment_period_id: string;
  name: string;
  description: string;
  sequence_order: number;
  start_date: string | null;
  end_date: string | null;
  applicant_visible_status: string;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface PublicRecruitmentItem {
  period: RecruitmentPeriodRow;
  organization: Pick<
    OrganizationRow,
    'id' | 'name' | 'slug' | 'logo_url' | 'category' | 'verification_status' | 'campus'
  >;
  positions: RecruitmentPositionRow[];
}

export interface PublicRecruitmentDetail {
  period: RecruitmentPeriodRow;
  organization: Pick<
    OrganizationRow,
    'id' | 'name' | 'slug' | 'logo_url' | 'short_description' | 'category' | 'verification_status' | 'campus'
  >;
  positions: RecruitmentPositionRow[];
  requirements: RecruitmentRequirementRow[];
  questions: RecruitmentQuestionRow[];
  stages: RecruitmentStageRow[];
}

export interface ApplicationRow {
  id: string;
  recruitment_period_id: string;
  position_id: string;
  applicant_id: string;
  application_number: string;
  current_status: ApplicationStatus;
  final_result_published: boolean;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApplicationAnswerRow {
  id: string;
  application_id: string;
  question_id: string;
  answer_text: string | null;
  answer_json: unknown;
}

export interface ApplicationDocumentRow {
  id: string;
  application_id: string;
  question_id: string | null;
  document_label: string;
  file_path: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  created_at: string;
}

export interface ApplicationStageProgressRow {
  id: string;
  application_id: string;
  stage_id: string;
  status: StageProgressStatus;
  applicant_message: string | null;
  schedule_at: string | null;
  location_or_link: string | null;
  is_published: boolean;
  updated_at: string;
}

export interface ApplicationStatusHistoryRow {
  id: string;
  application_id: string;
  previous_status: string | null;
  new_status: string;
  updated_by: string | null;
  public_explanation: string | null;
  created_at: string;
}

export interface ApplicationReviewRow {
  id: string;
  application_id: string;
  stage_id: string | null;
  reviewer_id: string;
  internal_notes: string;
  score: number | null;
  recommendation: 'strong_yes' | 'yes' | 'neutral' | 'no' | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationRow {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  link_url: string | null;
  is_read: boolean;
  created_at: string;
}

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  draft: 'Draft',
  submitted: 'Terkirim',
  in_review: 'Sedang Ditinjau',
  shortlisted: 'Lolos Seleksi Awal',
  interview: 'Tahap Wawancara',
  accepted: 'Diterima',
  rejected: 'Belum Lolos',
  withdrawn: 'Dibatalkan',
};

