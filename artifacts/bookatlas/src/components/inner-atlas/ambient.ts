/**
 * Background sound for Inner Atlas (owner request 2026-12-25), made in the browser with the Web Audio API: soft brown
 * noise, a pure sine tone (174 to 963 Hz), or a theta binaural beat. Offered as ambience only: no health effect is claimed.
 */
/**
 * The pure tones on offer (owner request 2026-12-25): the solfeggio set and 432 Hz. Whole numbers of hertz, so one
 * second always holds whole cycles and the loop is seamless.
 */
export const TONE_HZ = { '174': 174, '285': 285, '396': 396, '417': 417, '432': 432, '528': 528, '639': 639, '741': 741, '852': 852, '963': 963 } as const;
/** More popular frequencies (owner request 2026-12-25), offered in the Flower of Life tab. */
export const MORE_TONE_HZ = { '111': 111, '136.1': 136.1, '144': 144, '222': 222, '256': 256, '333': 333, '444': 444, '555': 555, '777': 777, '888': 888, '999': 999, '1111': 1111 } as const;
export const ALL_TONE_HZ = { ...TONE_HZ, ...MORE_TONE_HZ } as const;
export type ToneId = keyof typeof ALL_TONE_HZ;
export const isTone = (id: string): id is ToneId => Object.prototype.hasOwnProperty.call(ALL_TONE_HZ, id);
export type SoundId = 'off' | 'brown' | 'theta' | 'schumann' | ToneId;

/**
 * The shortest loop (1, 10 or 100 s) that holds whole cycles of every frequency given, so the loop never cuts a wave
 * short: 136.1 Hz needs 10 s (1361 cycles); whole numbers of hertz need 1 s.
 */
export function loopSeconds(...hz: number[]) {
  for (const s of [1, 10, 100]) if (hz.every((f) => Math.abs(f * s - Math.round(f * s)) < 1e-6)) return s;
  return 100;
}

type Ctx = { ctx: AudioContext; gain: GainNode; source: AudioScheduledSourceNode };
let current: Ctx | null = null;

/** Two seconds of brown noise (a random walk, low and rumbling), looped. */
function brownNoise(ctx: AudioContext) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i += 1) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.5;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  return src;
}

/**
 * A pure tone: every sample computed straight from sin(2π·f·t), with nothing added (no detune, vibrato, filter, harmonics
 * or mixing; only the volume changes). One second holds exactly f whole cycles at any sample rate, so the loop is
 * seamless. Checked by ambient.test.ts for every tone, and measured in Chrome (TASK-0027).
 */
export function pureTone(ctx: BaseAudioContext, hz: number) {
  const rate = ctx.sampleRate;
  const n = rate * loopSeconds(hz);
  const buffer = ctx.createBuffer(1, n, rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < n; i += 1) data[i] = Math.sin((2 * Math.PI * hz * i) / rate);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  return src;
}

/**
 * Theta binaural beat (owner request 2026-12-25), for the drowsy edge of sleep: a pure tone in each ear, 200 Hz left and
 * 206 Hz right, so the listener hears a slow 6 Hz beat (theta range). Headphones are needed; ambience only, no claims.
 */
export const THETA = { left: 200, right: 206 } as const;
/** About 7.83 Hz, the Earth's Schumann resonance (which itself drifts between about 7.8 and 8 Hz): 200 Hz left, 207.8 Hz right. */
export const SCHUMANN = { left: 200, right: 207.8 } as const;
export function binauralBeat(ctx: BaseAudioContext, leftHz: number, rightHz: number) {
  const rate = ctx.sampleRate;
  const n = rate * loopSeconds(leftHz, rightHz);
  const buffer = ctx.createBuffer(2, n, rate);
  const [l, r] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  for (let i = 0; i < n; i += 1) {
    l[i] = Math.sin((2 * Math.PI * leftHz * i) / rate);
    r[i] = Math.sin((2 * Math.PI * rightHz * i) / rate);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  return src;
}

export function stopSound() {
  if (!current) return;
  const { ctx, gain, source } = current;
  current = null;
  try {
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
    setTimeout(() => { try { source.stop(); void ctx.close(); } catch { /* already stopped */ } }, 600);
  } catch { /* already closed */ }
}

/** Starts a sound at a volume from 0 to 1, fading in; replaces any sound already playing. */
export function playSound(id: SoundId, volume: number) {
  stopSound();
  if (id === 'off' || typeof window === 'undefined') return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  const ctx = new AC();
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(ctx.destination);

  const source: AudioScheduledSourceNode = id === 'brown' ? brownNoise(ctx) : id === 'theta' ? binauralBeat(ctx, THETA.left, THETA.right)
    : id === 'schumann' ? binauralBeat(ctx, SCHUMANN.left, SCHUMANN.right) : pureTone(ctx, ALL_TONE_HZ[id as ToneId]);
  source.connect(gain);
  source.start();
  // Tones are much louder than noise at the same gain, so they are kept softer.
  gain.gain.setTargetAtTime(level(id, volume), ctx.currentTime, 0.4);
  current = { ctx, gain, source };
}

const level = (id: SoundId, volume: number) => Math.max(0, Math.min(1, volume)) * (id === 'brown' ? 0.6 : 0.08);

export function setSoundVolume(id: SoundId, volume: number) {
  if (current) current.gain.gain.setTargetAtTime(level(id, volume), current.ctx.currentTime, 0.1);
}
