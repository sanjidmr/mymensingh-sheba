'use client';

import { useState } from 'react';
import { Check, ChevronDown, Clock } from 'lucide-react';
import { toBengaliDigits } from '@/lib/bengali-numerals';
import EasyTimeSelector from '@/components/forms/EasyTimeSelector';

function formatTimeForDisplay(value: string, output24Hour: boolean): string {
  if (!output24Hour) return toBengaliDigits(value);

  const match = value.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return toBengaliDigits(value);

  const rawHour = Number(match[1]);
  const hour = rawHour % 12 || 12;
  const meridiem = match[3]?.toUpperCase() || (rawHour >= 12 ? 'PM' : 'AM');
  return `${toBengaliDigits(`${String(hour).padStart(2, '0')}:${match[2]}`)} ${meridiem}`;
}

export default function CompactTimePicker({
  value,
  onChange,
  output24Hour = false,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  output24Hour?: boolean;
  id?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className="relative w-full"
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false);
      }}
    >
      <button
        id={id ? `${id}-trigger` : undefined}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open && id ? `${id}-picker` : undefined}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-brand-200 bg-white px-3 text-left text-sm font-semibold text-ink-800 transition-colors hover:border-brand-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/30"
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          <Clock className="h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" />
          <span>{value ? formatTimeForDisplay(value, output24Hour) : 'সময় বেছে নিন'}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-ink-500 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={id ? `${id}-picker` : undefined}
          role="dialog"
          aria-label="সময় বেছে নিন"
          className="absolute bottom-full left-0 z-30 mb-1.5 w-full max-w-xs rounded-xl border border-brand-200 bg-white p-2.5 shadow-lg"
        >
          <EasyTimeSelector
            id={id}
            value={value || (output24Hour ? '09:00' : '09:00 AM')}
            onChange={onChange}
            output24Hour={output24Hour}
            compact
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-3 text-sm font-bold text-white transition-colors hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            ঠিক আছে
          </button>
        </div>
      )}
    </div>
  );
}
