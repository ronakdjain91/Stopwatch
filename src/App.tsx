import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Bell,
  Eye,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CustomDurationModal } from './components/CustomDurationModal';
import { FlipClock } from './components/FlipClock';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useCountdown } from './hooks/useCountdown';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useWakeLock } from './hooks/useWakeLock';
import {
  cancelPendingFlipTicks,
  playChimePhrase,
  playFlipTick,
  playTickPreview,
  startCompletionAlarm,
  stopCompletionAlarm,
  unlockAudioContext,
} from './utils/sound';

const PRESET_MINUTES = [1, 5, 10, 15, 25, 30, 60] as const;

type ThemeMode = 'dark' | 'light';
type OrientationMode = 'auto' | 'landscape' | 'portrait';

function formatClockTitle(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

function formatDurationLabel(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  if (s > 0 || parts.length === 0) parts.push(`${s}s`);
  return parts.join(' ');
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('cadence_theme_v1');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    return 'dark';
  });

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('cadence_sound_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [tickEnabled, setTickEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('cadence_tick_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [orientationPref, setOrientationPref] = useState<OrientationMode>('auto');
  const [viewportDims, setViewportDims] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1024,
    h: typeof window !== 'undefined' ? window.innerHeight : 768,
  }));

  const [controlsHidden, setControlsHidden] = useState(false);
  const [showFocusHint, setShowFocusHint] = useState(false);
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const focusHintTimeoutRef = useRef<number | null>(null);

  const handleTimerComplete = useCallback(() => {
    setControlsHidden(false);
    if (soundEnabledRef.current) {
      startCompletionAlarm();
    }
  }, []);

  const {
    durationSeconds,
    remainingSeconds,
    status,
    progress,
    start,
    pause,
    resume,
    reset,
    setDuration,
    dismissCompleted,
  } = useCountdown(handleTimerComplete);

  const isOnline = useOnlineStatus();
  const { isActive: wakeLockActive, requestNow: requestWakeLock } = useWakeLock(
    status === 'running'
  );

  // Track viewport size & hardware orientation changes
  useEffect(() => {
    const updateDims = () => {
      setViewportDims({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', updateDims);
    window.addEventListener('orientationchange', updateDims);
    return () => {
      window.removeEventListener('resize', updateDims);
      window.removeEventListener('orientationchange', updateDims);
    };
  }, []);

  const viewportOrientation: 'landscape' | 'portrait' =
    viewportDims.w >= viewportDims.h ? 'landscape' : 'portrait';
  const effectiveOrientation: 'landscape' | 'portrait' =
    orientationPref === 'auto' ? viewportOrientation : orientationPref;
  const needsCssRotation =
    orientationPref !== 'auto' && orientationPref !== viewportOrientation;

  const logicalHeight = needsCssRotation ? viewportDims.w : viewportDims.h;
  const isCompactLandscape = effectiveOrientation === 'landscape' && logicalHeight <= 540;

  // Sync Tailwind dark class + theme-color meta tag
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('cadence_theme_v1', theme);
    } catch {
      // ignore
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#0B0C0E' : '#F2F1EE');
    }
  }, [theme]);

  // Persist sound preference & stop alarm if muted mid-ring
  useEffect(() => {
    try {
      localStorage.setItem('cadence_sound_v1', String(soundEnabled));
    } catch {
      // ignore
    }
    if (!soundEnabled) {
      stopCompletionAlarm();
    }
  }, [soundEnabled]);

  // Persist tick preference & cancel pending ticks when disabled
  useEffect(() => {
    try {
      localStorage.setItem('cadence_tick_v1', String(tickEnabled));
    } catch {
      // ignore
    }
    if (!tickEnabled) {
      cancelPendingFlipTicks();
    }
  }, [tickEnabled]);

  // Sync mechanical flip tick sound with every live second decrement while running
  const prevTickStateRef = useRef<{ status: string; remaining: number }>({
    status,
    remaining: remainingSeconds,
  });

  useEffect(() => {
    const prev = prevTickStateRef.current;
    prevTickStateRef.current = { status, remaining: remainingSeconds };

    if (status !== 'running' || !tickEnabled) {
      if (status !== 'running') {
        cancelPendingFlipTicks();
      }
      return;
    }

    if (prev.status === 'running' && remainingSeconds < prev.remaining) {
      const prevSec = prev.remaining % 60;
      const isMinuteRollover = prevSec === 0 || remainingSeconds % 60 === 59;
      playFlipTick(isMinuteRollover);
    }
  }, [status, remainingSeconds, tickEnabled]);

  // Sync document title with live countdown
  useEffect(() => {
    if (status === 'completed') {
      document.title = "Time's up — Cadence";
    } else if (status === 'running' || status === 'paused') {
      document.title = `${formatClockTitle(remainingSeconds)} — Cadence`;
    } else {
      document.title = 'Cadence — Flip Clock Timer';
    }
  }, [status, remainingSeconds]);

  // Stop alarm sound if status leaves completed
  useEffect(() => {
    if (status !== 'completed') {
      stopCompletionAlarm();
    }
  }, [status]);

  // Listen for browser fullscreen state and reset forced landscape + hidden UI if user presses Esc
  useEffect(() => {
    const onFsChange = () => {
      const fsActive = Boolean(document.fullscreenElement);
      setIsFullscreen(fsActive);
      if (!fsActive) {
        setOrientationPref('auto');
        setControlsHidden(false);
        setShowFocusHint(false);
        try {
          const orientationApi = window.screen?.orientation as
            | (ScreenOrientation & { unlock?: () => void })
            | undefined;
          orientationApi?.unlock?.();
        } catch {
          // Ignore unlock errors
        }
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const isFullLandscapeActive = isFullscreen || orientationPref === 'landscape';

  const toggleFullscreenLandscape = useCallback(async () => {
    const orientationApi = window.screen?.orientation as
      | (ScreenOrientation & {
          lock?: (orientation: string) => Promise<void>;
          unlock?: () => void;
        })
      | undefined;

    if (isFullLandscapeActive) {
      setOrientationPref('auto');
      setControlsHidden(false);
      setShowFocusHint(false);
      if (focusHintTimeoutRef.current !== null) {
        window.clearTimeout(focusHintTimeoutRef.current);
      }
      try {
        orientationApi?.unlock?.();
      } catch {
        // Ignore unlock errors
      }
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore exit fullscreen errors
      }
      return;
    }

    try {
      if (document.fullscreenEnabled && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Continue to landscape + hidden UI mode even if fullscreen is blocked
    }

    setOrientationPref('landscape');
    setControlsHidden(true);
    if (focusHintTimeoutRef.current !== null) {
      window.clearTimeout(focusHintTimeoutRef.current);
    }
    setShowFocusHint(true);
    focusHintTimeoutRef.current = window.setTimeout(() => {
      setShowFocusHint(false);
    }, 2600);

    try {
      if (orientationApi && typeof orientationApi.lock === 'function') {
        await orientationApi.lock('landscape');
      }
    } catch {
      // Falls back seamlessly to CSS 90deg landscape stage rotation on portrait devices
    }
  }, [isFullLandscapeActive]);

  const toggleControlsHidden = useCallback(() => {
    setControlsHidden((prev) => {
      const next = !prev;
      if (focusHintTimeoutRef.current !== null) {
        window.clearTimeout(focusHintTimeoutRef.current);
      }
      if (next) {
        setShowFocusHint(true);
        focusHintTimeoutRef.current = window.setTimeout(() => {
          setShowFocusHint(false);
        }, 2600);
      } else {
        setShowFocusHint(false);
      }
      return next;
    });
  }, []);

  const handleStartOrResume = useCallback(() => {
    unlockAudioContext();
    requestWakeLock();
    if (status === 'paused') {
      resume();
    } else {
      start();
    }
  }, [status, resume, start, requestWakeLock]);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) {
        unlockAudioContext();
        playChimePhrase();
      } else {
        stopCompletionAlarm();
      }
      return next;
    });
  }, []);

  const handleToggleTick = useCallback(() => {
    setTickEnabled((prev) => {
      const next = !prev;
      if (next) {
        unlockAudioContext();
        playTickPreview();
      } else {
        cancelPendingFlipTicks();
      }
      return next;
    });
  }, []);

  const handleDismiss = useCallback(() => {
    stopCompletionAlarm();
    dismissCompleted();
  }, [dismissCompleted]);

  const handleRestartFromComplete = useCallback(() => {
    stopCompletionAlarm();
    unlockAudioContext();
    requestWakeLock();
    setDuration(durationSeconds, true);
  }, [durationSeconds, setDuration, requestWakeLock]);

  // Keyboard shortcuts for desktop efficiency
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isCustomOpen) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (status === 'running') {
          pause();
        } else if (status === 'completed') {
          handleDismiss();
        } else {
          handleStartOrResume();
        }
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        stopCompletionAlarm();
        reset();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        toggleControlsHidden();
      } else if (e.key === 'Escape' && controlsHidden) {
        setControlsHidden(false);
      } else if (e.key === 'f' || e.key === 'F' || e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        toggleFullscreenLandscape();
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        handleToggleSound();
      } else if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        handleToggleTick();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isCustomOpen,
    status,
    controlsHidden,
    pause,
    reset,
    handleDismiss,
    handleStartOrResume,
    toggleControlsHidden,
    toggleFullscreenLandscape,
    handleToggleSound,
    handleToggleTick,
  ]);

  const stageTransformStyle: React.CSSProperties | undefined = needsCssRotation
    ? {
        width: '100dvh',
        height: '100vw',
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: `translate(-50%, -50%) rotate(${
          effectiveOrientation === 'landscape' ? '90deg' : '-90deg'
        })`,
      }
    : undefined;

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#F2F1EE] dark:bg-[#0B0C0E] transition-colors duration-300">
      <div
        style={stageTransformStyle}
        onClick={() => {
          if (controlsHidden) {
            setControlsHidden(false);
          }
        }}
        className={`clock-stage relative ${
          needsCssRotation ? '' : 'h-full w-full'
        } overflow-hidden transition-colors duration-300 bg-[#F2F1EE] text-[#18191C] dark:bg-[#0B0C0E] dark:text-[#F3F4F6] ${
          controlsHidden ? 'cursor-pointer' : ''
        }`}
      >
        {/* Subtle Ambient Hardware Vignette */}
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.5)_0%,transparent_70%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.03)_0%,transparent_65%)]"
          aria-hidden="true"
        />

        {/* TOP BAR (pinned to top edge so main clock remains at exact geometric center) */}
        <header
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-0 inset-x-0 z-20 flex items-center justify-between gap-3 px-4 sm:px-8 ${
            isCompactLandscape ? 'pt-2 pb-1' : 'pt-3 sm:pt-5 pb-2'
          } transition-all duration-300 ${
            controlsHidden
              ? 'opacity-0 -translate-y-3 pointer-events-none'
              : 'opacity-100 translate-y-0'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-base sm:text-lg font-semibold tracking-tight whitespace-nowrap shrink-0">
              Cadence
            </span>
            {!isOnline && (
              <span className="text-xs text-[#6B6D72] dark:text-[#8B919E] whitespace-nowrap shrink-0">
                · Offline
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <PWAInstallButton />

            <button
              type="button"
              onClick={toggleFullscreenLandscape}
              aria-label={
                isFullLandscapeActive
                  ? 'Exit fullscreen and landscape mode'
                  : 'Enter fullscreen, landscape, and hide UI'
              }
              title={
                isFullLandscapeActive
                  ? 'Exit fullscreen & landscape (F)'
                  : 'Fullscreen, landscape & hide UI (F)'
              }
              className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium transition whitespace-nowrap ${
                isFullLandscapeActive
                  ? 'bg-black/8 dark:bg-white/12 text-[#18191C] dark:text-white'
                  : 'text-[#55575D] dark:text-[#9CA3AF] hover:text-[#18191C] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              {isFullLandscapeActive ? (
                <>
                  <Minimize2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Exit Full</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Full &amp; Landscape</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleTick}
              aria-label={tickEnabled ? 'Mute flip ticking sound' : 'Enable flip ticking sound'}
              title={tickEnabled ? 'Flip tick on (K)' : 'Flip tick off (K)'}
              className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium transition whitespace-nowrap ${
                tickEnabled
                  ? 'text-[#18191C] dark:text-[#F3F4F6] hover:bg-black/5 dark:hover:bg-white/10'
                  : 'text-[#8B8D94] dark:text-[#636873] hover:text-[#18191C] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              <AudioLines className="w-4 h-4" />
              <span className="hidden md:inline">{tickEnabled ? 'Tick On' : 'Tick Off'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={
                soundEnabled
                  ? 'Mute completion alert sound'
                  : 'Enable completion alert sound'
              }
              title={soundEnabled ? 'Sound alert on (M)' : 'Sound alert off (M)'}
              className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium text-[#55575D] dark:text-[#9CA3AF] hover:text-[#18191C] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition whitespace-nowrap"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
              <span className="hidden md:inline">
                {soundEnabled ? 'Alarm On' : 'Muted'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={
                theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
              }
              title="Toggle theme (T)"
              className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center text-[#55575D] dark:text-[#9CA3AF] hover:text-[#18191C] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* CENTER HERO: FLIP CLOCK LOCKED AT EXACT GEOMETRIC (50%, 50%) CENTER */}
        <main className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div
            onClick={(e) => {
              if (!controlsHidden) e.stopPropagation();
            }}
            className="pointer-events-auto relative flex flex-col items-center"
          >
            <FlipClock
              remainingSeconds={remainingSeconds}
              durationSeconds={durationSeconds}
              status={status}
              focusMode={controlsHidden}
              onEditDuration={
                controlsHidden
                  ? undefined
                  : () => {
                      if (status === 'idle' || status === 'paused') {
                        setIsCustomOpen(true);
                      }
                    }
              }
            />

            {/* Progress Hairline & Quiet Status Readout anchored below the centered clock */}
            <div
              className={`absolute top-full left-1/2 -translate-x-1/2 ${
                isCompactLandscape ? 'mt-7' : 'mt-9 sm:mt-11'
              } w-[min(78cqw,480px)] max-w-full px-2 transition-opacity duration-300 ${
                controlsHidden && status === 'running' ? 'opacity-30' : 'opacity-100'
              }`}
            >
              <div className="h-[2px] w-full rounded-full bg-black/8 dark:bg-white/8 overflow-hidden">
                <div
                  className={`h-full w-full origin-left bg-[#E05A2B] transition-transform duration-700 ease-linear ${
                    status === 'paused' ? 'animate-paused-bar' : ''
                  }`}
                  style={{
                    transform: `scaleX(${progress})`,
                  }}
                />
              </div>

              {!controlsHidden && (
                <div className="mt-1.5 sm:mt-2 flex items-center justify-center gap-2 text-[11px] sm:text-xs text-[#6B6D72] dark:text-[#7E8594] select-none whitespace-nowrap">
                  <span>Set for {formatDurationLabel(durationSeconds)}</span>
                  {status === 'paused' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#D94E1F] dark:text-[#F07246] font-medium">
                        Paused
                      </span>
                    </>
                  )}
                  {status === 'running' && wakeLockActive && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Screen kept on</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </main>

        {/* BOTTOM CONTROLS DOCK (adapts to single slim row on short landscape screens) */}
        <footer
          onClick={(e) => e.stopPropagation()}
          className={`absolute bottom-0 inset-x-0 z-20 flex ${
            isCompactLandscape
              ? 'flex-row items-center justify-center gap-3 px-4 pb-2.5 pt-1'
              : 'flex-col items-center gap-3.5 sm:gap-4 px-4 sm:px-8 pb-5 sm:pb-8 pt-2'
          } transition-all duration-300 ${
            controlsHidden
              ? 'opacity-0 translate-y-4 pointer-events-none'
              : 'opacity-100 translate-y-0'
          }`}
        >
          {/* Primary Transport Controls */}
          <div
            className={`flex items-center justify-center gap-2 sm:gap-3 ${
              isCompactLandscape ? 'shrink-0' : 'w-full max-w-md'
            }`}
          >
            {status === 'running' ? (
              <button
                type="button"
                onClick={pause}
                className={`${
                  isCompactLandscape
                    ? 'min-h-[44px] px-4 py-2 rounded-xl'
                    : 'flex-1 sm:flex-none sm:min-w-[164px] min-h-[48px] px-6 py-3 rounded-2xl'
                } bg-[#18191C] text-white dark:bg-[#F3F4F6] dark:text-[#0B0C0E] font-semibold text-sm flex items-center justify-center gap-2 shadow-md hover:opacity-90 active:scale-[0.98] transition whitespace-nowrap`}
              >
                <Pause className="w-4 h-4 fill-current" />
                <span>Pause</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartOrResume}
                className={`${
                  isCompactLandscape
                    ? 'min-h-[44px] px-4 py-2 rounded-xl'
                    : 'flex-1 sm:flex-none sm:min-w-[164px] min-h-[48px] px-6 py-3 rounded-2xl'
                } bg-[#E05A2B] hover:bg-[#C94D22] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_-6px_rgba(224,90,43,0.5)] active:scale-[0.98] transition whitespace-nowrap`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{status === 'paused' ? 'Resume' : 'Start'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                stopCompletionAlarm();
                reset();
              }}
              disabled={status === 'idle' && remainingSeconds === durationSeconds}
              aria-label="Reset timer"
              title="Reset (R)"
              className={`${
                isCompactLandscape
                  ? 'min-h-[44px] px-3.5 py-2 rounded-xl'
                  : 'min-h-[48px] px-4 sm:px-5 py-3 rounded-2xl'
              } border border-black/10 dark:border-white/12 bg-white/80 dark:bg-[#16181E] hover:bg-white dark:hover:bg-[#1E2129] text-sm font-medium flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] transition whitespace-nowrap`}
            >
              <RotateCcw className="w-4 h-4" />
              <span className={isCompactLandscape ? 'hidden md:inline' : ''}>Reset</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCustomOpen(true)}
              aria-label="Set custom duration"
              title="Custom duration"
              className={`${
                isCompactLandscape
                  ? 'min-h-[44px] px-3.5 py-2 rounded-xl'
                  : 'min-h-[48px] px-4 sm:px-5 py-3 rounded-2xl'
              } border border-black/10 dark:border-white/12 bg-white/80 dark:bg-[#16181E] hover:bg-white dark:hover:bg-[#1E2129] text-sm font-medium flex items-center justify-center gap-1.5 active:scale-[0.98] transition whitespace-nowrap`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span className={isCompactLandscape ? 'hidden md:inline' : ''}>Custom</span>
            </button>
          </div>

          {/* Quick Presets Strip (1, 5, 10, 15, 25, 30, 60 min) */}
          <div
            className={`${
              isCompactLandscape
                ? 'min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5'
                : 'w-full max-w-xl flex items-center sm:justify-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-0.5 px-1'
            }`}
            role="group"
            aria-label="Quick duration presets"
          >
            {PRESET_MINUTES.map((mins) => {
              const isSelected = durationSeconds === mins * 60;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    stopCompletionAlarm();
                    setDuration(mins * 60, false);
                  }}
                  className={`min-h-[44px] ${
                    isCompactLandscape ? 'px-3 text-xs' : 'px-3.5 sm:px-4 text-xs sm:text-sm'
                  } rounded-xl font-medium tabular-nums transition whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-[#18191C] text-white dark:bg-[#F3F4F6] dark:text-[#0B0C0E] shadow-sm'
                      : 'text-[#52545A] dark:text-[#9CA3AF] bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] hover:text-[#18191C] dark:hover:text-white'
                  }`}
                >
                  {mins}m
                </button>
              );
            })}
          </div>
        </footer>

        {/* DISTRACTION-FREE FOCUS MODE HINT / REVEAL AFFORDANCE */}
        {controlsHidden && (
          <div className="pointer-events-none absolute inset-x-0 bottom-6 z-30 flex justify-center">
            <div
              className={`px-4 py-2 rounded-xl bg-black/75 dark:bg-white/12 backdrop-blur-md text-white text-xs font-medium flex items-center gap-2 transition-opacity duration-500 ${
                showFocusHint ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Tap anywhere or press H to show controls</span>
            </div>
          </div>
        )}

        {/* COMPLETION ALERT OVERLAY */}
        {status === 'completed' && (
          <div
            onClick={(e) => e.stopPropagation()}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="timer-complete-title"
            className="absolute inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
          >
            <div className="w-full max-w-sm rounded-3xl bg-[#F8F7F4] dark:bg-[#15171C] border border-[#E05A2B]/40 p-6 sm:p-7 shadow-2xl text-center">
              <div className="mx-auto mb-4 w-12 h-12 rounded-2xl bg-[#E05A2B]/12 text-[#E05A2B] flex items-center justify-center">
                <Bell className="w-6 h-6" />
              </div>
              <h2
                id="timer-complete-title"
                className="text-xl font-semibold tracking-tight text-[#18191C] dark:text-white"
              >
                Time&apos;s up
              </h2>
              <p className="mt-1.5 text-sm text-[#5E6066] dark:text-[#9CA3AF]">
                Your {formatDurationLabel(durationSeconds)} countdown has finished.
              </p>
              <div className="mt-6 flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="flex-1 min-h-[48px] px-4 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#1E2128] hover:bg-black/[0.03] dark:hover:bg-white/[0.07] text-sm font-semibold transition whitespace-nowrap"
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  onClick={handleRestartFromComplete}
                  className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#E05A2B] hover:bg-[#C94D22] text-white text-sm font-semibold flex items-center justify-center gap-2 transition whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Restart</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* CUSTOM DURATION MODAL */}
        <CustomDurationModal
          isOpen={isCustomOpen}
          initialSeconds={durationSeconds}
          onClose={() => setIsCustomOpen(false)}
          onApply={(secs, autoStart) => {
            stopCompletionAlarm();
            if (autoStart) {
              unlockAudioContext();
              requestWakeLock();
            }
            setDuration(secs, autoStart);
          }}
        />
      </div>
    </div>
  );
}
