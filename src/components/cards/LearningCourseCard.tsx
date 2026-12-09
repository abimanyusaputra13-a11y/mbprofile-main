import React from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { DIFFICULTY_LABELS, type PublicCourseCardItem } from '@/types/learning';
import { BookOpen, Clock, Building2, CheckCircle2, Users } from 'lucide-react';

export function LearningCourseCard({ item }: { item: PublicCourseCardItem }) {
  const { course, organization, category } = item;

  return (
    <Link
      href={`/learning/${course.slug}`}
      className="group bg-white rounded-3xl border border-neutral-200/90 hover:border-blue-400 shadow-xs hover:shadow-xl transition-all duration-300 overflow-hidden flex flex-col justify-between"
    >
      <div>
        <div className="relative aspect-video bg-linear-to-br from-blue-600 to-indigo-700 overflow-hidden">
          {course.thumbnail_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={course.thumbnail_url}
              alt={course.title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          ) : (
            <div className="w-full h-full grid place-items-center text-white/80">
              <BookOpen className="size-10" />
            </div>
          )}
          <div className="absolute top-3 left-3 flex gap-1.5">
            <Badge variant="green" size="sm" className="shadow-xs">
              Gratis
            </Badge>
            <Badge variant="neutral" size="sm" className="shadow-xs">
              {DIFFICULTY_LABELS[course.difficulty_level] || course.difficulty_level}
            </Badge>
          </div>
        </div>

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

