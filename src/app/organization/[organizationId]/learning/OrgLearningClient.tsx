'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import {
  createLearningCourseAction,
  uploadCourseThumbnailAction,
  upsertLearningSectionAction,
  createVideoUploadSignedUrlAction,
  upsertLearningVideoAction,
  submitCourseForReviewAction,
  archiveLearningCourseAction,
} from '@/lib/actions/learning';
import {
  COURSE_STATUS_LABELS,
  type LearningCategoryRow,
  type LearningCourseRow,
  type LearningSectionRow,
  type LearningVideoRow,
  type VideoProviderType,
} from '@/types/learning';
import type { OrganizationRow } from '@/types/organization';
import { Badge } from '@/components/ui/Badge';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import {
  ArrowLeft,
  BookOpen,
  Plus,
  Send,
  Archive,
  Upload,
  ExternalLink,
  Video,
} from 'lucide-react';

interface OrgLearningClientProps {
  organization: OrganizationRow;
  categories: LearningCategoryRow[];
  courses: LearningCourseRow[];
  sections: LearningSectionRow[];
  videos: LearningVideoRow[];
  canCreate: boolean;
  canPublish: boolean;
}

export function OrgLearningClient({
  organization,
  categories,
  courses,
  sections,
  videos,
  canCreate,
  canPublish,
}: OrgLearningClientProps) {
  const [selectedCourseId, setSelectedCourseId] = useState<string>(courses[0]?.id || '');
  const [showCreateForm, setShowCreateForm] = useState(courses.length === 0 && canCreate);
  const [videoProvider, setVideoProvider] = useState<VideoProviderType>('youtube');
  const [uploadProgressMsg, setUploadProgressMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const activeCourse = courses.find((c) => c.id === selectedCourseId) || null;
  const courseSections = activeCourse
    ? sections.filter((s) => s.course_id === activeCourse.id)
    : [];
  const courseVideos = activeCourse
    ? videos.filter((v) => v.course_id === activeCourse.id)
    : [];

  const handleDirectVideoUpload = async (file: File | undefined, form: HTMLFormElement) => {
    if (!file || !activeCourse) return;
    setUploadProgressMsg('Menyiapkan unggahan langsung...');

    const signRes = await createVideoUploadSignedUrlAction({
      organizationId: organization.id,
      courseId: activeCourse.id,
      fileName: file.name,
      mimeType: file.type,
      fileSizeBytes: file.size,
    });

    if (signRes.error || !signRes.signedUrl || !signRes.path) {
      setUploadProgressMsg(null);
      setFeedback({ type: 'error', text: signRes.error || 'Gagal menyiapkan unggahan.' });
      return;
    }

    setUploadProgressMsg('Mengunggah video langsung ke penyimpanan...');
    const putRes = await fetch(signRes.signedUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type },
      body: file,
    });

    if (!putRes.ok) {
      setUploadProgressMsg(null);
      setFeedback({ type: 'error', text: 'Gagal mengunggah berkas video.' });
      return;
    }

    const fd = new FormData(form);
    fd.set('videoProvider', 'supabase_storage');
    fd.set('videoSource', signRes.path);
    const saveRes = await upsertLearningVideoAction(fd);
    setUploadProgressMsg(null);
    setFeedback({
      type: saveRes.error ? 'error' : 'success',
      text: saveRes.error || saveRes.message || 'Video berhasil diunggah.',
    });
    if (saveRes.success) form.reset();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href={`/organization/${organization.id}/dashboard`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-blue-600 mb-2"
          >
            <ArrowLeft className="size-3.5" />
            Kembali ke Dashboard Organisasi
          </Link>
          <h1 className="text-2xl font-extrabold text-neutral-900">
            Learning Center — {organization.name}
          </h1>
          <p className="text-xs text-neutral-500 mt-1">
            Buat dan kelola kursus video gratis untuk mahasiswa. Semua kursus gratis dan dimoderasi sebelum tayang.
          </p>
        </div>

        {canCreate && (
          <PrimaryButton
            variant="brand"
            size="sm"
            onClick={() => setShowCreateForm((v) => !v)}
          >
            <Plus className="size-4" />
            {showCreateForm ? 'Tutup Form Kursus' : 'Buat Kursus Baru'}
          </PrimaryButton>
        )}
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-center justify-between ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="font-bold underline cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      {/* Create Course Form */}
      {showCreateForm && canCreate && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const form = e.currentTarget;
            startTransition(async () => {
              const res = await createLearningCourseAction(fd);
              setFeedback({
                type: res.error ? 'error' : 'success',
                text: res.error || res.message || 'Kursus dibuat.',
              });
              if (res.success && res.courseId) {
                setSelectedCourseId(res.courseId);
                setShowCreateForm(false);
                form.reset();
              }
            });
          }}
          className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-sm space-y-4"
        >
          <input type="hidden" name="organizationId" value={organization.id} />
          <h2 className="text-lg font-extrabold text-neutral-900">
            Langkah 1 — Informasi Kursus Gratis
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              name="title"
              required
              placeholder="Judul Kursus *"
              className="px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
            />
            <select
              name="categoryId"
              className="px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300 bg-white"
            >
              <option value="">Pilih Kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <select
              name="difficultyLevel"
              defaultValue="beginner"
              className="px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300 bg-white"
            >
              <option value="beginner">Pemula</option>
              <option value="intermediate">Menengah</option>
              <option value="advanced">Lanjutan</option>
            </select>
            <input
              name="estimatedDuration"
              defaultValue="1 Jam"
              placeholder="Estimasi Durasi (mis. 2 Jam 30 Menit)"
              className="px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
            />
          </div>
          <input
            name="shortDescription"
            required
            placeholder="Deskripsi singkat (10–240 karakter) *"
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
          />
          <textarea
            name="fullDescription"
            rows={3}
            placeholder="Deskripsi lengkap kursus..."
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
          />
          <textarea
            name="learningObjectives"
            rows={2}
            placeholder="Tujuan pembelajaran (poin yang akan dikuasai peserta)"
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
          />
          <PrimaryButton type="submit" variant="brand" disabled={isPending}>
            {isPending ? 'Menyimpan...' : 'Buat Kursus Draft'}
          </PrimaryButton>
        </form>
      )}

      {/* Course Selector & Editor */}
      {courses.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Course List */}
          <div className="lg:col-span-4 space-y-3">
            <h2 className="text-sm font-extrabold text-neutral-700 uppercase tracking-wider">
              Daftar Kursus ({courses.length})
            </h2>
            {courses.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCourseId(c.id)}
                className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer space-y-1.5 ${
                  c.id === selectedCourseId
                    ? 'bg-blue-50/70 border-blue-500 shadow-xs'
                    : 'bg-white border-neutral-200 hover:border-neutral-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={c.publication_status === 'published' ? 'green' : 'yellow'} size="sm">
                    {COURSE_STATUS_LABELS[c.publication_status]}
                  </Badge>
                  <span className="text-[11px] text-neutral-500">{c.enrollment_count} peserta</span>
                </div>
                <p className="text-sm font-bold text-neutral-900 line-clamp-1">{c.title}</p>
              </button>
            ))}
          </div>

          {/* Active Course Editor */}
          {activeCourse && (
            <div className="lg:col-span-8 space-y-6">
              <div className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-neutral-900">{activeCourse.title}</h2>
                    <p className="text-xs text-neutral-500">
                      Status: <strong>{COURSE_STATUS_LABELS[activeCourse.publication_status]}</strong> • Akses: Gratis
                    </p>
                    {activeCourse.rejection_reason && (
                      <p className="text-xs text-rose-700 mt-1">
                        <strong>Alasan Penolakan:</strong> {activeCourse.rejection_reason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {activeCourse.publication_status === 'published' && (
                      <Link href={`/learning/${activeCourse.slug}`} target="_blank">
                        <SecondaryButton size="sm">
                          <ExternalLink className="size-3.5" /> Pratinjau Publik
                        </SecondaryButton>
                      </Link>
                    )}

                    {canPublish &&
                      (activeCourse.publication_status === 'draft' ||
                        activeCourse.publication_status === 'rejected') && (
                        <PrimaryButton
                          variant="brand"
                          size="sm"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await submitCourseForReviewAction(
                                organization.id,
                                activeCourse.id
                              );
                              setFeedback({
                                type: res.error ? 'error' : 'success',
                                text: res.error || res.message || 'Diajukan.',
                              });
                            })
                          }
                        >
                          <Send className="size-3.5" /> Ajukan Publikasi
                        </PrimaryButton>
                      )}

                    {canPublish && activeCourse.publication_status === 'published' && (
                      <SecondaryButton
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await archiveLearningCourseAction(
                              organization.id,
                              activeCourse.id
                            );
                            setFeedback({
                              type: res.error ? 'error' : 'success',
                              text: res.error || res.message || 'Diarsipkan.',
                            });
                          })
                        }
                      >
                        <Archive className="size-3.5" /> Arsipkan
                      </SecondaryButton>
                    )}
                  </div>
                </div>

                {/* Thumbnail upload */}
                <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200 flex items-center justify-between gap-3">
                  <span className="text-xs font-bold text-neutral-700">Thumbnail Kursus (PNG/JPG/WEBP, Max 5 MB)</span>
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-neutral-300 text-xs font-semibold cursor-pointer">
                    <Upload className="size-3.5 text-blue-600" />
                    <span>Unggah Thumbnail</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const fd = new FormData();
                        fd.set('organizationId', organization.id);
                        fd.set('courseId', activeCourse.id);
                        fd.set('file', file);
                        startTransition(async () => {
                          const res = await uploadCourseThumbnailAction(fd);
                          setFeedback({
                            type: res.error ? 'error' : 'success',
                            text: res.error || 'Thumbnail diperbarui.',
                          });
                        });
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Step 2: Add Section */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const form = e.currentTarget;
                  startTransition(async () => {
                    const res = await upsertLearningSectionAction(fd);
                    setFeedback({
                      type: res.error ? 'error' : 'success',
                      text: res.error || res.message || 'Bab ditambahkan.',
                    });
                    if (res.success) form.reset();
                  });
                }}
                className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-3"
              >
                <input type="hidden" name="organizationId" value={organization.id} />
                <input type="hidden" name="courseId" value={activeCourse.id} />
                <h3 className="text-sm font-extrabold text-neutral-900 flex items-center gap-2">
                  <BookOpen className="size-4 text-blue-600" />
                  <span>Langkah 2 — Tambah Bab / Bagian</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    name="title"
                    required
                    placeholder="Judul Bab (mis. Pengantar Strategi)"
                    className="sm:col-span-2 px-3 py-2 text-xs rounded-xl border border-neutral-300"
                  />
                  <input
                    name="sortOrder"
                    type="number"
                    min={1}
                    defaultValue={courseSections.length + 1}
                    className="px-3 py-2 text-xs rounded-xl border border-neutral-300"
                  />
                </div>
                <PrimaryButton type="submit" variant="brand" size="sm" disabled={isPending}>
                  Tambah Bab
                </PrimaryButton>
              </form>

              {/* Step 3: Add Video */}
              {courseSections.length > 0 && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (videoProvider === 'supabase_storage') {
                      const fileInput = e.currentTarget.elements.namedItem('videoFile') as HTMLInputElement;
                      handleDirectVideoUpload(fileInput?.files?.[0], e.currentTarget);
                      return;
                    }
                    const fd = new FormData(e.currentTarget);
                    const form = e.currentTarget;
                    startTransition(async () => {
                      const res = await upsertLearningVideoAction(fd);
                      setFeedback({
                        type: res.error ? 'error' : 'success',
                        text: res.error || res.message || 'Video ditambahkan.',
                      });
                      if (res.success) form.reset();
                    });
                  }}
                  className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-3"
                >
                  <input type="hidden" name="organizationId" value={organization.id} />
                  <input type="hidden" name="courseId" value={activeCourse.id} />
                  <h3 className="text-sm font-extrabold text-neutral-900 flex items-center gap-2">
                    <Video className="size-4 text-blue-600" />
                    <span>Langkah 3 — Tambah Materi Video</span>
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select name="sectionId" className="px-3 py-2 text-xs rounded-xl border border-neutral-300 bg-white">
                      {courseSections.map((s) => (
                        <option key={s.id} value={s.id}>{s.title}</option>
                      ))}
                    </select>
                    <select
                      name="videoProvider"
                      value={videoProvider}
                      onChange={(e) => setVideoProvider(e.target.value as VideoProviderType)}
                      className="px-3 py-2 text-xs rounded-xl border border-neutral-300 bg-white"
                    >
                      <option value="youtube">YouTube Embed</option>
                      <option value="supabase_storage">Unggah Langsung (MP4/WebM, Max 100 MB)</option>
                      <option value="external_url">URL Video Eksternal (HTTPS)</option>
                    </select>
                  </div>

                  <input
                    name="title"
                    required
                    placeholder="Judul Materi Video *"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300"
                  />

                  {videoProvider === 'supabase_storage' ? (
                    <input
                      name="videoFile"
                      type="file"
                      accept="video/mp4,video/webm"
                      required
                      className="block w-full text-xs text-neutral-600"
                    />
                  ) : (
                    <input
                      name="videoSource"
                      required
                      placeholder={
                        videoProvider === 'youtube'
                          ? 'https://www.youtube.com/watch?v=...'
                          : 'https://cdn.example.com/video.mp4'
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300"
                    />
                  )}

                  {uploadProgressMsg && (
                    <p className="text-xs font-semibold text-blue-700">{uploadProgressMsg}</p>
                  )}

                  <PrimaryButton type="submit" variant="brand" size="sm" disabled={isPending}>
                    Simpan Materi Video
                  </PrimaryButton>
                </form>
              )}

              {/* Curriculum Preview */}
              <div className="bg-white rounded-3xl p-6 border border-neutral-200/90 space-y-3">
                <h3 className="text-sm font-extrabold text-neutral-900">
                  Struktur Materi ({courseSections.length} Bab • {courseVideos.length} Video)
                </h3>
                {courseSections.map((s, idx) => (
                  <div key={s.id} className="p-3 rounded-2xl bg-neutral-50 border border-neutral-200 text-xs space-y-1">
                    <p className="font-bold text-neutral-900">Bab {idx + 1}: {s.title}</p>
                    {courseVideos
                      .filter((v) => v.section_id === s.id)
                      .map((v) => (
                        <p key={v.id} className="text-neutral-600 pl-3">
                          • {v.title} ({v.video_provider})
                        </p>
                      ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

