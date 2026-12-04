'use server';

import { revalidatePath } from 'next/cache';
import { runAdminAction, type ActionResult } from '@/lib/admin/actions';
import { fetchAdminNotifications } from '@/lib/admin/queries';

export async function getRecentAdminNotifications() {
  return fetchAdminNotifications({ page: 1, pageSize: 5 }, true);
}

const NOTIFICATION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function markNotificationsRead(
  notificationIds: string[] | null
): Promise<ActionResult> {
  return runAdminAction(async (client) => {
    if (
      notificationIds !== null &&
      (notificationIds.length > 100 || notificationIds.some((id) => !NOTIFICATION_ID_PATTERN.test(id)))
    ) {
      return { ok: false, error: 'নোটিফিকেশন আইডি সঠিক নয়।' };
    }

    const { data, error } = await client.rpc('fn_admin_mark_notifications_read', {
      p_ids: notificationIds,
    });
    if (error) return { ok: false, error: error.message };
    if (data !== true) return { ok: false, error: 'নোটিফিকেশনটি পাওয়া যায়নি।' };
    revalidatePath('/admin');
    revalidatePath('/admin/notifications');
    return { ok: true };
  });
}

export async function markAdminNotificationRead(notificationId: string): Promise<ActionResult> {
  if (!NOTIFICATION_ID_PATTERN.test(notificationId)) {
    return { ok: false, error: 'নোটিফিকেশন আইডি সঠিক নয়।' };
  }
  return markNotificationsRead([notificationId]);
}

export async function markAdminNotificationsRead(notificationIds: string[]): Promise<ActionResult> {
  return markNotificationsRead(notificationIds);
}

export async function markAllAdminNotificationsRead(): Promise<ActionResult> {
  const result = await markNotificationsRead(null);
  return result.ok
    ? { ok: true, message: 'সব নোটিফিকেশন পঠিত হিসেবে চিহ্নিত হয়েছে।' }
    : result;
}

export async function markAdminQueueBadgeSeen(
  queue: 'requests' | 'approvals'
): Promise<ActionResult> {
  if (queue !== 'requests' && queue !== 'approvals') {
    return { ok: false, error: 'কিউ ব্যাজের ধরন সঠিক নয়।' };
  }

  return runAdminAction(async (client) => {
    const { data, error } = await client.rpc('fn_admin_mark_queue_badge_seen', {
      p_badge_key: queue,
    });
    if (error) return { ok: false, error: error.message };
    if (data !== true) return { ok: false, error: 'কিউ ব্যাজের দেখা-অবস্থা সংরক্ষণ করা যায়নি।' };
    revalidatePath('/admin');
    return { ok: true };
  });
}
