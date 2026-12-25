/**
 * Background sound for Inner Atlas (owner request 2026-12-25), made in the browser with the Web Audio API: soft brown
 * noise, a pure sine tone (174 to 963 Hz), or a theta binaural beat. Offered as ambience only: no health effect is claimed.
 */
/**
 * The pure tones on offer (owner request 2026-12-25): the solfeggio set and 432 Hz. Whole numbers of hertz, so one
 * second always holds whole cycles and the loop is seamless.
 */
export const TONE_HZ = { '174': 174, '285': 285, '396': 396, '417': 417, '432': 432, '528': 528, '639': 639, '741': 741, '852': 852, '963': 963 } as const;
export type ToneId = keyof typeof TONE_HZ;
export const isTone = (id: string): id is ToneId => Object.prototype.hasOwnProperty.call(TONE_HZ, id);
export type SoundId = 'off' | 'brown' | 'theta' | ToneId;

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
  const buffer = ctx.createBuffer(1, rate, rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < rate; i += 1) data[i] = Math.sin((2 * Math.PI * hz * i) / rate);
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
export function binauralBeat(ctx: BaseAudioContext, leftHz: number, rightHz: number) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(2, rate, rate);
  const [l, r] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  for (let i = 0; i < rate; i += 1) {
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

  const source: AudioScheduledSourceNode = id === 'brown' ? brownNoise(ctx) : id === 'theta' ? binauralBeat(ctx, THETA.left, THETA.right) : pureTone(ctx, TONE_HZ[id as ToneId]);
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
