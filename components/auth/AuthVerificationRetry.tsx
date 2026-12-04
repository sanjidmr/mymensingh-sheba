'use client';

export default function AuthVerificationRetry() {
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-5 py-12 text-center">
      <p role="alert" className="max-w-lg text-sm leading-6 text-ink-700">
        সংযোগের সমস্যায় সেশন যাচাই করা যাচ্ছে না। আপনার সেশন সংরক্ষিত আছে; সংযোগ ঠিক হলে আবার চেষ্টা করুন।
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="min-h-11 rounded-lg bg-brand-700 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-800"
      >
        আবার চেষ্টা করুন
      </button>
    </main>
  );
}
