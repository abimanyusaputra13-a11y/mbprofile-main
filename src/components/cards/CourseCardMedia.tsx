import React from 'react';
import { BookOpen } from 'lucide-react';

/**
 * Organization slugs whose `/logos/*` asset is a photograph or full-bleed
 * branded banner rather than a transparent cutout logo.
 */
const FULL_BLEED_ORG_SLUGS = new Set([
  'pusat-robotika-its',
]);

export type CourseMediaKind = 'thumbnail' | 'photo' | 'logo' | 'fallback';

export function resolveCourseMedia(params: {
  thumbnailUrl?: string | null;
  orgLogoUrl?: string | null;
  orgSlug?: string | null;
}): { src: string | null; kind: CourseMediaKind } {
  if (params.thumbnailUrl) {
    return { src: params.thumbnailUrl, kind: 'thumbnail' };
  }
  if (params.orgLogoUrl) {
    const isFullBleed = params.orgSlug ? FULL_BLEED_ORG_SLUGS.has(params.orgSlug) : false;
    return { src: params.orgLogoUrl, kind: isFullBleed ? 'photo' : 'logo' };
  }
  return { src: null, kind: 'fallback' };
}

interface CourseCardMediaProps {
  title: string;
  organizationName: string;
  organizationSlug?: string | null;
  thumbnailUrl?: string | null;
  organizationLogoUrl?: string | null;
}

export function CourseCardMedia({
  title,
  organizationName,
  organizationSlug,
  thumbnailUrl,
  organizationLogoUrl,
}: CourseCardMediaProps) {
  const { src, kind } = resolveCourseMedia({
    thumbnailUrl,
    orgLogoUrl: organizationLogoUrl,
    orgSlug: organizationSlug,
  });

  if (kind === 'logo' && src) {
    return (
      <div className="relative aspect-video w-full bg-white flex items-center justify-center px-10 pt-7 pb-3 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={organizationName}
          className="max-h-full max-w-[78%] w-auto h-auto object-contain group-hover:scale-105 transition-transform duration-300"
        />
      </div>
    );
  }

  if ((kind === 'thumbnail' || kind === 'photo') && src) {
    return (
      <div className="relative aspect-video w-full bg-neutral-100 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={kind === 'thumbnail' ? title : organizationName}
          className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
        />
      </div>
    );
  }

  return (
    <div className="relative aspect-video w-full bg-neutral-50 grid place-items-center text-neutral-400 overflow-hidden">
      <BookOpen className="size-10" />
    </div>
  );
}

