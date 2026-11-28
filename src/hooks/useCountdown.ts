import { useCallback, useEffect, useRef, useState } from 'react';

export type TimerStatus = 'idle' | 'running' | 'paused' | 'completed';

interface PersistedTimerState {
  durationSeconds: number;
  remainingMs: number;
  endTime: number | null;
  status: TimerStatus;
}

const STORAGE_KEY = 'cadence_timer_state_v1';
const DEFAULT_DURATION_SECONDS = 25 * 60; // 25 minutes classic Pomodoro default

function loadInitialState(): PersistedTimerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedTimerState>;
      const duration =
        typeof parsed.durationSeconds === 'number' && parsed.durationSeconds > 0
          ? Math.min(parsed.durationSeconds, 99 * 3600 + 59 * 60 + 59)
          : DEFAULT_DURATION_SECONDS;

      if (parsed.status === 'running' && typeof parsed.endTime === 'number') {
        const left = parsed.endTime - Date.now();
        if (left > 0) {
          return {
            durationSeconds: duration,
            remainingMs: left,
            endTime: parsed.endTime,
            status: 'running',
          };
        }
        return {
          durationSeconds: duration,
          remainingMs: 0,
          endTime: null,
          status: 'completed',
        };
      }

      if (parsed.status === 'paused' && typeof parsed.remainingMs === 'number') {
        return {
          durationSeconds: duration,
          remainingMs: Math.max(1000, parsed.remainingMs),
          endTime: null,
          status: 'paused',
        };
      }

      return {
        durationSeconds: duration,
        remainingMs: duration * 1000,
        endTime: null,
        status: 'idle',
      };
    }
  } catch {
    // Ignore storage read errors
  }

  return {
    durationSeconds: DEFAULT_DURATION_SECONDS,
    remainingMs: DEFAULT_DURATION_SECONDS * 1000,
    endTime: null,
    status: 'idle',
  };
}

function saveState(state: PersistedTimerState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage write errors
  }
}

export function useCountdown(onComplete?: () => void) {
  const initialRef = useRef<PersistedTimerState | null>(null);
  if (!initialRef.current) {
    initialRef.current = loadInitialState();
  }

  const [durationSeconds, setDurationSeconds] = useState<number>(
    initialRef.current.durationSeconds
  );
  const [status, setStatus] = useState<TimerStatus>(initialRef.current.status);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    Math.ceil(initialRef.current!.remainingMs / 1000)
  );

  const endTimeRef = useRef<number | null>(initialRef.current.endTime);
  const pausedRemainingMsRef = useRef<number>(initialRef.current.remainingMs);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const syncFromClock = useCallback(() => {
    if (status !== 'running' || endTimeRef.current === null) return;

    const now = Date.now();
    const msLeft = endTimeRef.current - now;

    if (msLeft <= 0) {
      endTimeRef.current = null;
      pausedRemainingMsRef.current = 0;
      setRemainingSeconds(0);
      setStatus('completed');
      saveState({
        durationSeconds,
        remainingMs: 0,
        endTime: null,
        status: 'completed',
      });
      onCompleteRef.current?.();
      return;
    }

    const nextSec = Math.ceil(msLeft / 1000);
    setRemainingSeconds((prev) => (prev !== nextSec ? nextSec : prev));
  }, [status, durationSeconds]);

  // Exact boundary-aligned scheduler + visibilitychange / focus recovery
  useEffect(() => {
    if (status !== 'running') return;

    let timerId: number | null = null;
    let cancelled = false;

    const scheduleNextTick = () => {
      if (cancelled || endTimeRef.current === null) return;
      const now = Date.now();
      const msLeft = endTimeRef.current - now;

      if (msLeft <= 0) {
        syncFromClock();
        return;
      }

      const nextSec = Math.ceil(msLeft / 1000);
      setRemainingSeconds((prev) => (prev !== nextSec ? nextSec : prev));

      // Schedule right after the next whole-second boundary
      const msUntilNextBoundary = msLeft % 1000 === 0 ? 1000 : msLeft % 1000;
      timerId = window.setTimeout(scheduleNextTick, msUntilNextBoundary + 12);
    };

    scheduleNextTick();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        if (timerId !== null) window.clearTimeout(timerId);
        syncFromClock();
        scheduleNextTick();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [status, syncFromClock]);

  const start = useCallback(() => {
    const baseMs =
      status === 'paused' && pausedRemainingMsRef.current > 0
        ? pausedRemainingMsRef.current
        : durationSeconds * 1000;

    if (baseMs <= 0) return;

    const targetEnd = Date.now() + baseMs;
    endTimeRef.current = targetEnd;
    pausedRemainingMsRef.current = baseMs;
    setRemainingSeconds(Math.ceil(baseMs / 1000));
    setStatus('running');
    saveState({
      durationSeconds,
      remainingMs: baseMs,
      endTime: targetEnd,
      status: 'running',
    });
  }, [durationSeconds, status]);

  const pause = useCallback(() => {
    if (status !== 'running' || endTimeRef.current === null) return;
    const msLeft = Math.max(0, endTimeRef.current - Date.now());
    endTimeRef.current = null;
    pausedRemainingMsRef.current = msLeft;
    const secs = Math.ceil(msLeft / 1000);
    setRemainingSeconds(secs);
    setStatus('paused');
    saveState({
      durationSeconds,
      remainingMs: msLeft,
      endTime: null,
      status: 'paused',
    });
  }, [durationSeconds, status]);

  const resume = useCallback(() => {
    if (status !== 'paused') return;
    start();
  }, [status, start]);

  const reset = useCallback(() => {
    endTimeRef.current = null;
    const fullMs = durationSeconds * 1000;
    pausedRemainingMsRef.current = fullMs;
    setRemainingSeconds(durationSeconds);
    setStatus('idle');
    saveState({
      durationSeconds,
      remainingMs: fullMs,
      endTime: null,
      status: 'idle',
    });
  }, [durationSeconds]);

  const setDuration = useCallback((newSeconds: number, autoStart = false) => {
    const clamped = Math.max(1, Math.min(newSeconds, 99 * 3600 + 59 * 60 + 59));
    const fullMs = clamped * 1000;
    setDurationSeconds(clamped);
    setRemainingSeconds(clamped);
    pausedRemainingMsRef.current = fullMs;

    if (autoStart) {
      const targetEnd = Date.now() + fullMs;
      endTimeRef.current = targetEnd;
      setStatus('running');
      saveState({
        durationSeconds: clamped,
        remainingMs: fullMs,
        endTime: targetEnd,
        status: 'running',
      });
    } else {
      endTimeRef.current = null;
      setStatus('idle');
      saveState({
        durationSeconds: clamped,
        remainingMs: fullMs,
        endTime: null,
        status: 'idle',
      });
    }
  }, []);

  const dismissCompleted = useCallback(() => {
    reset();
  }, [reset]);

  const progress =
    durationSeconds > 0
      ? Math.min(1, Math.max(0, (durationSeconds - remainingSeconds) / durationSeconds))
      : 0;

  return {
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
  };
}
