// Lightweight Haptic Vibration + Web Audio Sound Feedback

const SOUND_KEY = 'bf_apk_sound';

export const isFeedbackEnabled = () => {
  try {
    return localStorage.getItem(SOUND_KEY) !== '0';
  } catch {
    return true;
  }
};

export const setFeedbackEnabled = (enabled) => {
  try {
    localStorage.setItem(SOUND_KEY, enabled ? '1' : '0');
  } catch {}
};

let audioCtx = null;
const getAudioContext = () => {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
};

const playTone = (freq, durationSec, delaySec = 0, volume = 0.06, type = 'sine') => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {}
};

export const vibrate = (pattern) => {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {}
};

/** Subtle tap haptic + soft click */
export const playTapFeedback = () => {
  if (!isFeedbackEnabled()) return;
  vibrate(12);
  playTone(540, 0.045, 0, 0.035, 'triangle');
};

/** Pleasant chime + celebratory double vibration on entry submit / login / save */
export const playSuccessFeedback = () => {
  if (!isFeedbackEnabled()) return;
  vibrate([25, 45, 35]);
  playTone(523.25, 0.12, 0, 0.06, 'sine');
  playTone(659.25, 0.14, 0.09, 0.06, 'sine');
  playTone(783.99, 0.22, 0.18, 0.07, 'sine');
};

/** Gentle alert vibration + low tone on validation/error */
export const playErrorFeedback = () => {
  if (!isFeedbackEnabled()) return;
  vibrate([40, 35, 40]);
  playTone(220, 0.16, 0, 0.05, 'triangle');
};

