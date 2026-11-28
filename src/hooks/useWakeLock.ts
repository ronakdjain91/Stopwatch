import { useCallback, useEffect, useRef, useState } from 'react';

export function useWakeLock(shouldKeepAwake: boolean) {
  const isNativeSupported =
    typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  const [isNativeActive, setIsNativeActive] = useState(false);
  const [isFallbackActive, setIsFallbackActive] = useState(false);

  const sentinelRef = useRef<WakeLockSentinel | null>(null);
  const fallbackVideoRef = useRef<HTMLVideoElement | null>(null);
  const fallbackStreamRef = useRef<MediaStream | null>(null);
  const fallbackIntervalRef = useRef<number | null>(null);

  const stopFallback = useCallback(() => {
    if (fallbackIntervalRef.current !== null) {
      window.clearInterval(fallbackIntervalRef.current);
      fallbackIntervalRef.current = null;
    }
    if (fallbackVideoRef.current) {
      try {
        fallbackVideoRef.current.pause();
        fallbackVideoRef.current.srcObject = null;
        fallbackVideoRef.current.remove();
      } catch {
        // Ignore cleanup errors
      }
      fallbackVideoRef.current = null;
    }
    if (fallbackStreamRef.current) {
      fallbackStreamRef.current.getTracks().forEach((track) => track.stop());
      fallbackStreamRef.current = null;
    }
    setIsFallbackActive(false);
  }, []);

  const startFallback = useCallback(async (force = false) => {
    if ((!shouldKeepAwake && !force) || fallbackVideoRef.current) return;
    if (typeof document === 'undefined') return;

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 2;
      canvas.height = 2;
      const ctx = canvas.getContext('2d');
      if (!ctx || typeof canvas.captureStream !== 'function') return;

      let toggle = false;
      const paintFrame = () => {
        toggle = !toggle;
        ctx.fillStyle = toggle ? '#010101' : '#000000';
        ctx.fillRect(0, 0, 2, 2);
      };
      paintFrame();

      const stream = canvas.captureStream(1);
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.loop = true;
      video.setAttribute('aria-hidden', 'true');
      video.style.position = 'fixed';
      video.style.width = '1px';
      video.style.height = '1px';
      video.style.opacity = '0.001';
      video.style.pointerEvents = 'none';
      video.style.bottom = '0';
      video.style.right = '0';
      video.srcObject = stream;

      document.body.appendChild(video);
      fallbackVideoRef.current = video;
      fallbackStreamRef.current = stream;

      await video.play();
      fallbackIntervalRef.current = window.setInterval(paintFrame, 4000);
      setIsFallbackActive(true);
    } catch {
      stopFallback();
    }
  }, [shouldKeepAwake, stopFallback]);

  const release = useCallback(async () => {
    stopFallback();
    if (sentinelRef.current) {
      const sentinel = sentinelRef.current;
      sentinelRef.current = null;
      try {
        await sentinel.release();
      } catch {
        // Ignore release errors
      } finally {
        setIsNativeActive(false);
      }
    } else {
      setIsNativeActive(false);
    }
  }, [stopFallback]);

  const acquire = useCallback(async (force = false) => {
    if (!shouldKeepAwake && !force) return;
    if (document.visibilityState !== 'visible') return;

    if (isNativeSupported) {
      if (sentinelRef.current && !sentinelRef.current.released) {
        return;
      }
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        sentinelRef.current = sentinel;
        setIsNativeActive(true);
        stopFallback();

        sentinel.addEventListener('release', () => {
          if (sentinelRef.current === sentinel) {
            sentinelRef.current = null;
            setIsNativeActive(false);
          }
        });
        return;
      } catch {
        setIsNativeActive(false);
      }
    }

    // Fallback when native Wake Lock API is unsupported or blocked
    await startFallback(force);
  }, [isNativeSupported, shouldKeepAwake, startFallback, stopFallback]);

  const shouldKeepAwakeRef = useRef(shouldKeepAwake);
  shouldKeepAwakeRef.current = shouldKeepAwake;

  useEffect(() => {
    if (shouldKeepAwake) {
      acquire();
    } else {
      release();
    }
  }, [shouldKeepAwake, acquire, release]);

  useEffect(() => {
    return () => {
      release();
    };
  }, [release]);

  // Re-acquire when returning to tab or on user gesture while timer is running
  useEffect(() => {
    if (!shouldKeepAwake) return;

    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        acquire();
      }
    };

    const handleGestureRetry = () => {
      if (!isNativeActive && !isFallbackActive) {
        acquire();
      }
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);
    window.addEventListener('pageshow', handleResume);
    window.addEventListener('pointerdown', handleGestureRetry, { passive: true });
    window.addEventListener('keydown', handleGestureRetry);

    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('pageshow', handleResume);
      window.removeEventListener('pointerdown', handleGestureRetry);
      window.removeEventListener('keydown', handleGestureRetry);
    };
  }, [shouldKeepAwake, isNativeActive, isFallbackActive, acquire]);

  const requestNow = useCallback(() => acquire(true), [acquire]);

  return {
    isSupported: isNativeSupported,
    isActive: isNativeActive || isFallbackActive,
    requestNow,
  };
}
