'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, FileText, Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { fetchToletRequestsAsCustomer } from '@/lib/tolet-service';
import type { ToletRequest } from '@/lib/tolet-types';

const STATUS_LABELS: Record<ToletRequest['status'], string> = {
  submitted: 'জমা দেওয়া হয়েছে',
  contacted: 'যোগাযোগ করা হয়েছে',
  completed: 'সম্পন্ন',
  cancelled: 'বাতিল',
};

export default function RequestsPage() {
  const { user, isLoading: authLoading } = useAuth();
  const [requests, setRequests] = useState<ToletRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loadedForUser, setLoadedForUser] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;

    let active = true;
    fetchToletRequestsAsCustomer(user.id)
      .then((rows) => {
        if (active) {
          setRequests(rows);
          setLoadedForUser(user.id);
          setError('');
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setLoadedForUser(user.id);
          setError(cause instanceof Error ? cause.message : 'বাসা দেখার অনুরোধ লোড করা যায়নি।');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const currentUserLoaded = Boolean(user && loadedForUser === user.id);
  const visibleRequests = currentUserLoaded ? requests : [];
  const visibleError = currentUserLoaded ? error : '';
  const isLoading = authLoading || Boolean(user && (!currentUserLoaded || loading));

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-xs text-ink-400">
        <Link href="/profile" className="flex items-center gap-1 hover:text-brand-700">
          <ArrowLeft className="h-3.5 w-3.5" />
          প্রোফাইলে ফিরে যান
        </Link>
        <span>/</span>
        <span className="font-semibold text-ink-800">বাসা দেখার অনুরোধ</span>
      </div>

      <header>
        <h1 className="text-2xl font-bold text-ink-900">বাসা দেখার অনুরোধ</h1>
        <p className="mt-1 text-sm text-ink-500">To-Let বিজ্ঞাপন সম্পর্কে পাঠানো অনুরোধগুলো দেখুন।</p>
      </header>

      {visibleError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{visibleError}</p>}

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-ink-500">
          <Loader2 className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" />
          অনুরোধ লোড হচ্ছে…
        </div>
      ) : visibleRequests.length === 0 ? (
        <div className="rounded-2xl border border-brand-100 bg-white p-8 text-center">
          <FileText className="mx-auto mb-3 h-10 w-10 text-brand-300" aria-hidden="true" />
          <h2 className="font-bold text-ink-900">এখনো কোনো বাসা দেখার অনুরোধ নেই</h2>
          <Link href="/tolet" className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-brand-700 px-4 text-sm font-bold text-white hover:bg-brand-800">
            To-Let বিজ্ঞাপন দেখুন
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {visibleRequests.map((request) => (
            <li key={request.id} className="rounded-xl border border-brand-100 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-bold text-brand-700">অনুরোধ আইডি: #{request.id}</p>
                  <p className="mt-1 font-bold text-ink-900">বাসা দেখার অনুরোধ</p>
                  <p className="mt-1 text-xs text-ink-500">বিজ্ঞাপন: #{request.listingId}</p>
                </div>
                <span className="rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-bold text-brand-800">
                  {STATUS_LABELS[request.status]}
                </span>
              </div>
              {request.message && <p className="mt-3 text-sm text-ink-700">{request.message}</p>}
              <p className="mt-3 border-t border-brand-100 pt-3 text-xs text-ink-500">
                জমার তারিখ: {new Date(request.createdAt).toLocaleDateString('bn-BD')}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
