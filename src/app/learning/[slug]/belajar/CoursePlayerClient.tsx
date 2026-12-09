'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  updateLessonProgressAction,
  submitCourseReviewAction,
} from '@/lib/actions/learning';
import type { ResolvedPlaybackSource } from '@/lib/learning/video-provider';
import type {
  LearningCourseRow,
  LearningEnrollmentRow,
  LearningProgressRow,
  LearningSectionRow,
  LearningVideoRow,
} from '@/types/learning';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { Badge } from '@/components/ui/Badge';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  PlayCircle,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

interface CoursePlayerClientProps {
  course: LearningCourseRow & { organizations: { id: string; name: string; slug: string } };
  enrollment: LearningEnrollmentRow;
  sections: LearningSectionRow[];
  videos: LearningVideoRow[];
  progress: LearningProgressRow[];
  currentVideo: LearningVideoRow | null;
  playback: ResolvedPlaybackSource | null;
}

export function CoursePlayerClient({
  course,
  enrollment,
  sections,
  videos,
  progress,
  currentVideo,
  playback,
}: CoursePlayerClientProps) {
  const router = useRouter();
  const [completedIds, setCompletedIds] = useState<Set<string>>(
    () => new Set(progress.filter((p) => p.is_completed).map((p) => p.video_id))
  );
  const [videoLoading, setVideoLoading] = useState(true);
  const [videoError, setVideoError] = useState(false);
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const currentIdx = currentVideo ? videos.findIndex((v) => v.id === currentVideo.id) : -1;
  const prevVideo = currentIdx > 0 ? videos[currentIdx - 1] : null;
  const nextVideo = currentIdx >= 0 && currentIdx < videos.length - 1 ? videos[currentIdx + 1] : null;

  const progressPercent =
    videos.length > 0 ? Math.round((completedIds.size / videos.length) * 100) : 0;

  const isCurrentCompleted = currentVideo ? completedIds.has(currentVideo.id) : false;

  const handleToggleComplete = (targetState: boolean, positionSec = 0) => {
    if (!currentVideo) return;
    startTransition(async () => {
      const res = await updateLessonProgressAction({
        enrollmentId: enrollment.id,
        courseId: course.id,
        videoId: currentVideo.id,
        isCompleted: targetState,
        lastPositionSeconds: positionSec,
      });
      if (res.success) {
        setCompletedIds((prev) => {
          const next = new Set(prev);
          if (targetState) next.add(currentVideo.id);
          else next.delete(currentVideo.id);
          return next;
        });
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            href="/dashboard/pembelajaran"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-blue-600 mb-1"
          >
            <ArrowLeft className="size-3.5" />
            Kembali ke Pembelajaran Saya
          </Link>
          <h1 className="text-lg sm:text-xl font-extrabold text-neutral-900">{course.title}</h1>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-[11px] font-bold text-neutral-500">
              Progres: {completedIds.size}/{videos.length} Materi ({progressPercent}%)
            </p>
            <div className="w-40 h-2 rounded-full bg-neutral-200 overflow-hidden mt-1">
              <div
                className="h-full bg-emerald-600 transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
          {progressPercent === 100 && (
            <Badge variant="green" size="sm">
              Selesai
            </Badge>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Video / Text Lesson Player & Controls */}
        <div className="lg:col-span-8 space-y-4">
          {currentVideo && (currentVideo.lesson_type === 'text' || playback?.provider === 'text') ? (
            <article className="rounded-3xl bg-white border border-neutral-200/90 p-6 sm:p-8 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="brand" size="sm">
                  <FileText className="size-3 mr-1" />
                  Materi Bacaan
                </Badge>
                {currentVideo.duration_seconds ? (
                  <span className="text-xs text-neutral-500">
                    Estimasi baca ~{Math.max(1, Math.ceil(currentVideo.duration_seconds / 60))} menit
                  </span>
                ) : null}
              </div>
              <div className="space-y-3 text-sm text-neutral-800 leading-relaxed whitespace-pre-line">
                {playback?.contentMarkdown ||
                  currentVideo.content_markdown ||
                  currentVideo.description ||
                  'Konten materi belum tersedia.'}
              </div>
            </article>
          ) : (
            <div className="relative aspect-video w-full rounded-3xl bg-slate-950 overflow-hidden shadow-lg">
              {!currentVideo || !playback || !playback.playable || videoError ? (
                <div className="w-full h-full flex flex-col items-center justify-center text-white p-6 text-center space-y-3">
                  <AlertCircle className="size-8 text-amber-400" />
                  <p className="text-sm font-bold">
                    {playback?.error || 'Video tidak dapat diputar saat ini.'}
                  </p>
                  <SecondaryButton
                    size="sm"
                    onClick={() => {
                      setVideoError(false);
                      setVideoLoading(true);
                      router.refresh();
                    }}
                  >
                    <RefreshCw className="size-3.5" /> Coba Lagi
                  </SecondaryButton>
                </div>
              ) : playback.provider === 'youtube' && playback.embedUrl ? (
                <iframe
                  src={playback.embedUrl}
                  title={currentVideo.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  onLoad={() => setVideoLoading(false)}
                  className="w-full h-full border-0"
                />
              ) : playback.streamUrl ? (
                <video
                  src={playback.streamUrl}
                  controls
                  controlsList="nodownload"
                  playsInline
                  onLoadedData={() => setVideoLoading(false)}
                  onError={() => {
                    setVideoLoading(false);
                    setVideoError(true);
                  }}
                  onEnded={(e) => {
                    if (!isCurrentCompleted) {
                      handleToggleComplete(true, e.currentTarget.currentTime);
                    }
                  }}
                  className="w-full h-full object-contain bg-black"
                />
              ) : null}

              {videoLoading && playback?.playable && !videoError && (
                <div className="absolute inset-0 bg-slate-950/50 grid place-items-center text-white text-xs pointer-events-none">
                  Memuat pemutar video...
                </div>
              )}
            </div>
          )}

          {currentVideo && (
            <div className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-neutral-900">{currentVideo.title}</h2>
                  {currentVideo.description && (
                    <p className="text-xs text-neutral-600 mt-1">{currentVideo.description}</p>
                  )}
                </div>

                <PrimaryButton
                  variant={isCurrentCompleted ? 'yellow' : 'brand'}
                  size="sm"
                  disabled={isPending}
                  onClick={() => handleToggleComplete(!isCurrentCompleted)}
                >
                  <CheckCircle2 className="size-4" />
                  {isCurrentCompleted ? 'Sudah Selesai' : 'Tandai Selesai'}
                </PrimaryButton>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-neutral-100">
                {prevVideo ? (
                  <Link href={`/learning/${course.slug}/belajar?video=${prevVideo.id}`}>
                    <SecondaryButton size="sm">
                      <ChevronLeft className="size-4" /> Materi Sebelumnya
                    </SecondaryButton>
                  </Link>
                ) : (
                  <span />
                )}

                {nextVideo && (
                  <Link href={`/learning/${course.slug}/belajar?video=${nextVideo.id}`}>
                    <PrimaryButton variant="brand" size="sm">
                      Materi Berikutnya <ChevronRight className="size-4" />
                    </PrimaryButton>
                  </Link>
                )}
              </div>
            </div>
          )}

          {/* Review Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              startTransition(async () => {
                const res = await submitCourseReviewAction(fd);
                setReviewMsg(res.error || res.message || 'Ulasan disimpan.');
              });
            }}
            className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-3"
          >
            <input type="hidden" name="courseId" value={course.id} />
            <h3 className="text-sm font-extrabold text-neutral-900">Beri Ulasan Kursus</h3>
            <div className="flex flex-wrap gap-2 items-center">
              <select name="rating" defaultValue="5" className="px-3 py-2 text-xs rounded-xl border border-neutral-300 bg-white">
                <option value="5">5 Bintang — Sangat Bagus</option>
                <option value="4">4 Bintang — Bagus</option>
                <option value="3">3 Bintang — Cukup</option>
                <option value="2">2 Bintang — Kurang</option>
                <option value="1">1 Bintang — Perlu Perbaikan</option>
              </select>
              <input
                name="comment"
                placeholder="Tulis komentar Anda..."
                className="flex-1 min-w-[200px] px-3 py-2 text-xs rounded-xl border border-neutral-300"
              />
              <SecondaryButton type="submit" size="sm" disabled={isPending}>
                Kirim Ulasan
              </SecondaryButton>
            </div>
            {reviewMsg && <p className="text-xs text-emerald-700 font-semibold">{reviewMsg}</p>}
          </form>
        </div>

        {/* Course Outline Sidebar */}
        <aside className="lg:col-span-4 bg-white rounded-3xl p-5 border border-neutral-200/90 space-y-4">
          <h2 className="text-sm font-extrabold text-neutral-900">Daftar Materi</h2>
          <div className="space-y-4">
            {sections.map((sec, idx) => {
              const secVideos = videos.filter((v) => v.section_id === sec.id);
              return (
                <div key={sec.id} className="space-y-1.5">
                  <p className="text-xs font-extrabold text-neutral-700 uppercase tracking-wider">
                    Bab {idx + 1}: {sec.title}
                  </p>
                  <div className="space-y-1">
                    {secVideos.map((v) => {
                      const active = currentVideo?.id === v.id;
                      const done = completedIds.has(v.id);
                      return (
                        <Link
                          key={v.id}
                          href={`/learning/${course.slug}/belajar?video=${v.id}`}
                          className={`flex items-center justify-between gap-2 p-2.5 rounded-xl text-xs transition ${
                            active
                              ? 'bg-blue-600 text-white font-bold'
                              : 'bg-neutral-50 hover:bg-neutral-100 text-neutral-800'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            {done ? (
                              <CheckCircle2
                                className={`size-4 shrink-0 ${
                                  active ? 'text-white' : 'text-emerald-600'
                                }`}
                              />
                            ) : v.lesson_type === 'text' || v.video_provider === 'text' ? (
                              <FileText className="size-4 shrink-0" />
                            ) : (
                              <PlayCircle className="size-4 shrink-0" />
                            )}
                            <span className="truncate">{v.title}</span>
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}

