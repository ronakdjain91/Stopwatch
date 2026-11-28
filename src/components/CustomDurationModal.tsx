import React, { useEffect, useState } from 'react';
import { Minus, Plus, Play, X } from 'lucide-react';

interface CustomDurationModalProps {
  isOpen: boolean;
  initialSeconds: number;
  onClose: () => void;
  onApply: (totalSeconds: number, autoStart: boolean) => void;
}

export const CustomDurationModal: React.FC<CustomDurationModalProps> = ({
  isOpen,
  initialSeconds,
  onClose,
  onApply,
}) => {
  const [hours, setHours] = useState(0);
  const [minutes, setMinutes] = useState(25);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (isOpen) {
      const h = Math.floor(initialSeconds / 3600);
      const m = Math.floor((initialSeconds % 3600) / 60);
      const s = initialSeconds % 60;
      setHours(h);
      setMinutes(m);
      setSeconds(s);
    }
  }, [isOpen, initialSeconds]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const totalSeconds = hours * 3600 + minutes * 60 + seconds;

  const stepValue = (
    setter: React.Dispatch<React.SetStateAction<number>>,
    delta: number,
    max: number
  ) => {
    setter((prev) => {
      const next = prev + delta;
      if (next < 0) return max;
      if (next > max) return 0;
      return next;
    });
  };

  const handleInputChange = (
    raw: string,
    setter: React.Dispatch<React.SetStateAction<number>>,
    max: number
  ) => {
    const cleaned = raw.replace(/\D/g, '');
    if (cleaned === '') {
      setter(0);
      return;
    }
    const num = Math.min(max, Math.max(0, parseInt(cleaned, 10)));
    setter(num);
  };

  const handleSubmit = (autoStart: boolean) => {
    if (totalSeconds <= 0) return;
    onApply(totalSeconds, autoStart);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-duration-title"
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#F8F7F4] dark:bg-[#15171C] border border-black/10 dark:border-white/10 p-6 shadow-2xl text-[#18191C] dark:text-[#F3F4F6]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 id="custom-duration-title" className="text-lg font-semibold tracking-tight">
            Set Countdown
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close duration dialog"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#64656A] dark:text-[#9CA3AF] hover:bg-black/5 dark:hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E05A2B]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hours / Minutes / Seconds Stepper Grid */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4 mb-6">
          {[
            { label: 'Hours', value: hours, setter: setHours, max: 99 },
            { label: 'Minutes', value: minutes, setter: setMinutes, max: 59 },
            { label: 'Seconds', value: seconds, setter: setSeconds, max: 59 },
          ].map((field) => (
            <div
              key={field.label}
              className="flex flex-col items-center rounded-2xl bg-[#ECEAE4] dark:bg-[#1C1F26] p-3 border border-black/5 dark:border-white/5"
            >
              <button
                type="button"
                onClick={() => stepValue(field.setter, 1, field.max)}
                aria-label={`Increase ${field.label}`}
                className="w-full min-h-[44px] flex items-center justify-center rounded-xl text-[#4B4D52] dark:text-[#B4BAC5] hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 transition"
              >
                <Plus className="w-5 h-5" />
              </button>

              <input
                type="text"
                inputMode="numeric"
                aria-label={field.label}
                value={String(field.value).padStart(2, '0')}
                onChange={(e) => handleInputChange(e.target.value, field.setter, field.max)}
                className="w-full text-center bg-transparent font-display-clock font-bold text-4xl sm:text-5xl py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E05A2B] rounded-lg tabular-nums"
              />

              <span className="text-xs font-medium text-[#6B6D72] dark:text-[#8B919E] mb-1">
                {field.label}
              </span>

              <button
                type="button"
                onClick={() => stepValue(field.setter, -1, field.max)}
                aria-label={`Decrease ${field.label}`}
                className="w-full min-h-[44px] flex items-center justify-center rounded-xl text-[#4B4D52] dark:text-[#B4BAC5] hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 transition"
              >
                <Minus className="w-5 h-5" />
              </button>
            </div>
          ))}
        </div>

        {/* Action Row */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={totalSeconds <= 0}
            onClick={() => handleSubmit(false)}
            className="flex-1 min-h-[48px] px-4 py-3 rounded-xl text-sm font-semibold border border-black/10 dark:border-white/15 bg-white dark:bg-[#1E2128] hover:bg-black/[0.03] dark:hover:bg-white/[0.06] disabled:opacity-40 disabled:cursor-not-allowed transition whitespace-nowrap"
          >
            Set Time
          </button>
          <button
            type="button"
            disabled={totalSeconds <= 0}
            onClick={() => handleSubmit(true)}
            className="flex-1 min-h-[48px] px-4 py-3 rounded-xl text-sm font-semibold bg-[#E05A2B] hover:bg-[#C94D22] text-white shadow-sm disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            Set & Start
          </button>
        </div>
      </div>
    </div>
  );
};
