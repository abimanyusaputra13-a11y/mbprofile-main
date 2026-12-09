'use server';

import { connection } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createPublicClient } from '@/lib/supabase/server';
import { requirePermission } from '@/lib/auth';
import { logServerError, toSafeErrorMessage } from '@/lib/errors';
import {
  isSafeHttpOrRelativeUrl,
  isValidUuid,
  validateNumberRange,
  validateStringField,
} from '@/lib/validation';
import { Announcement } from '@/types';
import { mockAnnouncements } from '@/data/announcements';

export interface AnnouncementInput {
  title: string;
  category: string;
  summary: string;
  content?: string;
  eventDate?: string;
  displayDate?: string;
  isPinned?: boolean;
  linkText?: string;
  linkUrl?: string;
  isPublished?: boolean;
}

interface AnnouncementRow {
  id: string;
  title: string;
  category: string;
  summary: string;
  content: string | null;
  event_date: string | null;
  display_date: string | null;
  is_pinned: boolean | null;
  link_text: string | null;
  link_url: string | null;
  is_published: boolean | null;
  created_at: string;
  updated_at: string;
}

/**
 * Fetch public published announcements (pinned first, then latest)
 */
export async function getPublicAnnouncements(limit = 5): Promise<{
  data: Announcement[];
  error?: string;
  isLiveDb: boolean;
}> {
  await connection();
  const limitCheck = validateNumberRange(limit, 'Limit', { min: 1, max: 50, integer: true });
  const safeLimit = limitCheck.valid && limitCheck.value ? limitCheck.value : 5;

  try {
    const supabase = createPublicClient();

    if (!supabase) {
      return { data: mockAnnouncements.slice(0, safeLimit), isLiveDb: false };
    }

    const { data, error } = await supabase
      .from('announcements')
      .select('*')
      .eq('is_published', true)
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(safeLimit);

    if (error) {
      logServerError('getPublicAnnouncements', error);
      return { data: mockAnnouncements.slice(0, safeLimit), isLiveDb: false };
    }

    if (!data || data.length === 0) {
      return { data: mockAnnouncements.slice(0, safeLimit), isLiveDb: false };
    }

    return { data: (data as AnnouncementRow[]).map(mapAnnouncementRow), isLiveDb: true };
  } catch (err: unknown) {
    logServerError('getPublicAnnouncements', err);
    return {
      data: mockAnnouncements.slice(0, safeLimit),
      isLiveDb: false,
      error: toSafeErrorMessage(err, 'Gagal memuat pengumuman.'),
    };
  }
}

/**
 * Fetch all announcements for admin dashboard
 */
export async function getAdminAnnouncements(): Promise<{
  data: Announcement[];
  error?: string;
}> {
  const auth = await requirePermission('announcements:manage', {
    actionName: 'getAdminAnnouncements',
  });
  if (!auth.authorized) {
    return { data: [], error: auth.error };
  }

  try {
    const { data, error } = await auth.supabase
      .from('announcements')
      .select('*')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      logServerError('getAdminAnnouncements', error);
      return { data: [], error: toSafeErrorMessage(error, 'Gagal memuat daftar pengumuman.') };
    }

    return { data: ((data || []) as AnnouncementRow[]).map(mapAnnouncementRow) };
  } catch (err: unknown) {
    logServerError('getAdminAnnouncements', err);
    return { data: [], error: toSafeErrorMessage(err, 'Gagal memuat daftar pengumuman.') };
  }
}

/**
 * Admin action: create announcement
 */
export async function createAnnouncement(
  input: AnnouncementInput
): Promise<{ success: boolean; data?: AnnouncementRow; error?: string }> {
  const auth = await requirePermission('announcements:manage', {
    actionName: 'createAnnouncement',
  });
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  const titleCheck = validateStringField(input.title, 'Judul pengumuman', { maxLength: 255 });
  if (!titleCheck.valid) return { success: false, error: titleCheck.error };

  const categoryCheck = validateStringField(input.category, 'Kategori', { maxLength: 100 });
  if (!categoryCheck.valid) return { success: false, error: categoryCheck.error };

  const summaryCheck = validateStringField(input.summary, 'Ringkasan', { maxLength: 1500 });
  if (!summaryCheck.valid) return { success: false, error: summaryCheck.error };

  const linkUrl = input.linkUrl?.trim() || '';
  if (linkUrl && !isSafeHttpOrRelativeUrl(linkUrl)) {
    return { success: false, error: 'Tautan URL tidak valid atau tidak aman.' };
  }

  try {
    const eventDate = input.eventDate?.trim() || new Date().toISOString().split('T')[0];
    const displayDate = input.displayDate?.trim() || formatIndonesianDate(eventDate);

    const { data, error } = await auth.supabase
      .from('announcements')
      .insert({
        title: titleCheck.value,
        category: categoryCheck.value,
        summary: summaryCheck.value,
        content: input.content?.trim() || '',
        event_date: eventDate,
        display_date: displayDate,
        is_pinned: Boolean(input.isPinned),
        link_text: input.linkText?.trim() || null,
        link_url: linkUrl || null,
        is_published: input.isPublished ?? true,
      })
      .select()
      .single();

    if (error) {
      logServerError('createAnnouncement', error, { userId: auth.context.user?.id });
      return { success: false, error: toSafeErrorMessage(error, 'Gagal membuat pengumuman.') };
    }

    revalidatePath('/');
    revalidatePath('/admin/announcements');
    return { success: true, data: data as AnnouncementRow };
  } catch (err: unknown) {
    logServerError('createAnnouncement', err);
    return { success: false, error: toSafeErrorMessage(err, 'Gagal membuat pengumuman.') };
  }
}

