import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Bell,
  Briefcase,
  Eye,
  Heart,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Smile,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import kidsLandscapeBg from './assets/images/kids_theme_landscape_1795968692032.jpg';
import kidsPortraitBg from './assets/images/kids_theme_portrait_1795968692031.jpg';
import { CustomDurationModal } from './components/CustomDurationModal';
import { FlipClock, VisualStyle } from './components/FlipClock';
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

const QUICK_START_MINUTES = [2, 20] as const;
const PRESET_MINUTES = [1, 5, 10, 15, 20, 25, 30, 60] as const;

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

  const [visualStyle, setVisualStyle] = useState<VisualStyle>(() => {
    try {
      const saved = localStorage.getItem('cadence_visual_style_v1');
      if (saved === 'kids' || saved === 'pro') return saved;
    } catch {
      // ignore
    }
    return 'pro';
  });

  const [kidsBgError, setKidsBgError] = useState(false);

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

  const isKids = visualStyle === 'kids';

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

  // Reset image error flag when switching orientation or style
  useEffect(() => {
    setKidsBgError(false);
  }, [effectiveOrientation, visualStyle]);

  // Sync Tailwind dark class + theme-color meta tag
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark' && visualStyle === 'pro') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('cadence_theme_v1', theme);
      localStorage.setItem('cadence_visual_style_v1', visualStyle);
    } catch {
      // ignore
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        visualStyle === 'kids' ? '#9FD9FF' : theme === 'dark' ? '#0B0C0E' : '#F2F1EE'
      );
    }
  }, [theme, visualStyle]);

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

  const handleToggleVisualStyle = useCallback(() => {
    setVisualStyle((prev) => (prev === 'pro' ? 'kids' : 'pro'));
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

  const handleQuickStart = useCallback(
    (minutes: number) => {
      stopCompletionAlarm();
      unlockAudioContext();
      requestWakeLock();
      setDuration(minutes * 60, true);
    },
    [requestWakeLock, setDuration]
  );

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
        if (visualStyle === 'pro') {
          e.preventDefault();
          setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
        }
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        handleToggleSound();
      } else if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        handleToggleTick();
      } else if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        handleToggleVisualStyle();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isCustomOpen,
    status,
    controlsHidden,
    visualStyle,
    pause,
    reset,
    handleDismiss,
    handleStartOrResume,
    toggleControlsHidden,
    toggleFullscreenLandscape,
    handleToggleSound,
    handleToggleTick,
    handleToggleVisualStyle,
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

  const kidsBackdropSrc =
    effectiveOrientation === 'portrait' ? kidsPortraitBg : kidsLandscapeBg;

  const topButtonClass = isKids
    ? 'min-h-[44px] min-w-[44px] px-2.5 rounded-full flex items-center justify-center gap-1.5 text-xs font-semibold text-[#4B1C78] bg-white/75 hover:bg-white/95 border border-white/90 shadow-sm backdrop-blur-md transition whitespace-nowrap'
    : 'min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium text-[#55575D] dark:text-[#9CA3AF] hover:text-[#18191C] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition whitespace-nowrap';

  return (
    <div
      className={`relative h-dvh w-screen overflow-hidden transition-colors duration-300 ${
        isKids
          ? 'bg-gradient-to-b from-[#9CD9FF] via-[#A9E9F8] to-[#D2B9FA]'
          : 'bg-[#F2F1EE] dark:bg-[#0B0C0E]'
      }`}
    >
      <div
        style={stageTransformStyle}
        onClick={() => {
          if (controlsHidden) {
            setControlsHidden(false);
          }
        }}
        className={`clock-stage relative ${
          needsCssRotation ? '' : 'h-full w-full'
        } overflow-hidden transition-colors duration-300 ${
          isKids
            ? 'font-kids bg-gradient-to-b from-[#9CD9FF] via-[#A9E9F8] to-[#D2B9FA] text-[#4B1C78]'
            : 'bg-[#F2F1EE] text-[#18191C] dark:bg-[#0B0C0E] dark:text-[#F3F4F6]'
        } ${controlsHidden ? 'cursor-pointer' : ''}`}
      >
        {/* KIDS STORYBOOK ILLUSTRATED BACKDROP */}
        {isKids ? (
          <>
            {!kidsBgError && (
              <img
                src={kidsBackdropSrc}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                onError={() => setKidsBgError(true)}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
              />
            )}
            <div
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.22)_0%,transparent_68%)]"
              aria-hidden="true"
            />
          </>
        ) : (
          /* Subtle Ambient Hardware Vignette (Pro Mode) */
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.5)_0%,transparent_70%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.03)_0%,transparent_65%)]"
            aria-hidden="true"
          />
        )}

        {/* TOP BAR (pinned to top edge so main clock remains at exact geometric center) */}
        <header
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-0 inset-x-0 z-20 flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-8 ${
            isCompactLandscape ? 'pt-2 pb-1' : 'pt-3 sm:pt-5 pb-2'
          } transition-all duration-300 ${
            controlsHidden
              ? 'opacity-0 -translate-y-3 pointer-events-none'
              : 'opacity-100 translate-y-0'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`text-base sm:text-lg font-semibold tracking-tight whitespace-nowrap shrink-0 ${
                isKids
                  ? 'px-3.5 py-1.5 rounded-full bg-white/75 border border-white/90 text-[#4B1C78] shadow-sm backdrop-blur-md'
                  : ''
              }`}
            >
              Cadence
            </span>
            {!isOnline && (
              <span
                className={`text-xs whitespace-nowrap shrink-0 ${
                  isKids
                    ? 'px-2.5 py-1 rounded-full bg-white/75 text-[#5C2A8E] font-medium'
                    : 'text-[#6B6D72] dark:text-[#8B919E]'
                }`}
              >
                · Offline
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <PWAInstallButton />

            {/* Professional <-> Kids Theme Switcher */}
            <button
              type="button"
              onClick={handleToggleVisualStyle}
              aria-label={
                isKids ? 'Switch to Professional theme' : 'Switch to Kids theme'
              }
              title={
                isKids ? 'Switch to Pro theme (V)' : 'Switch to Kids theme (V)'
              }
              className={
                isKids
                  ? 'min-h-[44px] min-w-[44px] px-3 rounded-full flex items-center justify-center gap-1.5 text-xs font-semibold bg-gradient-to-b from-[#9E60FA] to-[#7230D8] text-white border-2 border-white shadow-sm hover:brightness-105 transition whitespace-nowrap'
                  : 'min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium text-[#55575D] dark:text-[#9CA3AF] hover:text-[#18191C] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition whitespace-nowrap'
              }
            >
              {isKids ? (
                <>
                  <Briefcase className="w-4 h-4" />
                  <span className="hidden sm:inline">Pro Theme</span>
                </>
              ) : (
                <>
                  <Smile className="w-4 h-4" />
                  <span className="hidden sm:inline">Kids Theme</span>
                </>
              )}
            </button>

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
              className={
                isKids
                  ? topButtonClass
                  : `min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium transition whitespace-nowrap ${
                      isFullLandscapeActive
                        ? 'bg-black/8 dark:bg-white/12 text-[#18191C] dark:text-white'
                        : 'text-[#55575D] dark:text-[#9CA3AF] hover:text-[#18191C] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10'
                    }`
              }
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
              className={
                isKids
                  ? `${topButtonClass} ${tickEnabled ? '' : 'opacity-65'}`
                  : `min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium transition whitespace-nowrap ${
                      tickEnabled
                        ? 'text-[#18191C] dark:text-[#F3F4F6] hover:bg-black/5 dark:hover:bg-white/10'
                        : 'text-[#8B8D94] dark:text-[#636873] hover:text-[#18191C] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10'
                    }`
              }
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
              className={
                isKids
                  ? `${topButtonClass} ${soundEnabled ? '' : 'opacity-65'}`
                  : topButtonClass
              }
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

            {!isKids && (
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
            )}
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
            {/* Fluffy Cloud Title Plaque above the clock in Kids Mode (non-compact & UI visible) */}
            {isKids && !controlsHidden && !isCompactLandscape && (
              <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-3 sm:mb-4 flex flex-col items-center">
                <div className="px-5 sm:px-7 py-2 sm:py-2.5 rounded-[999px] bg-[#FFF8F2]/95 border-2 border-dashed border-[#F2C3DA] shadow-[0_8px_24px_rgba(92,38,148,0.16)] flex items-center gap-2 whitespace-nowrap">
                  <span className="font-kids text-base sm:text-xl font-bold tracking-tight text-[#5B218F]">
                    My Flip Timer
                  </span>
                  <Heart className="w-4 h-4 text-[#FF6B9E] fill-[#FF6B9E] shrink-0" aria-hidden="true" />
                </div>
              </div>
            )}

            <FlipClock
              remainingSeconds={remainingSeconds}
              durationSeconds={durationSeconds}
              status={status}
              focusMode={controlsHidden}
              visualStyle={visualStyle}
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
                isKids
                  ? isCompactLandscape
                    ? 'mt-2.5'
                    : 'mt-4 sm:mt-5'
                  : isCompactLandscape
                  ? 'mt-7'
                  : 'mt-9 sm:mt-11'
              } w-[min(78cqw,480px)] max-w-full px-2 transition-opacity duration-300 ${
                controlsHidden && status === 'running' ? 'opacity-35' : 'opacity-100'
              }`}
            >
              <div
                className={`${
                  isKids
                    ? 'h-2 rounded-full bg-white/75 border border-white/90 shadow-inner'
                    : 'h-[2px] rounded-full bg-black/8 dark:bg-white/8'
                } w-full overflow-hidden`}
              >
                <div
                  className={`h-full w-full origin-left transition-transform duration-700 ease-linear ${
                    isKids
                      ? 'bg-gradient-to-r from-[#FF75B5] via-[#B45BFF] to-[#7432D6]'
                      : 'bg-[#E05A2B]'
                  } ${status === 'paused' ? 'animate-paused-bar' : ''}`}
                  style={{
                    transform: `scaleX(${progress})`,
                  }}
                />
              </div>

              {!controlsHidden && (
                <div
                  className={`mt-1.5 sm:mt-2 flex items-center justify-center gap-2 select-none whitespace-nowrap ${
                    isKids
                      ? 'font-kids text-xs sm:text-sm font-semibold text-[#4B1C78] [text-shadow:0_1px_6px_rgba(255,255,255,0.95)]'
                      : 'text-[11px] sm:text-xs text-[#6B6D72] dark:text-[#7E8594]'
                  }`}
                >
                  {isKids ? (
                    <>
                      <span>
                        {status === 'paused'
                          ? 'Paused — ready when you are!'
                          : status === 'running'
                          ? "You've got this!"
                          : `Set for ${formatDurationLabel(durationSeconds)}`}
                      </span>
                      {status === 'running' && wakeLockActive && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Screen kept on</span>
                        </>
                      )}
                    </>
                  ) : (
                    <>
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
              : 'flex-col items-center gap-3 sm:gap-3.5 px-4 sm:px-8 pb-5 sm:pb-7 pt-2'
          } transition-all duration-300 ${
            controlsHidden
              ? 'opacity-0 translate-y-4 pointer-events-none'
              : 'opacity-100 translate-y-0'
          }`}
        >
          {/* Primary Transport Controls */}
          {isKids ? (
            <div
              className={`flex items-center justify-center gap-3 sm:gap-4 ${
                isCompactLandscape ? 'shrink-0' : ''
              }`}
            >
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
                  isCompactLandscape ? 'w-11 h-11' : 'w-12 h-12 sm:w-14 sm:h-14'
                } rounded-full bg-gradient-to-b from-[#9E60FA] to-[#6E2CD6] border-2 border-white text-white shadow-[0_8px_18px_-4px_rgba(92,38,162,0.5)] flex items-center justify-center hover:brightness-105 disabled:opacity-45 disabled:cursor-not-allowed active:scale-95 transition shrink-0`}
              >
                <RotateCcw className="w-5 h-5" />
              </button>

              {status === 'running' ? (
                <button
                  type="button"
                  onClick={pause}
                  className={`${
                    isCompactLandscape
                      ? 'min-h-[44px] px-6 py-2 text-sm'
                      : 'min-h-[52px] sm:min-h-[56px] px-9 sm:px-11 py-3 text-base sm:text-lg'
                  } rounded-full bg-gradient-to-b from-[#FF75B5] to-[#D9468F] border-2 border-white text-white font-kids font-bold flex items-center justify-center gap-2.5 shadow-[0_10px_24px_-6px_rgba(190,40,120,0.55)] hover:brightness-105 active:scale-[0.97] transition whitespace-nowrap`}
                >
                  <Pause className="w-5 h-5 fill-current" />
                  <span>Pause</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartOrResume}
                  className={`${
                    isCompactLandscape
                      ? 'min-h-[44px] px-6 py-2 text-sm'
                      : 'min-h-[52px] sm:min-h-[56px] px-9 sm:px-11 py-3 text-base sm:text-lg'
                  } rounded-full bg-gradient-to-b from-[#9E60FA] to-[#6E2CD6] border-2 border-white text-white font-kids font-bold flex items-center justify-center gap-2.5 shadow-[0_10px_24px_-6px_rgba(92,38,162,0.55)] hover:brightness-105 active:scale-[0.97] transition whitespace-nowrap`}
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>{status === 'paused' ? 'Resume' : 'Start'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsCustomOpen(true)}
                aria-label="Set custom duration"
                title="Custom duration"
                className={`${
                  isCompactLandscape ? 'w-11 h-11' : 'w-12 h-12 sm:w-14 sm:h-14'
                } rounded-full bg-gradient-to-b from-[#9E60FA] to-[#6E2CD6] border-2 border-white text-white shadow-[0_8px_18px_-4px_rgba(92,38,162,0.5)] flex items-center justify-center hover:brightness-105 active:scale-95 transition shrink-0`}
              >
                <Settings className="w-5 h-5" />
              </button>
            </div>
          ) : (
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
          )}

          {/* Quick Start (2m, 20m) & Quick Presets Strip */}
          <div
            className={`${
              isCompactLandscape
                ? 'min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5'
                : 'w-full max-w-3xl flex items-center sm:justify-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-0.5 px-1'
            }`}
            role="group"
            aria-label="Quick start and duration presets"
          >
            {QUICK_START_MINUTES.map((mins) => {
              const isQuickRunning =
                status === 'running' && durationSeconds === mins * 60;
              return (
                <button
                  key={`quick-${mins}`}
                  type="button"
                  onClick={() => handleQuickStart(mins)}
                  aria-label={`Quick start ${mins} minute timer`}
                  title={`Quick start ${mins} min`}
                  className={`min-h-[44px] ${
                    isCompactLandscape ? 'px-3 text-xs' : 'px-3.5 sm:px-4 text-xs sm:text-sm'
                  } font-semibold tabular-nums flex items-center justify-center gap-1.5 active:scale-[0.97] transition whitespace-nowrap shrink-0 ${
                    isKids
                      ? 'rounded-full font-kids bg-gradient-to-b from-[#FF85BE] to-[#E24E97] text-white border-2 border-white shadow-sm hover:brightness-105'
                      : isQuickRunning
                      ? 'rounded-xl bg-[#E05A2B] text-white border border-[#E05A2B] shadow-sm'
                      : 'rounded-xl border border-[#E05A2B]/35 bg-[#E05A2B]/12 text-[#C94D22] dark:text-[#FF8559] hover:bg-[#E05A2B] hover:text-white dark:hover:text-white'
                  }`}
                >
                  <Play className="w-3 h-3 fill-current shrink-0" />
                  <span>{mins}m</span>
                </button>
              );
            })}

            <div
              className={`h-5 w-px mx-0.5 shrink-0 ${
                isKids ? 'bg-[#5B218F]/20' : 'bg-black/12 dark:bg-white/15'
              }`}
              aria-hidden="true"
            />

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
                  } font-medium tabular-nums transition whitespace-nowrap shrink-0 ${
                    isKids
                      ? isSelected
                        ? 'rounded-full font-kids font-semibold bg-gradient-to-b from-[#9E60FA] to-[#7230D8] text-white border-2 border-white shadow-md'
                        : 'rounded-full font-kids font-semibold bg-white/80 text-[#522082] border border-white/95 hover:bg-white shadow-sm backdrop-blur-sm'
                      : isSelected
                      ? 'rounded-xl bg-[#18191C] text-white dark:bg-[#F3F4F6] dark:text-[#0B0C0E] shadow-sm'
                      : 'rounded-xl text-[#52545A] dark:text-[#9CA3AF] bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] hover:text-[#18191C] dark:hover:text-white'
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
              className={`px-4 py-2 rounded-xl backdrop-blur-md text-xs font-medium flex items-center gap-2 transition-opacity duration-500 ${
                isKids
                  ? 'bg-[#4B1C78]/85 text-white border border-white/30'
                  : 'bg-black/75 dark:bg-white/12 text-white'
              } ${showFocusHint ? 'opacity-100' : 'opacity-0'}`}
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
            className={`absolute inset-0 z-40 flex items-center justify-center backdrop-blur-sm p-4 ${
              isKids ? 'bg-[#3C1B66]/45' : 'bg-black/55'
            }`}
          >
            <div
              className={`w-full max-w-sm rounded-3xl p-6 sm:p-7 shadow-2xl text-center ${
                isKids
                  ? 'font-kids bg-gradient-to-b from-[#FFF9FE] to-[#F7E3FF] border-2 border-white'
                  : 'bg-[#F8F7F4] dark:bg-[#15171C] border border-[#E05A2B]/40'
              }`}
            >
              <div
                className={`mx-auto mb-4 w-12 h-12 rounded-2xl flex items-center justify-center ${
                  isKids
                    ? 'bg-[#9E60FA]/15 text-[#7432D6]'
                    : 'bg-[#E05A2B]/12 text-[#E05A2B]'
                }`}
              >
                <Bell className="w-6 h-6" />
              </div>
              <h2
                id="timer-complete-title"
                className={`text-xl font-semibold tracking-tight ${
                  isKids ? 'text-[#4B1C78]' : 'text-[#18191C] dark:text-white'
                }`}
              >
                {isKids ? "Yay! Time's up!" : "Time's up"}
              </h2>
              <p
                className={`mt-1.5 text-sm ${
                  isKids ? 'text-[#6A38A0]' : 'text-[#5E6066] dark:text-[#9CA3AF]'
                }`}
              >
                Your {formatDurationLabel(durationSeconds)} countdown has finished.
              </p>
              <div className="mt-6 flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleDismiss}
                  className={`flex-1 min-h-[48px] px-4 text-sm font-semibold transition whitespace-nowrap ${
                    isKids
                      ? 'rounded-full border-2 border-[#D7A9F4] bg-white text-[#5B2296] hover:bg-[#FAF0FF]'
                      : 'rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#1E2128] hover:bg-black/[0.03] dark:hover:bg-white/[0.07]'
                  }`}
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  onClick={handleRestartFromComplete}
                  className={`flex-1 min-h-[48px] px-4 text-white text-sm font-semibold flex items-center justify-center gap-2 transition whitespace-nowrap ${
                    isKids
                      ? 'rounded-full bg-gradient-to-b from-[#9E60FA] to-[#7230D8] border-2 border-white shadow-md hover:brightness-105'
                      : 'rounded-xl bg-[#E05A2B] hover:bg-[#C94D22]'
                  }`}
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
          visualStyle={visualStyle}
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
