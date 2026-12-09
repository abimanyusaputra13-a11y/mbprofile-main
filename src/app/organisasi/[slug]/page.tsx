import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPublicOrganizationBySlug } from '@/lib/actions/organizations';
import { getPublicRecruitmentsByOrganization } from '@/lib/actions/recruitment';
import { getPublicLearningCoursesByOrg } from '@/lib/actions/learning';
import { getOrganizationTypeLabel } from '@/lib/organizations/helpers';
import { PageContainer } from '@/components/layout/PageContainer';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  MapPin,
  Globe,
  ExternalLink,
  Mail,
  Layers,
  Calendar,
  Award,
  Briefcase,
  BookOpen,
  Compass,
  Target,
} from 'lucide-react';

export const instant = false;

export default async function OrganizationPublicProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { data } = await getPublicOrganizationBySlug(slug);

  if (!data) {
    notFound();
  }

  const { organization: org, divisions, activities } = data;
  const [openRecruitments, publishedCourses] = await Promise.all([
    getPublicRecruitmentsByOrganization(org.id),
    getPublicLearningCoursesByOrg(org.id),
  ]);

  return (
    <div className="bg-neutral-50/40 min-h-screen pb-16">
      {/* Cover & Organization Header */}
      <div className="relative bg-linear-to-r from-blue-700 via-blue-800 to-indigo-900 text-white">
        {org.cover_image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={org.cover_image_url}
            alt=""
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
        )}
        <div className="relative bg-linear-to-t from-slate-950/75 via-slate-950/35 to-transparent">
          <PageContainer>
            <div className="pt-6 pb-10 sm:pb-12 space-y-6">
              <Link
                href="/organisasi"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-100 hover:text-white transition"
              >
                <ArrowLeft className="size-4" />
                Kembali ke Direktori Organisasi
              </Link>

              <div className="flex flex-col sm:flex-row sm:items-end gap-5">
                <div className="size-20 sm:size-24 rounded-3xl bg-white p-1.5 shadow-xl shrink-0 overflow-hidden grid place-items-center">
                  {org.logo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={org.logo_url}
                      alt={org.name}
                      className="w-full h-full object-cover rounded-2xl"
                    />
                  ) : (
                    <Building2 className="size-10 text-blue-600" />
                  )}
                </div>

                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="green" size="sm">
                      <CheckCircle2 className="size-3 mr-1" />
                      Terverifikasi Resmi
                    </Badge>
                    <Badge variant="yellow" size="sm">
                      {org.category}
                    </Badge>
                    <Badge variant="neutral" size="sm">
                      {getOrganizationTypeLabel(org.organization_type)}
                    </Badge>
                  </div>

                  <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                    {org.name}
                  </h1>
                  <p className="text-sm text-blue-100 max-w-3xl leading-relaxed">
                    {org.short_description}
                  </p>

                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-blue-100">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="size-3.5" />
                      {org.campus || 'ITS Sukolilo'}
                    </span>
                    {org.contact_email && (
                      <a
                        href={`mailto:${org.contact_email}`}
                        className="inline-flex items-center gap-1.5 hover:text-white underline-offset-2 hover:underline"
                      >
                        <Mail className="size-3.5" />
                        {org.contact_email}
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </PageContainer>
        </div>
      </div>

      {/* Main Content */}
      <PageContainer>
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left / Main Column */}
          <div className="lg:col-span-8 space-y-8">
            {/* About */}
            <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-xs space-y-3">
              <h2 className="text-lg font-extrabold text-neutral-900">Tentang Organisasi</h2>
              <p className="text-sm text-neutral-700 leading-relaxed whitespace-pre-line">
                {org.full_description || org.short_description}
              </p>
            </section>

            {/* Vision & Mission */}
            {(org.vision || org.mission) && (
              <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-white rounded-3xl p-6 border border-neutral-200/90 shadow-xs space-y-2.5">
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-700">
                    <Compass className="size-4" />
                    <span>Visi</span>
                  </div>
                  <p className="text-sm text-neutral-700 leading-relaxed whitespace-pre-line">
                    {org.vision || 'Belum dicantumkan.'}
                  </p>
                </div>
                <div className="bg-white rounded-3xl p-6 border border-neutral-200/90 shadow-xs space-y-2.5">
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600">
                    <Target className="size-4" />
                    <span>Misi</span>
                  </div>
                  <p className="text-sm text-neutral-700 leading-relaxed whitespace-pre-line">
                    {org.mission || 'Belum dicantumkan.'}
                  </p>
                </div>
              </section>
            )}

            {/* Divisions */}
            <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-neutral-900 flex items-center gap-2">
                  <Layers className="size-5 text-blue-600" />
                  <span>Divisi & Departemen</span>
                </h2>
                <Badge variant="neutral" size="sm">
                  {divisions.length} Divisi
                </Badge>
              </div>

              {divisions.length === 0 ? (
                <p className="text-xs text-neutral-500">
                  Belum ada daftar divisi yang dipublikasikan oleh organisasi ini.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {divisions.map((div) => (
                    <div
                      key={div.id}
                      className="p-4 rounded-2xl border border-neutral-200 bg-neutral-50/70 space-y-1.5"
                    >
                      <h3 className="text-sm font-bold text-neutral-900">{div.name}</h3>
                      {div.lead_name && (
                        <p className="text-[11px] font-semibold text-blue-700">
                          Kepala Divisi: {div.lead_name}
                        </p>
                      )}
                      {div.description && (
                        <p className="text-xs text-neutral-600 leading-relaxed">{div.description}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Activities & Achievements */}
            <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200/90 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-neutral-900 flex items-center gap-2">
                  <Award className="size-5 text-amber-500" />
                  <span>Kegiatan & Prestasi</span>
                </h2>
                <Badge variant="neutral" size="sm">
                  {activities.length} Item
                </Badge>
              </div>

              {activities.length === 0 ? (
                <p className="text-xs text-neutral-500">
                  Belum ada catatan kegiatan atau prestasi yang dipublikasikan.
                </p>
              ) : (
                <div className="space-y-3">
                  {activities.map((act) => (
                    <div
                      key={act.id}
                      className="p-4 rounded-2xl border border-neutral-200 bg-neutral-50/70 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-neutral-900">{act.title}</h3>
                        <Badge
                          variant={act.activity_type === 'achievement' ? 'yellow' : 'brand'}
                          size="sm"
                        >
                          {act.activity_type === 'achievement' ? 'Prestasi' : 'Kegiatan'}
                        </Badge>
                      </div>
                      {(act.activity_date || act.location) && (
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-neutral-500">
                          {act.activity_date && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="size-3" />
                              {act.activity_date}
                            </span>
                          )}
                          {act.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-3" />
                              {act.location}
                            </span>
                          )}
                        </div>
                      )}
                      {act.description && (
                        <p className="text-xs text-neutral-600 leading-relaxed">{act.description}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Sidebar */}
          <div className="lg:col-span-4 space-y-6">
            {/* Social Media & Website */}
            <section className="bg-white rounded-3xl p-6 border border-neutral-200/90 shadow-xs space-y-4">
              <h2 className="text-base font-extrabold text-neutral-900">
                Tautan & Media Sosial
              </h2>
              <div className="space-y-2.5 text-xs">
                {org.website_url && (
                  <a
                    href={org.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 p-3 rounded-xl border border-neutral-200 hover:border-blue-400 hover:bg-blue-50/40 transition font-semibold text-neutral-800"
                  >
                    <Globe className="size-4 text-blue-600 shrink-0" />
                    <span className="truncate">{org.website_url}</span>
                  </a>
                )}
                {org.instagram_url && (
                  <a
                    href={org.instagram_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 p-3 rounded-xl border border-neutral-200 hover:border-pink-400 hover:bg-pink-50/40 transition font-semibold text-neutral-800"
                  >
                    <ExternalLink className="size-4 text-pink-600 shrink-0" />
                    <span className="truncate">{org.instagram_url}</span>
                  </a>
                )}
                {org.contact_email && (
                  <a
                    href={`mailto:${org.contact_email}`}
                    className="flex items-center gap-2.5 p-3 rounded-xl border border-neutral-200 hover:border-blue-400 hover:bg-blue-50/40 transition font-semibold text-neutral-800"
                  >
                    <Mail className="size-4 text-neutral-600 shrink-0" />
                    <span className="truncate">{org.contact_email}</span>
                  </a>
                )}
                {!org.website_url && !org.instagram_url && !org.contact_email && (
                  <p className="text-neutral-500">Belum ada tautan eksternal yang dicantumkan.</p>
                )}
              </div>
            </section>

            {/* Current Recruitment Opportunities */}
            <section className="bg-white rounded-3xl p-6 border border-neutral-200/90 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-neutral-900 flex items-center gap-2">
                  <Briefcase className="size-4 text-blue-600" />
                  <span>Rekrutmen Terbuka</span>
                </h2>
                <Badge variant={openRecruitments.length > 0 ? 'green' : 'neutral'} size="sm">
                  {openRecruitments.length} Periode
                </Badge>
              </div>
              {openRecruitments.length === 0 ? (
                <EmptyState
                  title="Belum Ada Lowongan Aktif"
                  description="Belum ada periode rekrutmen yang dibuka saat ini."
                />
              ) : (
                <div className="space-y-2.5">
                  {openRecruitments.map((rec) => (
                    <Link
                      key={rec.id}
                      href={`/rekrutmen/${rec.id}`}
                      className="block p-3.5 rounded-2xl border border-neutral-200 hover:border-blue-400 transition text-xs space-y-1"
                    >
                      <p className="font-bold text-neutral-900">{rec.title}</p>
                      <p className="text-neutral-500">
                        Tutup: {new Date(rec.registration_close_at).toLocaleDateString('id-ID')}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {/* Published Learning Courses */}
            <section className="bg-white rounded-3xl p-6 border border-neutral-200/90 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-neutral-900 flex items-center gap-2">
                  <BookOpen className="size-4 text-blue-600" />
                  <span>Kursus & Pembelajaran</span>
                </h2>
                <Badge variant={publishedCourses.length > 0 ? 'green' : 'neutral'} size="sm">
                  {publishedCourses.length} Kursus
                </Badge>
              </div>
              {publishedCourses.length === 0 ? (
                <EmptyState
                  title="Belum Ada Kursus Dipublikasikan"
                  description="Kursus gratis yang diterbitkan organisasi akan tampil di sini."
                />
              ) : (
                <div className="space-y-2.5">
                  {publishedCourses.map((c) => (
                    <Link
                      key={c.id}
                      href={`/learning/${c.slug}`}
                      className="block p-3.5 rounded-2xl border border-neutral-200 hover:border-blue-400 transition text-xs space-y-1"
                    >
                      <p className="font-bold text-neutral-900">{c.title}</p>
                      <p className="text-neutral-500">Gratis • {c.estimated_duration}</p>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </PageContainer>
    </div>
  );
}
