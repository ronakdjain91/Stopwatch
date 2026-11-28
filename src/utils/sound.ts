let sharedAudioCtx: AudioContext | null = null;
let alarmIntervalId: number | null = null;
let noiseBufferCache: AudioBuffer | null = null;
let tickBusGain: GainNode | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function getTickBus(ctx: AudioContext): GainNode {
  if (!tickBusGain || tickBusGain.context !== ctx) {
    tickBusGain = ctx.createGain();
    tickBusGain.gain.setValueAtTime(1, ctx.currentTime);
    tickBusGain.connect(ctx.destination);
  }
  return tickBusGain;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBufferCache && noiseBufferCache.sampleRate === ctx.sampleRate) {
    return noiseBufferCache;
  }
  const length = Math.floor(ctx.sampleRate * 0.06);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBufferCache = buffer;
  return buffer;
}

/**
 * Call during a user gesture (e.g., clicking Start/Resume) so mobile and desktop
 * browsers permit audio playback when the timer ticks or finishes minutes later.
 */
export function unlockAudioContext(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.01);
  } catch {
    // Ignore audio context unlock errors on restricted devices
  }
}

function scheduleCardSnap(
  ctx: AudioContext,
  destination: AudioNode,
  atTime: number,
  gainScale = 1
): void {
  // 1. Crisp PVC flap click (bandpass-filtered noise impulse)
  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1750, atTime);
  filter.Q.setValueAtTime(1.35, atTime);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, atTime);
  noiseGain.gain.linearRampToValueAtTime(0.42 * gainScale, atTime + 0.002);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, atTime + 0.036);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(destination);

  noise.start(atTime);
  noise.stop(atTime + 0.042);

  // 2. Resonant damped housing thud
  const bodyOsc = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  bodyOsc.type = 'triangle';
  bodyOsc.frequency.setValueAtTime(220, atTime);
  bodyOsc.frequency.exponentialRampToValueAtTime(78, atTime + 0.03);

  bodyGain.gain.setValueAtTime(0.0001, atTime);
  bodyGain.gain.linearRampToValueAtTime(0.32 * gainScale, atTime + 0.002);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, atTime + 0.034);

  bodyOsc.connect(bodyGain);
  bodyGain.connect(destination);

  bodyOsc.start(atTime);
  bodyOsc.stop(atTime + 0.038);
}

/**
 * Schedules a mechanical split-flap tick synced to the 580ms CSS flip animation:
 * - Pin-release click right as the top flap tips forward (~0ms)
 * - Crisp flap-landing clack right as the bottom flap snaps into place (~365ms)
 */
export function playFlipTick(isMultiDigitFlip = false): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const bus = getTickBus(ctx);
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(1, now);

    // Subtle release transient as top flap unlatches
    scheduleCardSnap(ctx, bus, now + 0.004, 0.44);

    // Primary flap snap synced with bottom flap landing
    const snapScale = isMultiDigitFlip ? 1.22 : 1.05;
    scheduleCardSnap(ctx, bus, now + 0.365, snapScale);
  } catch {
    // Ignore audio scheduling errors
  }
}

/**
 * Plays an immediate single card snap preview when enabling flip ticks.
 */
export function playTickPreview(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const bus = getTickBus(ctx);
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(1, now);
    scheduleCardSnap(ctx, bus, now + 0.005, 1.0);
  } catch {
    // Ignore audio preview errors
  }
}

export function cancelPendingFlipTicks(): void {
  if (!sharedAudioCtx || !tickBusGain) return;
  try {
    const now = sharedAudioCtx.currentTime;
    tickBusGain.gain.cancelScheduledValues(now);
    tickBusGain.gain.setTargetAtTime(0, now, 0.008);
  } catch {
    // Ignore errors
  }
}

/**
 * Plays a warm, resonant three-note acoustic chime synthesized offline via Web Audio API.
 */
export function playChimePhrase(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [
    { freq: 587.33, offset: 0, duration: 0.7 }, // D5
    { freq: 739.99, offset: 0.16, duration: 0.75 }, // F#5
    { freq: 880.0, offset: 0.32, duration: 1.05 }, // A5
  ];

  notes.forEach(({ freq, offset, duration }) => {
    const start = now + offset;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();
    const overtoneGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    overtoneGain.gain.setValueAtTime(0.0001, start);
    overtoneGain.gain.exponentialRampToValueAtTime(0.04, start + 0.015);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, start + duration * 0.5);

    osc.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    overtone.start(start);
    osc.stop(start + duration + 0.05);
    overtone.stop(start + duration + 0.05);
  });
}

export function startCompletionAlarm(): void {
  stopCompletionAlarm();
  playChimePhrase();
  alarmIntervalId = window.setInterval(() => {
    playChimePhrase();
  }, 2400);
}

export function stopCompletionAlarm(): void {
  if (alarmIntervalId !== null) {
    window.clearInterval(alarmIntervalId);
    alarmIntervalId = null;
  }
}
