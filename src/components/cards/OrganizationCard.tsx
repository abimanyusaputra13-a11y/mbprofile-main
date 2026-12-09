import React from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { getOrganizationTypeLabel } from '@/lib/organizations/helpers';
import type { OrganizationRow } from '@/types/organization';
import { Building2, CheckCircle2, MapPin, ArrowUpRight } from 'lucide-react';

interface OrganizationCardProps {
  organization: OrganizationRow;
}

export function OrganizationCard({ organization }: OrganizationCardProps) {
  return (
    <Link
      href={`/organisasi/${organization.slug}`}
      className="group bg-white rounded-3xl border border-neutral-200/90 hover:border-blue-400 shadow-xs hover:shadow-xl transition-all duration-300 overflow-hidden flex flex-col justify-between"
    >
      <div>
        {/* Body */}
        <div className="p-5">
          <div className="mb-3.5 flex items-start justify-between gap-3">
            <div className="size-14 rounded-2xl bg-white border border-neutral-200/90 shadow-xs overflow-hidden grid place-items-center shrink-0">
              {organization.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={organization.logo_url}
                  alt={organization.name}
                  className="w-full h-full object-contain p-1.5"
                />
              ) : (
                <div className="w-full h-full bg-blue-50 text-blue-600 grid place-items-center">
                  <Building2 className="size-6" />
                </div>
              )}
            </div>
            <div className="flex flex-col items-end gap-1.5">
              {organization.verification_status === 'verified' && (
                <Badge variant="green" size="sm">
                  <CheckCircle2 className="size-3 mr-1" />
                  Terverifikasi
                </Badge>
              )}
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 group-hover:translate-x-0.5 transition">
                Lihat Profil <ArrowUpRight className="size-3.5" />
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            <Badge variant="brand" size="sm">
              {organization.category}
            </Badge>
            <Badge variant="neutral" size="sm">
              {getOrganizationTypeLabel(organization.organization_type)}
            </Badge>
          </div>

          <h3 className="text-base font-extrabold text-neutral-900 group-hover:text-blue-700 transition line-clamp-1">
            {organization.name}
          </h3>
          <p className="text-xs text-neutral-600 mt-1.5 leading-relaxed line-clamp-2">
            {organization.short_description}
          </p>
        </div>
      </div>

      <div className="px-5 py-3 border-t border-neutral-100 bg-neutral-50/60 flex items-center justify-between text-[11px] text-neutral-500">
        <span className="inline-flex items-center gap-1 truncate">
          <MapPin className="size-3 text-neutral-400 shrink-0" />
          {organization.campus || 'ITS Sukolilo'}
        </span>
        <span className="font-semibold text-neutral-600">Profil Resmi</span>
      </div>
    </Link>
  );
}
