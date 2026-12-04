'use client';

import { useEffect, useRef, type KeyboardEvent } from 'react';
import { toBengaliDigits } from '@/lib/bengali-numerals';

export type EasyTimeSelectorProps = {
  value: string;
  onChange: (value: string) => void;
  output24Hour?: boolean;
  required?: boolean;
  id?: string;
  compact?: boolean;
};

type ParsedTime = { hour: number; minute: number; meridiem: 'AM' | 'PM' };

function parseTime(value: string): ParsedTime {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return { hour: 9, minute: 0, meridiem: 'AM' };

  const rawHour = Number(match[1]);
  const minute = Math.min(59, Math.max(0, Number(match[2])));
  const meridiem =
    (match[3]?.toUpperCase() as 'AM' | 'PM') || (rawHour >= 12 ? 'PM' : 'AM');
  const hour = rawHour % 12 || 12;

  return { hour, minute, meridiem };
}

function WheelColumn<T extends string>({
  id,
  label,
  values,
  selectedValue,
  onSelect,
  itemHeight,
  compact,
}: {
  id: string;
  label: string;
  values: T[];
  selectedValue: T;
  onSelect: (value: T) => void;
  itemHeight: number;
  compact: boolean;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const selectedIndex = Math.max(0, values.indexOf(selectedValue));
  const initialScrollTop = useRef(selectedIndex * itemHeight);
  const listHeightClass = compact ? 'h-[108px]' : 'h-[132px]';
  const rowHeightClass = compact ? 'h-9' : 'h-11';
  const spacerHeightClass = compact ? 'h-9' : 'h-11';

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = initialScrollTop.current;
  }, [itemHeight]);

  function scrollToIndex(index: number) {
    const boundedIndex = Math.min(values.length - 1, Math.max(0, index));
    listRef.current?.scrollTo({ top: boundedIndex * itemHeight, behavior: 'auto' });
    onSelect(values[boundedIndex]);
  }

  function handleScroll() {
    const list = listRef.current;
    if (!list) return;
    const index = Math.min(
      values.length - 1,
      Math.max(0, Math.round(list.scrollTop / itemHeight))
    );
    if (values[index] !== selectedValue) onSelect(values[index]);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      scrollToIndex(selectedIndex + (event.key === 'ArrowDown' ? 1 : -1));
    } else if (event.key === 'Home') {
      event.preventDefault();
      scrollToIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      scrollToIndex(values.length - 1);
    }
  }

  return (
    <div className="min-w-0 text-center">
      <span className="mb-1 block text-[10px] font-bold text-ink-500">{label}</span>
      <div>
        <div
          ref={listRef}
          role="listbox"
          aria-label={label}
          aria-activedescendant={`${id}-option-${selectedIndex}`}
          tabIndex={0}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          className={`snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-md border border-brand-100 bg-white [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${listHeightClass}`}
        >
          <div aria-hidden="true" className={spacerHeightClass} />
          {values.map((value, index) => (
            <div
              id={`${id}-option-${index}`}
              key={value}
              role="option"
              aria-selected={value === selectedValue}
              onClick={() => scrollToIndex(index)}
              className={`flex ${rowHeightClass} snap-center cursor-pointer items-center justify-center rounded-md border-y border-transparent px-1 text-[15px] font-semibold tabular-nums text-ink-400 opacity-60 blur-[0.5px] transition-all duration-150 aria-selected:border-brand-200 aria-selected:bg-brand-50 aria-selected:font-black aria-selected:text-brand-950 aria-selected:opacity-100 aria-selected:blur-none`}
            >
              {label === 'AM/PM' ? value : toBengaliDigits(value)}
            </div>
          ))}
          <div aria-hidden="true" className={spacerHeightClass} />
        </div>
      </div>
    </div>
  );
}

export default function EasyTimeSelector({
  value,
  onChange,
  output24Hour = false,
  required = false,
  id = 'time-picker',
  compact = false,
}: EasyTimeSelectorProps) {
  const parsed = parseTime(value);
  const itemHeight = compact ? 36 : 44;
  const hours = Array.from({ length: 12 }, (_, index) =>
    String(index + 1).padStart(2, '0')
  );
  const minutes = Array.from({ length: 60 }, (_, minute) =>
    String(minute).padStart(2, '0')
  );
  const selectedHour = String(parsed.hour).padStart(2, '0');
  const selectedMinute = String(parsed.minute).padStart(2, '0');
  const valueText = `${selectedHour}:${selectedMinute} ${parsed.meridiem}`;

  function emit(hour: string, minute: string, meridiem: 'AM' | 'PM') {
    const hourNumber = Number(hour);
    const minuteNumber = Number(minute);
    if (output24Hour) {
      const hour24 = meridiem === 'PM' ? (hourNumber % 12) + 12 : hourNumber % 12;
      onChange(`${String(hour24).padStart(2, '0')}:${String(minuteNumber).padStart(2, '0')}`);
    } else {
      onChange(`${hour}:${minute} ${meridiem}`);
    }
  }

  return (
    <div id={id} className="w-full">
      {required && <input type="hidden" value={valueText} required />}
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-1.5 rounded-lg border border-brand-200 bg-white p-1.5">
        <WheelColumn
          id={`${id}-hour`}
          label="ঘণ্টা"
          values={hours}
          selectedValue={selectedHour}
          onSelect={(hour) => emit(hour, selectedMinute, parsed.meridiem)}
          itemHeight={itemHeight}
          compact={compact}
        />
        <WheelColumn
          id={`${id}-minute`}
          label="মিনিট"
          values={minutes}
          selectedValue={selectedMinute}
          onSelect={(minute) => emit(selectedHour, minute, parsed.meridiem)}
          itemHeight={itemHeight}
          compact={compact}
        />
        <WheelColumn
          id={`${id}-meridiem`}
          label="AM/PM"
          values={['AM', 'PM']}
          selectedValue={parsed.meridiem}
          onSelect={(meridiem) => emit(selectedHour, selectedMinute, meridiem)}
          itemHeight={itemHeight}
          compact={compact}
        />
      </div>
    </div>
  );
}
