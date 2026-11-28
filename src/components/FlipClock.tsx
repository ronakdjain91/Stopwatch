import React, { useEffect, useState } from 'react';
import { TimerStatus } from '../hooks/useCountdown';

interface FlipDigitCardProps {
  digit: string;
  compact?: boolean;
  focusMode?: boolean;
  paused?: boolean;
}

interface FlipTransitionState {
  current: string;
  previous: string;
  flipId: number;
  isFlipping: boolean;
}

export const FlipDigitCard: React.FC<FlipDigitCardProps> = React.memo(
  ({ digit, compact = false, focusMode = false, paused = false }) => {
    const [flipState, setFlipState] = useState<FlipTransitionState>({
      current: digit,
      previous: digit,
      flipId: 0,
      isFlipping: false,
    });

    // Synchronously trigger flip transition on render whenever digit prop changes
    if (digit !== flipState.current) {
      setFlipState({
        current: digit,
        previous: flipState.current,
        flipId: flipState.flipId + 1,
        isFlipping: true,
      });
    }

    // Safety timer to settle flip state even if animationend is skipped (e.g. background tab)
    useEffect(() => {
      if (!flipState.isFlipping) return;
      const activeId = flipState.flipId;
      const timer = window.setTimeout(() => {
        setFlipState((prev) =>
          prev.flipId === activeId && prev.isFlipping
            ? { ...prev, isFlipping: false }
            : prev
        );
      }, 650);
      return () => window.clearTimeout(timer);
    }, [flipState.isFlipping, flipState.flipId]);

    const handleBottomFlapAnimationEnd = () => {
      const activeId = flipState.flipId;
      setFlipState((prev) =>
        prev.flipId === activeId && prev.isFlipping
          ? { ...prev, isFlipping: false }
          : prev
      );
    };

    const staticTopDigit = flipState.current;
    const staticBottomDigit = flipState.isFlipping
      ? flipState.previous
      : flipState.current;

    const sizeClasses = compact
      ? `${focusMode ? 'flip-digit-size-compact-focus' : 'flip-digit-size-compact'} rounded-lg sm:rounded-2xl`
      : `${focusMode ? 'flip-digit-size-focus' : 'flip-digit-size'} rounded-xl sm:rounded-3xl`;

    const topRadiusClass = compact
      ? 'rounded-t-lg sm:rounded-t-2xl'
      : 'rounded-t-xl sm:rounded-t-3xl';
    const bottomRadiusClass = compact
      ? 'rounded-b-lg sm:rounded-b-2xl'
      : 'rounded-b-xl sm:rounded-b-3xl';

    const digitFontClass =
      'font-display-clock font-bold leading-none select-none tracking-[-0.02em] text-[#18191C] dark:text-[#F3F4F6]';
    const pausedGlyphClass =
      paused && !flipState.isFlipping ? 'animate-paused-breathe' : '';

    return (
      <div className={`relative ${sizeClasses} select-none`}>
        {/* Outer tactile chassis rim (no overflow-hidden so 3D flaps swing freely in Z-space) */}
        <div className="relative w-full h-full rounded-[inherit] bg-[#D8D5CD] dark:bg-[#060709] p-[1px] shadow-[0_20px_50px_-14px_rgba(0,0,0,0.22)] dark:shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85)]">
          {/* Direct 3D Perspective Stage for all 4 flap halves */}
          <div className="flip-stage relative w-full h-full rounded-[inherit]">
            {/* 1. STATIC TOP HALF (reveals upcoming digit as top flap falls) */}
            <div
              className={`absolute inset-x-0 top-0 h-1/2 overflow-hidden ${topRadiusClass} bg-gradient-to-b from-[#FFFFFF] to-[#F6F5F1] dark:from-[#22252D] dark:to-[#1A1D23] border-b border-black/[0.04] dark:border-black/40 z-10`}
            >
              <div
                className={`absolute top-0 left-0 w-full h-[200%] flex items-center justify-center ${digitFontClass} ${pausedGlyphClass}`}
              >
                {staticTopDigit}
              </div>
            </div>

            {/* 2. STATIC BOTTOM HALF (holds previous digit until covered by landing bottom flap) */}
            <div
              className={`absolute inset-x-0 bottom-0 h-1/2 overflow-hidden ${bottomRadiusClass} bg-gradient-to-b from-[#F3F1EC] to-[#EBE8E1] dark:from-[#16181E] dark:to-[#121418] z-10`}
            >
              <div
                className={`absolute -top-full left-0 w-full h-[200%] flex items-center justify-center ${digitFontClass} ${pausedGlyphClass}`}
              >
                {staticBottomDigit}
              </div>
              <div className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-black/[0.08] dark:from-black/40 to-transparent" />
            </div>

            {/* Center mechanical split crease behind swinging flaps */}
            <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px] sm:h-[3px] bg-[#D6D3CB] dark:bg-[#07080A] z-[15]" />

            {/* 3. ANIMATED TOP FLAP (falls forward 0deg -> -90deg showing previous digit) */}
            {flipState.isFlipping && (
              <div
                key={`top-${flipState.flipId}`}
                className={`animate-flap-top absolute inset-x-0 top-0 h-1/2 overflow-hidden ${topRadiusClass} bg-gradient-to-b from-[#FFFFFF] to-[#F6F5F1] dark:from-[#22252D] dark:to-[#1A1D23] border-b border-black/15 dark:border-black/60 z-20`}
              >
                <div
                  className={`absolute top-0 left-0 w-full h-[200%] flex items-center justify-center ${digitFontClass}`}
                >
                  {flipState.previous}
                </div>
                <div className="animate-flap-top-shade pointer-events-none absolute inset-0 bg-black" />
              </div>
            )}

            {/* 4. ANIMATED BOTTOM FLAP (lands 90deg -> 0deg showing current digit) */}
            {flipState.isFlipping && (
              <div
                key={`bottom-${flipState.flipId}`}
                onAnimationEnd={handleBottomFlapAnimationEnd}
                className={`animate-flap-bottom absolute inset-x-0 bottom-0 h-1/2 overflow-hidden ${bottomRadiusClass} bg-gradient-to-b from-[#F3F1EC] to-[#EBE8E1] dark:from-[#16181E] dark:to-[#121418] border-t border-black/10 dark:border-white/10 z-30`}
              >
                <div
                  className={`absolute -top-full left-0 w-full h-[200%] flex items-center justify-center ${digitFontClass}`}
                >
                  {flipState.current}
                </div>
                <div className="animate-flap-bottom-shade pointer-events-none absolute inset-0 bg-black" />
                <div className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-black/[0.08] dark:from-black/40 to-transparent" />
              </div>
            )}

            {/* Left & Right mechanical hinge pins */}
            <div className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 w-[3px] sm:w-[5px] h-3 sm:h-5 rounded-r-sm bg-[#C5C1B8] dark:bg-[#2F343F] z-50" />
            <div className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 w-[3px] sm:w-[5px] h-3 sm:h-5 rounded-l-sm bg-[#C5C1B8] dark:bg-[#2F343F] z-50" />
          </div>
        </div>
      </div>
    );
  }
);

FlipDigitCard.displayName = 'FlipDigitCard';

interface FlipClockProps {
  remainingSeconds: number;
  durationSeconds: number;
  status: TimerStatus;
  focusMode?: boolean;
  onEditDuration?: () => void;
}

function pad2(n: number): [string, string] {
  const s = String(Math.max(0, Math.min(99, n))).padStart(2, '0');
  return [s[0], s[1]];
}

const ColonSeparator: React.FC<{ paused: boolean; compact: boolean }> = ({
  paused,
  compact,
}) => {
  const dotSize = compact
    ? 'w-1.5 h-1.5 sm:w-2.5 sm:h-2.5'
    : 'w-2 h-2 sm:w-3 sm:h-3';

  return (
    <div
      className={`flex flex-col items-center justify-center ${
        compact ? 'gap-2 sm:gap-4 px-0.5 sm:px-1.5' : 'gap-3 sm:gap-5 px-1 sm:px-2.5'
      } transition-opacity duration-300 ${
        paused ? 'animate-paused-breathe' : 'opacity-85'
      }`}
      aria-hidden="true"
    >
      <span className={`${dotSize} rounded-full bg-[#6B6D72] dark:bg-[#7A808D]`} />
      <span className={`${dotSize} rounded-full bg-[#6B6D72] dark:bg-[#7A808D]`} />
    </div>
  );
};

export const FlipClock: React.FC<FlipClockProps> = ({
  remainingSeconds,
  durationSeconds,
  status,
  focusMode = false,
  onEditDuration,
}) => {
  const hours = Math.floor(remainingSeconds / 3600);
  const minutes = Math.floor((remainingSeconds % 3600) / 60);
  const seconds = remainingSeconds % 60;

  const showHours = hours > 0 || durationSeconds >= 3600;

  const [h1, h2] = pad2(hours);
  const [m1, m2] = pad2(minutes);
  const [s1, s2] = pad2(seconds);

  const isPaused = status === 'paused';
  const canEdit = status === 'idle' || status === 'paused';

  const formattedAccessibleTime = showHours
    ? `${hours} hours, ${minutes} minutes, ${seconds} seconds remaining`
    : `${minutes} minutes, ${seconds} seconds remaining`;

  return (
    <div className="flex flex-col items-center justify-center">
      <div
        role={canEdit ? 'button' : 'timer'}
        tabIndex={canEdit ? 0 : undefined}
        onClick={canEdit ? onEditDuration : undefined}
        onKeyDown={
          canEdit && onEditDuration
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onEditDuration();
                }
              }
            : undefined
        }
        aria-label={
          canEdit
            ? `${formattedAccessibleTime}. Click to edit duration.`
            : formattedAccessibleTime
        }
        title={canEdit ? 'Click to set custom time' : undefined}
        className={`flex items-center justify-center ${
          showHours ? 'gap-1 sm:gap-3' : 'gap-1.5 sm:gap-4'
        } ${
          canEdit
            ? 'cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E05A2B] focus-visible:ring-offset-8 focus-visible:ring-offset-[#F2F1EE] dark:focus-visible:ring-offset-[#0B0C0E] rounded-3xl'
            : ''
        }`}
      >
        {showHours && (
          <>
            <div className="relative flex flex-col items-center">
              <div className="flex items-center gap-1 sm:gap-2">
                <FlipDigitCard digit={h1} compact focusMode={focusMode} paused={isPaused} />
                <FlipDigitCard digit={h2} compact focusMode={focusMode} paused={isPaused} />
              </div>
              <span className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 sm:mt-2.5 text-[10px] sm:text-xs font-medium tracking-[0.16em] text-[#7A7B80] dark:text-[#787E8B] select-none whitespace-nowrap">
                Hours
              </span>
            </div>
            <ColonSeparator paused={isPaused} compact />
          </>
        )}

        <div className="relative flex flex-col items-center">
          <div
            className={`flex items-center ${
              showHours ? 'gap-1 sm:gap-2' : 'gap-1.5 sm:gap-2.5'
            }`}
          >
            <FlipDigitCard digit={m1} compact={showHours} focusMode={focusMode} paused={isPaused} />
            <FlipDigitCard digit={m2} compact={showHours} focusMode={focusMode} paused={isPaused} />
          </div>
          <span className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 sm:mt-2.5 text-[10px] sm:text-xs font-medium tracking-[0.16em] text-[#7A7B80] dark:text-[#787E8B] select-none whitespace-nowrap">
            Minutes
          </span>
        </div>

        <ColonSeparator paused={isPaused} compact={showHours} />

        <div className="relative flex flex-col items-center">
          <div
            className={`flex items-center ${
              showHours ? 'gap-1 sm:gap-2' : 'gap-1.5 sm:gap-2.5'
            }`}
          >
            <FlipDigitCard digit={s1} compact={showHours} focusMode={focusMode} paused={isPaused} />
            <FlipDigitCard digit={s2} compact={showHours} focusMode={focusMode} paused={isPaused} />
          </div>
          <span className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 sm:mt-2.5 text-[10px] sm:text-xs font-medium tracking-[0.16em] text-[#7A7B80] dark:text-[#787E8B] select-none whitespace-nowrap">
            Seconds
          </span>
        </div>
      </div>
    </div>
  );
};
