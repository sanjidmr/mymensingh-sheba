'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { markAdminNotificationsRead } from '@/app/admin/actions/notifications';
import { useToast } from '@/components/admin/ToastProvider';

/**
 * Marks only the unread notifications visible on the current page as read.
 *
 * The badge in the admin header is rendered by the server layout, so a client
 * page cannot mutate it directly. This tiny client component closes the loop:
 * on mount it records the visible ids for this admin and refreshes the server
 * tree so the header and sidebar badges reflect the persistent read state.
 *
 * `hasUnread` comes from the server render, so a page that already has nothing
 * unread skips the write and the refresh entirely.
 */
export default function AdminNotificationsSeen({ notificationIds }: { notificationIds: string[] }) {
  const router = useRouter();
  const { notify } = useToast();
  const done = useRef('');
  const idsKey = notificationIds.join(',');

  useEffect(() => {
    if (!idsKey || done.current === idsKey) return;
    done.current = idsKey;
    void (async () => {
      const result = await markAdminNotificationsRead(idsKey.split(','));
      if (result.ok) {
        router.refresh();
        return;
      }
      done.current = '';
      notify('error', 'নোটিফিকেশন পঠিত করা যায়নি', result.error);
    })();
  }, [idsKey, notify, router]);

  return null;
}
