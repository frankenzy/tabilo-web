import type { RequestKind } from '@/contracts';

export type Signal = 'order' | 'service' | 'bill' | 'call' | 'ready' | 'alert';

interface Pattern {
  /** Notes en hertz, jouées à la suite. */
  notes: number[];
  noteSeconds: number;
  /** Alternance vibration, pause, en millisecondes. */
  vibration: number[];
}

/** Spec 062, R10 : chaque demande se reconnaît sans regarder le téléphone. */
export const SIGNALS: Record<Signal, Pattern> = {
  order: { notes: [660, 880], noteSeconds: 0.14, vibration: [180] },
  service: { notes: [1175], noteSeconds: 0.32, vibration: [80] },
  bill: { notes: [784, 988, 1319], noteSeconds: 0.11, vibration: [80, 60, 80, 60, 80] },
  call: { notes: [587, 740, 587, 740, 587, 740], noteSeconds: 0.1, vibration: [350, 120, 350] },
  ready: { notes: [1047, 784], noteSeconds: 0.2, vibration: [120, 80, 120] },
  alert: { notes: [880, 660, 880], noteSeconds: 0.16, vibration: [500] },
};

export function signalOf(kind: RequestKind): Signal {
  return kind === 'message' ? 'call' : kind;
}

let context: AudioContext | null = null;

/** Son sans fichier (Web Audio). Le navigateur le refuse avant un premier toucher dans la page ; l'alerte visuelle reste affichée. */
export function chime(signal: Signal): void {
  const { notes, noteSeconds, vibration } = SIGNALS[signal];
  try {
    navigator.vibrate?.(vibration);
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    for (const [index, frequency] of notes.entries()) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + index * noteSeconds;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + noteSeconds - 0.01);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + noteSeconds);
    }
  } catch {
    return;
  }
}
