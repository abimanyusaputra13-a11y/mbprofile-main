import React from 'react';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { verifyAdminStatus } from '@/lib/supabase/auth';
import { NewCourseClient } from './NewCourseClient';

export const instant = false;

export default async function NewCoursePage() {
  await connection();
  const auth = await verifyAdminStatus();
  if (!auth.isAdmin) {
    redirect(
      auth.user
        ? '/admin/login?error=unauthorized'
        : '/admin/login?redirect=/admin/courses/new'
    );
  }

  return <NewCourseClient />;
}
