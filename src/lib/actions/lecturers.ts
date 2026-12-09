'use server';

import { createPublicClient } from '@/lib/supabase/server';
import { logServerError, toSafeErrorMessage } from '@/lib/errors';
import { Lecturer } from '@/types';
import { mockLecturers } from '@/data/lecturers';

/**
 * Server action to fetch public lecturers directory from Supabase.
 * Falls back safely to mockLecturers if database is offline or unpopulated.
 */
export async function getPublicLecturers(): Promise<{
  data: Lecturer[];
  error?: string;
  isLiveDb: boolean;
}> {
  try {
    const supabase = createPublicClient();
    if (!supabase) {
      return { data: mockLecturers, isLiveDb: false };
    }

    const { data, error } = await supabase
      .from('lecturers')
      .select('*')
      .order('name', { ascending: true });

    if (error) {
      logServerError('getPublicLecturers', error);
      return {
        data: mockLecturers,
        error: toSafeErrorMessage(error, 'Gagal memuat direktori dosen.'),
        isLiveDb: false,
      };
    }

    if (!data || data.length === 0) {
      return {
        data: mockLecturers,
        isLiveDb: false,
      };
    }

    return {
      data: data as Lecturer[],
      isLiveDb: true,
    };
  } catch (err: unknown) {
    logServerError('getPublicLecturers', err);
    return {
      data: mockLecturers,
      error: toSafeErrorMessage(err, 'Gagal memuat direktori dosen.'),
      isLiveDb: false,
    };
  }
}
