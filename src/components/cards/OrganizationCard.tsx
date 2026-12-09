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
        {/* Cover strip */}
        <div className="relative h-24 bg-linear-to-r from-blue-600 via-blue-700 to-indigo-700 overflow-hidden">
          {organization.cover_image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={organization.cover_image_url}
              alt=""
              className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform duration-300"
            />
          )}
          <div className="absolute top-3 right-3">
            {organization.verification_status === 'verified' && (
              <Badge variant="green" size="sm" className="shadow-xs">
                <CheckCircle2 className="size-3 mr-1" />
                Terverifikasi
              </Badge>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="px-5 pb-5 pt-0">
          <div className="-mt-8 mb-3 flex items-end justify-between gap-3">
            <div className="size-16 rounded-2xl bg-white border-2 border-white shadow-md overflow-hidden grid place-items-center shrink-0">
              {organization.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={organization.logo_url}
                  alt={organization.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-blue-50 text-blue-600 grid place-items-center">
                  <Building2 className="size-7" />
                </div>
              )}
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 group-hover:translate-x-0.5 transition">
              Lihat Profil <ArrowUpRight className="size-3.5" />
            </span>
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
