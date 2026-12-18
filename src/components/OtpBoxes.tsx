import { useEffect, useRef } from 'react';

interface Props {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/** Six visible boxes backed by one real input, so SMS autofill and paste work. */
export function OtpBoxes({ value, onChange, disabled }: Props) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <div className="relative" onClick={() => ref.current?.focus()}>
      <input
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        disabled={disabled}
        aria-label="6-digit verification code"
        className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0"
      />
      <div className="flex justify-between gap-2" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => {
          const focused = i === Math.min(value.length, 5);
          return (
            <div
              key={i}
              className={`flex h-14 flex-1 items-center justify-center rounded-xl border-2 text-2xl font-extrabold text-brand ${
                focused ? 'border-brand' : 'border-brand/20'
              }`}
            >
              {value[i] ?? ''}
            </div>
          );
        })}
      </div>
    </div>
  );
}