/**
 * Admin action: update announcement
 */
export async function updateAnnouncement(
  id: string,
  input: Partial<AnnouncementInput>
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('announcements:manage', {
    actionName: 'updateAnnouncement',
  });
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  if (!isValidUuid(id)) {
    return { success: false, error: 'ID pengumuman tidak valid.' };
  }

  if (input.linkUrl !== undefined && input.linkUrl.trim() && !isSafeHttpOrRelativeUrl(input.linkUrl)) {
    return { success: false, error: 'Tautan URL tidak valid atau tidak aman.' };
  }

  try {
    const payload: Record<string, string | boolean | null> = {
      updated_at: new Date().toISOString(),
    };

    if (input.title !== undefined) {
      const titleCheck = validateStringField(input.title, 'Judul pengumuman', { maxLength: 255 });
      if (!titleCheck.valid) return { success: false, error: titleCheck.error };
      payload.title = titleCheck.value;
    }
    if (input.category !== undefined) {
      const categoryCheck = validateStringField(input.category, 'Kategori', { maxLength: 100 });
      if (!categoryCheck.valid) return { success: false, error: categoryCheck.error };
      payload.category = categoryCheck.value;
    }
    if (input.summary !== undefined) {
      const summaryCheck = validateStringField(input.summary, 'Ringkasan', { maxLength: 1500 });
      if (!summaryCheck.valid) return { success: false, error: summaryCheck.error };
      payload.summary = summaryCheck.value;
    }
    if (input.content !== undefined) payload.content = input.content.trim();
    if (input.eventDate !== undefined) {
      payload.event_date = input.eventDate;
      payload.display_date = input.displayDate?.trim() || formatIndonesianDate(input.eventDate);
    }
    if (input.displayDate !== undefined) payload.display_date = input.displayDate.trim();
    if (input.isPinned !== undefined) payload.is_pinned = Boolean(input.isPinned);
    if (input.linkText !== undefined) payload.link_text = input.linkText.trim() || null;
    if (input.linkUrl !== undefined) payload.link_url = input.linkUrl.trim() || null;
    if (input.isPublished !== undefined) payload.is_published = Boolean(input.isPublished);

    const { error } = await auth.supabase
      .from('announcements')
      .update(payload)
      .eq('id', id);

    if (error) {
      logServerError('updateAnnouncement', error, { id, userId: auth.context.user?.id });
      return { success: false, error: toSafeErrorMessage(error, 'Gagal memperbarui pengumuman.') };
    }

    revalidatePath('/');
    revalidatePath('/admin/announcements');
    return { success: true };
  } catch (err: unknown) {
    logServerError('updateAnnouncement', err, { id });
    return { success: false, error: toSafeErrorMessage(err, 'Gagal memperbarui pengumuman.') };
  }
}

/**
 * Admin action: toggle pinned status
 */
export async function toggleAnnouncementPin(
  id: string,
  isPinned: boolean
): Promise<{ success: boolean; error?: string }> {
  return updateAnnouncement(id, { isPinned });
}

/**
 * Admin action: toggle published status
 */
export async function toggleAnnouncementPublish(
  id: string,
  isPublished: boolean
): Promise<{ success: boolean; error?: string }> {
  return updateAnnouncement(id, { isPublished });
}

/**
 * Admin action: delete announcement
 */
export async function deleteAnnouncement(id: string): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermission('announcements:manage', {
    actionName: 'deleteAnnouncement',
  });
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  if (!isValidUuid(id)) {
    return { success: false, error: 'ID pengumuman tidak valid.' };
  }

  try {
    const { error } = await auth.supabase
      .from('announcements')
      .delete()
      .eq('id', id);

    if (error) {
      logServerError('deleteAnnouncement', error, { id, userId: auth.context.user?.id });
      return { success: false, error: toSafeErrorMessage(error, 'Gagal menghapus pengumuman.') };
    }

    revalidatePath('/');
    revalidatePath('/admin/announcements');
    return { success: true };
  } catch (err: unknown) {
    logServerError('deleteAnnouncement', err, { id });
    return { success: false, error: toSafeErrorMessage(err, 'Gagal menghapus pengumuman.') };
  }
}

function formatIndonesianDate(dateString: string): string {
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) {
    return dateString;
  }
  return parsed.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function mapAnnouncementRow(item: AnnouncementRow): Announcement {
  return {
    id: item.id,
    title: item.title,
    date: item.display_date || formatIndonesianDate(item.event_date || item.created_at),
    category: item.category,
    summary: item.summary,
    content: item.content,
    isPinned: Boolean(item.is_pinned),
    linkText: item.link_text || undefined,
    linkUrl: item.link_url || undefined,
    isPublished: item.is_published ?? true,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
  };
}
