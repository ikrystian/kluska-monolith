import { localeTag } from '@/i18n';

/**
 * What the athlete hears while doing push-ups: the count read out loud and a
 * short beep per rep. Both are best effort — no voice installed, or a WebView
 * without speech synthesis, simply stays silent and the big number on screen
 * still counts.
 */

let audioContext: AudioContext | null = null;

function context(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  audioContext ??= new Ctor();
  if (audioContext.state === 'suspended') void audioContext.resume().catch(() => undefined);
  return audioContext;
}

/** Short sine blip; `high` marks the last rep of a set. Synthesised, so there is no file to load. */
export function beep(high = false): void {
  try {
    const ctx = context();
    if (!ctx) return;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = high ? 1320 : 880;
    const now = ctx.currentTime;
    const length = high ? 0.32 : 0.12;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.35, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(now);
    oscillator.stop(now + length + 0.02);
  } catch {
    // Audio blocked — the haptic and the number on screen still mark the rep.
  }
}

/**
 * Speaks `text` in the app language. A new line cuts off the previous one, so
 * a fast set never queues up a backlog of numbers.
 */
export function speak(text: string): void {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = localeTag();
    utterance.rate = 1.15;
    window.speechSynthesis.speak(utterance);
  } catch {
    // No on-device voice.
  }
}

export function stopSpeaking(): void {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  } catch {
    // Nothing to stop.
  }
}

/** Browsers start audio only after a gesture; call from the "Start" tap. */
export function unlockAudio(): void {
  context();
}
