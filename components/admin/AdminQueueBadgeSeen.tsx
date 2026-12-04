'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { markAdminQueueBadgeSeen } from '@/app/admin/actions/notifications';
import { useToast } from '@/components/admin/ToastProvider';

export default function AdminQueueBadgeSeen({
  queue,
}: {
  queue: 'requests' | 'approvals';
}) {
  const router = useRouter();
  const { notify } = useToast();
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    void (async () => {
      try {
        const result = await markAdminQueueBadgeSeen(queue);
        if (result.ok) {
          router.refresh();
          return;
        }
        done.current = false;
        notify('error', 'নতুন আইটেমের সংখ্যা আপডেট করা যায়নি', result.error);
      } catch (error) {
        done.current = false;
        notify(
          'error',
          'নতুন আইটেমের সংখ্যা আপডেট করা যায়নি',
          error instanceof Error ? error.message : undefined
        );
      }
    })();
  }, [notify, queue, router]);

  return null;
}
