/**
 * Background sound for Inner Atlas (owner request 2026-12-25), made in the browser with the Web Audio API: soft brown
 * noise, or a gentle sine tone at 432 Hz or 963 Hz. Offered as ambience only: no health effect is claimed.
 */
export type SoundId = 'off' | 'brown' | '432' | '963';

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
  let source: AudioScheduledSourceNode;
  if (id === 'brown') source = brownNoise(ctx);
  else {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = id === '432' ? 432 : 963;
    source = osc;
  }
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
