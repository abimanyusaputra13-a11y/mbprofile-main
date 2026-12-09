import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPublicLearningCourseBySlug } from '@/lib/actions/learning';
import { getAuthContext } from '@/lib/auth';
import { DIFFICULTY_LABELS } from '@/types/learning';
import { PageContainer } from '@/components/layout/PageContainer';
import { Badge } from '@/components/ui/Badge';
import { EnrollButtonClient } from './EnrollButtonClient';
import {
  ArrowLeft,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  Layers,
  PlayCircle,
  Star,
  Users,
} from 'lucide-react';

export const instant = false;

export default async function LearningCourseDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [{ data }, { context, supabase }] = await Promise.all([
    getPublicLearningCourseBySlug(slug),
    getAuthContext(),
  ]);

  if (!data) {
    notFound();
  }

  const { course, organization, category, sections, videos, reviews } = data;

  let alreadyEnrolled = false;
  if (context.isAuthenticated && context.user && supabase) {
    const { data: enr } = await supabase
      .from('learning_enrollments')
      .select('id')
      .eq('course_id', course.id)
      .eq('user_id', context.user.id)
      .maybeSingle();
    alreadyEnrolled = Boolean(enr);
  }

  return (
    <PageContainer>
      <div className="py-8 sm:py-12 space-y-8">
        <Link
          href="/learning"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-blue-600 transition"
        >
          <ArrowLeft className="size-4" />
          Kembali ke Katalog Learning Center
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Main Column */}
          <div className="lg:col-span-8 space-y-6">
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="green" size="sm">
                  Akses Gratis
                </Badge>
                {category && (
                  <Badge variant="brand" size="sm">
                    {category.name}
                  </Badge>
                )}
                <Badge variant="neutral" size="sm">
                  {DIFFICULTY_LABELS[course.difficulty_level] || course.difficulty_level}
                </Badge>
                {course.is_demo && (
                  <Badge variant="purple" size="sm">
                    SIMULASI
                  </Badge>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900">
                {course.title}
              </h1>
              <p className="text-sm text-neutral-600 leading-relaxed">
                {course.short_description}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-neutral-500">
                <Link
                  href={`/organisasi/${organization.slug}`}
                  className="inline-flex items-center gap-1.5 font-bold text-blue-700 hover:underline"
                >
                  <Building2 className="size-4" />
                  {organization.name}
                  {organization.verification_status === 'verified' && (
                    <CheckCircle2 className="size-3.5 text-emerald-600" />
                  )}
                </Link>
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5" /> {course.estimated_duration}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Layers className="size-3.5" /> {sections.length} Bab • {videos.length} Materi
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="size-3.5" /> {course.enrollment_count} Peserta
                </span>
              </div>

              {course.instructor_name && (
                <div className="pt-3 border-t border-neutral-100 flex items-start gap-3">
                  <div className="size-9 rounded-full bg-blue-50 text-blue-700 grid place-items-center shrink-0">
                    <GraduationCap className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-neutral-900">
                      {course.instructor_name}
                      {course.instructor_title && (
                        <span className="font-normal text-neutral-500">
                          {' '}
                          • {course.instructor_title}
                        </span>
                      )}
                    </p>
                    {course.instructor_bio && (
                      <p className="text-[11px] text-neutral-500 mt-0.5 leading-relaxed">
                        {course.instructor_bio}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {course.full_description && (
              <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 space-y-3">
                <h2 className="text-lg font-extrabold text-neutral-900">Deskripsi Kursus</h2>
                <p className="text-sm text-neutral-700 leading-relaxed whitespace-pre-line">
                  {course.full_description}
                </p>
              </section>
            )}

            {course.learning_objectives && (
              <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 space-y-3">
                <h2 className="text-lg font-extrabold text-neutral-900">Tujuan Pembelajaran</h2>
                <p className="text-sm text-neutral-700 leading-relaxed whitespace-pre-line">
                  {course.learning_objectives}
                </p>
              </section>
            )}

            {/* Course Outline */}
            <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 space-y-4">
              <h2 className="text-lg font-extrabold text-neutral-900 flex items-center gap-2">
                <BookOpen className="size-5 text-blue-600" />
                <span>Kurikulum & Daftar Materi</span>
              </h2>

              {sections.length === 0 ? (
                <p className="text-xs text-neutral-500">Daftar materi sedang disusun.</p>
              ) : (
                <div className="space-y-4">
                  {sections.map((sec, idx) => {
                    const secVideos = videos.filter((v) => v.section_id === sec.id);
                    return (
                      <div
                        key={sec.id}
                        className="rounded-2xl border border-neutral-200 bg-neutral-50/70 overflow-hidden"
                      >
                        <div className="px-4 py-3 bg-neutral-100/80 border-b border-neutral-200 flex items-center justify-between">
                          <h3 className="text-sm font-bold text-neutral-900">
                            Bab {idx + 1}: {sec.title}
                          </h3>
                          <span className="text-[11px] font-semibold text-neutral-500">
                            {secVideos.length} Materi
                          </span>
                        </div>
                        <ul className="divide-y divide-neutral-200/70">
                          {secVideos.map((v) => (
                            <li
                              key={v.id}
                              className="px-4 py-2.5 flex items-center justify-between text-xs text-neutral-700"
                            >
                              <span className="inline-flex items-center gap-2">
                                {v.lesson_type === 'text' || v.video_provider === 'text' ? (
                                  <FileText className="size-4 text-blue-600 shrink-0" />
                                ) : (
                                  <PlayCircle className="size-4 text-blue-600 shrink-0" />
                                )}
                                <span>{v.title}</span>
                              </span>
                              {v.duration_seconds ? (
                                <span className="text-neutral-400 font-mono">
                                  {Math.ceil(v.duration_seconds / 60)} mnt
                                </span>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Reviews */}
            {reviews.length > 0 && (
              <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 space-y-4">
                <h2 className="text-lg font-extrabold text-neutral-900">Ulasan Peserta</h2>
                <div className="space-y-3">
                  {reviews.map((r) => (
                    <div key={r.id} className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200 text-xs space-y-1">
                      <div className="flex items-center gap-1 text-amber-500">
                        {Array.from({ length: r.rating }).map((_, i) => (
                          <Star key={i} className="size-3.5 fill-amber-400" />
                        ))}
                      </div>
                      {r.comment && <p className="text-neutral-700">{r.comment}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Right Enrollment Card */}
          <aside className="lg:col-span-4 bg-white rounded-3xl p-6 border border-neutral-200/90 shadow-lg space-y-5 lg:sticky lg:top-24">
            <div className="aspect-video rounded-2xl bg-linear-to-br from-blue-600 to-indigo-700 overflow-hidden grid place-items-center">
              {course.thumbnail_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={course.thumbnail_url}
                  alt={course.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <BookOpen className="size-12 text-white/80" />
              )}
            </div>

            <div className="space-y-1">
              <p className="text-xl font-extrabold text-emerald-700">100% Gratis</p>
              <p className="text-xs text-neutral-500">
                Akses penuh seluruh video pembelajaran dan pelacakan progres belajar.
              </p>
            </div>

            <EnrollButtonClient
              courseId={course.id}
              slug={course.slug}
              isAuthenticated={context.isAuthenticated}
              alreadyEnrolled={alreadyEnrolled}
            />
          </aside>
        </div>
      </div>
    </PageContainer>
  );
}

