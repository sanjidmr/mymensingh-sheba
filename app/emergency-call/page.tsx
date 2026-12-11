import { Droplet, Phone, ShieldCheck } from 'lucide-react';
import RoutePlaceholderShell from '@/components/RoutePlaceholderShell';

const EMERGENCY_CONTACTS = [
  {
    icon: ShieldCheck,
    name: 'পুলিশ',
    note: 'নিরাপত্তা ও অপরাধ সংক্রান্ত জরুরি প্রয়োজনে',
    number: '৯৯৯',
    tel: 'tel:999',
  },
  {
    icon: Phone,
    name: 'অ্যাম্বুলেন্স',
    note: 'জরুরি রোগী পরিবহন',
    number: '৯৯৯',
    tel: 'tel:999',
  },
  {
    icon: Droplet,
    name: 'রক্ত',
    note: 'জরুরি রক্তের প্রয়োজন',
    number: '১৬২৬৩',
    tel: 'tel:16263',
  },
];

export default function EmergencyCallPage() {
  return (
    <RoutePlaceholderShell
      title="জরুরি প্রয়োজনে সরাসরি কল"
      subtitle="জরুরি অবস্থায় নিচের নম্বরে সরাসরি কল করুন।"
      categoryBadge="জরুরি সেবা"
      breadcrumbs={[{ label: 'জরুরি কল' }]}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {EMERGENCY_CONTACTS.map((item) => {
          const inner = (
            <>
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-red-50 text-red-700">
                <item.icon className="h-5 w-5" />
              </span>
              <h2 className="mt-3.5 text-[15px] font-bold text-ink-900">{item.name}</h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500">{item.note}</p>
              <span className="mt-auto inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-bold text-white transition-colors group-hover:bg-brand-800">
                {item.number}
              </span>
            </>
          );

          return (
            <a
              key={item.name}
              href={item.tel}
              className="group flex h-full flex-col rounded-xl border border-brand-100/90 bg-white p-5 transition-colors hover:border-brand-700"
            >
              {inner}
            </a>
          );
        })}
      </div>

    </RoutePlaceholderShell>
  );
}
