import React from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { getRecruitmentWindowState } from '@/lib/organizations/helpers';
import type { PublicRecruitmentItem } from '@/types/recruitment';
import { Building2, Calendar, CheckCircle2, ArrowUpRight, Users } from 'lucide-react';

export function RecruitmentCard({ item }: { item: PublicRecruitmentItem }) {
  const { period, organization, positions } = item;
  const { isClosed, isInProgress, isUpcoming } = getRecruitmentWindowState(period);

  const statusBadge = isClosed ? (
    <Badge variant="neutral" size="sm">
      Ditutup
    </Badge>
  ) : isInProgress ? (
    <Badge variant="brand" size="sm">
      Proses Seleksi
    </Badge>
  ) : isUpcoming ? (
    <Badge variant="yellow" size="sm">
      Segera Dibuka
    </Badge>
  ) : (
    <Badge variant="green" size="sm">
      Sedang Dibuka
    </Badge>
  );

  return (
    <Link
      href={`/rekrutmen/${period.id}`}
      className="group bg-white rounded-3xl p-6 border border-neutral-200/90 hover:border-blue-400 shadow-xs hover:shadow-xl transition-all duration-300 flex flex-col justify-between gap-4"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-11 rounded-2xl bg-blue-50 border border-blue-100 overflow-hidden grid place-items-center shrink-0">
              {organization.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={organization.logo_url}
                  alt={organization.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Building2 className="size-5 text-blue-600" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-bold text-neutral-800 truncate">{organization.name}</p>
                {organization.verification_status === 'verified' && (
                  <CheckCircle2 className="size-3.5 text-emerald-600 shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-neutral-500 truncate">{organization.category}</p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            {statusBadge}
            {period.is_demo && (
              <Badge variant="purple" size="sm">
                SIMULASI
              </Badge>
            )}
          </div>
        </div>

        <div>
          <h3 className="text-base font-extrabold text-neutral-900 group-hover:text-blue-700 transition line-clamp-2">
            {period.title}
          </h3>
          <p className="text-xs text-neutral-600 mt-1 line-clamp-2 leading-relaxed">
            {period.description}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {positions.slice(0, 3).map((pos) => (
            <Badge key={pos.id} variant="brand" size="sm">
              {pos.title}
            </Badge>
          ))}
          {positions.length > 3 && (
            <Badge variant="neutral" size="sm">
              +{positions.length - 3} posisi
            </Badge>
          )}
        </div>
      </div>

      <div className="pt-3 border-t border-neutral-100 flex items-center justify-between text-[11px] text-neutral-500">
        <span className="inline-flex items-center gap-1.5">
          <Calendar className="size-3.5 text-blue-600" />
          Tutup: {new Date(period.registration_close_at).toLocaleDateString('id-ID')}
        </span>
        <span className="inline-flex items-center gap-1 font-bold text-blue-600">
          <Users className="size-3.5" />
          {positions.length} Posisi
          <ArrowUpRight className="size-3.5" />
        </span>
      </div>
    </Link>
  );
}

