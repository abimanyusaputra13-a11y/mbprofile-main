import React from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { CourseCardMedia } from '@/components/cards/CourseCardMedia';
import type { PublicCourseCardItem } from '@/types/learning';
import { Clock, Building2, CheckCircle2, Users } from 'lucide-react';

export function LearningCourseCard({ item }: { item: PublicCourseCardItem }) {
  const { course, organization, category } = item;

  return (
    <Link
      href={`/learning/${course.slug}`}
      className="group bg-white rounded-3xl border border-neutral-200/90 hover:border-blue-400 shadow-xs hover:shadow-xl transition-all duration-300 overflow-hidden flex flex-col justify-between"
    >
      <div>
        <CourseCardMedia
          title={course.title}
          organizationName={organization.name}
          organizationSlug={organization.slug}
          thumbnailUrl={course.thumbnail_url}
          organizationLogoUrl={organization.logo_url}
        />

        <div className="p-5 space-y-2.5">
          {category && (
            <Badge variant="brand" size="sm">
              {category.name}
            </Badge>
          )}
          <h3 className="text-base font-extrabold text-neutral-900 group-hover:text-blue-700 transition line-clamp-2">
            {course.title}
          </h3>
          <p className="text-xs text-neutral-600 line-clamp-2 leading-relaxed">
            {course.short_description}
          </p>
          {course.instructor_name && (
            <p className="text-[11px] text-neutral-500 truncate">
              Pengajar: <span className="font-semibold text-neutral-700">{course.instructor_name}</span>
            </p>
          )}
        </div>
      </div>

      <div className="px-5 py-3.5 border-t border-neutral-100 bg-neutral-50/60 flex items-center justify-between text-[11px] text-neutral-500">
        <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-700 truncate max-w-[55%]">
          <Building2 className="size-3.5 text-blue-600 shrink-0" />
          <span className="truncate">{organization.name}</span>
          {organization.verification_status === 'verified' && (
            <CheckCircle2 className="size-3 text-emerald-600 shrink-0" />
          )}
        </span>
        <div className="flex items-center gap-3 shrink-0">
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3" />
            {course.estimated_duration}
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="size-3" />
            {course.enrollment_count}
          </span>
        </div>
      </div>
    </Link>
  );
}

