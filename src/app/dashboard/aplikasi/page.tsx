import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireAuthenticatedUser } from '@/lib/auth';
import { getMyApplications, getMyNotifications, markNotificationReadAction } from '@/lib/actions/applications';
import { APPLICATION_STATUS_LABELS, type ApplicationStatus } from '@/types/recruitment';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeading } from '@/components/ui/PageHeading';
import { Badge } from '@/components/ui/Badge';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Bell, Briefcase, ArrowRight, CheckCircle2, Clock } from 'lucide-react';

export const instant = false;

function getStatusVariant(status: ApplicationStatus): 'green' | 'red' | 'yellow' | 'brand' | 'neutral' {
  if (status === 'accepted') return 'green';
  if (status === 'rejected') return 'red';
  if (status === 'withdrawn') return 'neutral';
  if (status === 'interview' || status === 'shortlisted') return 'yellow';
  return 'brand';
}

export default async function StudentApplicationsDashboardPage() {
  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) {
    redirect('/login?redirect=/dashboard/aplikasi');
  }

  const [{ applications }, { notifications }] = await Promise.all([
    getMyApplications(),
    getMyNotifications(),
  ]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <PageContainer>
      <div className="py-8 sm:py-12 space-y-8">
        <PageHeading
          titlePrefix="Dashboard"
          accentWord="Lamaran"
          description="Pantau status lamaran, jadwal tahapan seleksi, dan pengumuman resmi secara transparan."
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Applications List */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-neutral-900">
                Lamaran Saya ({applications.length})
              </h2>
              <Link href="/rekrutmen">
                <PrimaryButton variant="brand" size="sm">
                  Cari Rekrutmen
                </PrimaryButton>
              </Link>
            </div>

            {applications.length === 0 ? (
              <EmptyState
                icon={<Briefcase className="size-8 text-blue-600" />}
                title="Belum Ada Lamaran"
                description="Anda belum mengirimkan lamaran ke rekrutmen organisasi mana pun."
              />
            ) : (
              <div className="space-y-4">
                {applications.map((app: Record<string, unknown>) => {
                  const pos = app.recruitment_positions as { title?: string } | null;
                  const period = app.recruitment_periods as {
                    title?: string;
                    organizations?: { name?: string };
                  } | null;
                  const status = app.current_status as ApplicationStatus;

                  return (
                    <Link
                      key={String(app.id)}
                      href={`/dashboard/aplikasi/${app.id}`}
                      className="block bg-white rounded-3xl p-5 sm:p-6 border border-neutral-200/90 hover:border-blue-400 shadow-xs hover:shadow-md transition"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-mono text-neutral-500">
                              {String(app.application_number)}
                            </span>
                            <Badge variant={getStatusVariant(status)} size="sm">
                              {APPLICATION_STATUS_LABELS[status] || status}
                            </Badge>
                          </div>
                          <h3 className="text-base font-extrabold text-neutral-900">
                            {pos?.title || 'Posisi'} — {period?.organizations?.name || 'Organisasi'}
                          </h3>
                          <p className="text-xs text-neutral-500">
                            {period?.title} • Dikirim:{' '}
                            {app.submitted_at
                              ? new Date(String(app.submitted_at)).toLocaleDateString('id-ID')
                              : '-'}
                          </p>
                        </div>

                        <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 shrink-0">
                          Lihat Timeline <ArrowRight className="size-4" />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* In-App Notifications */}
          <aside className="lg:col-span-4 bg-white rounded-3xl p-6 border border-neutral-200/90 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-neutral-900 flex items-center gap-2">
                <Bell className="size-4 text-blue-600" />
                <span>Notifikasi</span>
              </h2>
              {unreadCount > 0 && (
                <Badge variant="brand" size="sm">
                  {unreadCount} Baru
                </Badge>
              )}
            </div>

            {notifications.length === 0 ? (
              <p className="text-xs text-neutral-500">Belum ada notifikasi.</p>
            ) : (
              <div className="space-y-3">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                      n.is_read
                        ? 'bg-neutral-50/70 border-neutral-200 text-neutral-600'
                        : 'bg-blue-50/70 border-blue-200 text-neutral-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold flex items-center gap-1.5">
                        {n.is_read ? (
                          <CheckCircle2 className="size-3.5 text-neutral-400" />
                        ) : (
                          <Clock className="size-3.5 text-blue-600" />
                        )}
                        {n.title}
                      </p>
                      {!n.is_read && (
                        <form
                          action={async () => {
                            'use server';
                            await markNotificationReadAction(n.id);
                          }}
                        >
                          <button
                            type="submit"
                            className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                          >
                            Tandai dibaca
                          </button>
                        </form>
                      )}
                    </div>
                    <p className="leading-relaxed">{n.message}</p>
                    {n.link_url && (
                      <Link
                        href={n.link_url}
                        className="inline-block font-bold text-blue-700 hover:underline"
                      >
                        Buka Detail →
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      </div>
    </PageContainer>
  );
}

