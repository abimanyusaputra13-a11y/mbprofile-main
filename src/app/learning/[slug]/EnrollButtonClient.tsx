'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { enrollInCourseAction } from '@/lib/actions/learning';
import { PrimaryButton } from '@/components/ui/PrimaryButton';

export function EnrollButtonClient({
  courseId,
  slug,
  isAuthenticated,
  alreadyEnrolled,
}: {
  courseId: string;
  slug: string;
  isAuthenticated: boolean;
  alreadyEnrolled: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleClick = () => {
    if (!isAuthenticated) {
      router.push(`/login?redirect=${encodeURIComponent(`/learning/${slug}`)}`);
      return;
    }

    if (alreadyEnrolled) {
      router.push(`/learning/${slug}/belajar`);
      return;
    }

    setError(null);
    startTransition(async () => {
      const res = await enrollInCourseAction(courseId);
      if (res.error) {
        setError(res.error);
      } else {
        router.push(`/learning/${slug}/belajar`);
      }
    });
  };

  return (
    <div className="space-y-2">
      <PrimaryButton
        variant="brand"
        size="md"
        disabled={isPending}
        onClick={handleClick}
        className="w-full justify-center"
      >
        {isPending
          ? 'Memproses Pendaftaran...'
          : alreadyEnrolled
          ? 'Lanjutkan Belajar →'
          : isAuthenticated
          ? 'Daftar Kursus (Gratis)'
          : 'Masuk untuk Mendaftar'}
      </PrimaryButton>
      {error && <p className="text-xs text-rose-700 font-semibold">{error}</p>}
    </div>
  );
}

