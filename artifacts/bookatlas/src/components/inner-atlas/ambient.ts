/**
 * Background sound for Inner Atlas (owner request 2026-12-25), computed on the device: soft brown noise, pure sine
 * tones (111 to 1111 Hz) and two binaural beats. Offered as ambience only: no health effect is claimed.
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

/** The sample rate the tones are made at; well above twice the highest tone (1111 Hz). */
export const RATE = 48_000;

/** Samples of a pure tone: sin(2π·f·t) for each sample, nothing added. */
export function toneSamples(hz: number, rate: number, seconds: number) {
  const n = Math.round(rate * seconds);
  const data = new Float32Array(n);
  for (let i = 0; i < n; i += 1) data[i] = Math.sin((2 * Math.PI * hz * i) / rate);
  return data;
}

/** Two seconds of brown noise (a random walk, low and rumbling), to loop. */
function brownSamples(rate: number) {
  const data = new Float32Array(rate * 2);
  let last = 0;
  for (let i = 0; i < data.length; i += 1) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  return data;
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
/**
 * A 7.8 Hz beat, the Earth's Schumann resonance (usually quoted as 7.83 Hz; it drifts between about 7.8 and 8 Hz): 200 Hz
 * left, 207.8 Hz right. Not 207.83: that needs a 100 s loop to hold whole cycles, so 10 s playback and 60 s downloads
 * would click.
 */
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

/** The channels of a sound, long enough to loop without a seam (10 s holds whole cycles of every tone and beat). */
export function soundSamples(id: Exclude<SoundId, 'off'>, rate = RATE, seconds = 10): Float32Array[] {
  if (id === 'brown') return [brownSamples(rate)];
  if (id === 'theta' || id === 'schumann') {
    const b = id === 'theta' ? THETA : SCHUMANN;
    return [toneSamples(b.left, rate, seconds), toneSamples(b.right, rate, seconds)];
  }
  return [toneSamples(ALL_TONE_HZ[id], rate, seconds)];
}

/**
 * A WAV file of the given channels: 32-bit float (exactly the computed samples; browsers play it) or 24-bit PCM (for
 * music players; its rounding sits about 146 dB below the tone).
 */
export function wavBytes(channels: Float32Array[], rate: number, format: 'float32' | 'pcm24'): Uint8Array<ArrayBuffer> {
  const ch = channels.length;
  const frames = channels[0]!.length;
  const bytes = format === 'float32' ? 4 : 3;
  const dataSize = frames * ch * bytes;
  const buf = new ArrayBuffer(44 + dataSize);
  const v = new DataView(buf);
  const text = (o: number, t: string) => { for (let i = 0; i < t.length; i += 1) v.setUint8(o + i, t.charCodeAt(i)); };
  text(0, 'RIFF'); v.setUint32(4, 36 + dataSize, true); text(8, 'WAVE');
  text(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, format === 'float32' ? 3 : 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * ch * bytes, true); v.setUint16(32, ch * bytes, true); v.setUint16(34, bytes * 8, true);
  text(36, 'data'); v.setUint32(40, dataSize, true);
  let o = 44;
  for (let i = 0; i < frames; i += 1) {
    for (let c = 0; c < ch; c += 1) {
      const x = Math.max(-1, Math.min(1, channels[c]![i]!));
      if (format === 'float32') { v.setFloat32(o, x, true); o += 4; }
      else { const q = Math.round(x * 8_388_607); v.setUint8(o, q & 0xff); v.setUint8(o + 1, (q >> 8) & 0xff); v.setUint8(o + 2, (q >> 16) & 0xff); o += 3; }
    }
  }
  return new Uint8Array(buf);
}

/** The name of a sound, for the lock screen and for downloaded files. */
export const soundName = (id: Exclude<SoundId, 'off'>) =>
  id === 'brown' ? 'Brown noise' : id === 'theta' ? 'Theta beat 6 Hz (200-206 Hz)' : id === 'schumann' ? 'Schumann beat 7.8 Hz (200-207.8 Hz)' : `${ALL_TONE_HZ[id]} Hz pure tone`;

/**
 * Playback through an ordinary audio element rather than Web Audio, so phones keep playing with the screen locked or
 * the browser in the background, with play and pause on the lock screen (Media Session). Owner request 2026-12-25.
 */
type Player = { audio: HTMLAudioElement; url: string; id: SoundId; fade: number | null };
let player: Player | null = null;
/**
 * How loud each sound is made: tones are far louder than noise at the same level, so they are made softer. The level is
 * built into the samples (iPhones ignore a page's volume setting); scaling a sine leaves it just as pure.
 */
const baseLevel = (id: SoundId) => (id === 'brown' ? 0.6 : 0.08);
const scaled = (channels: Float32Array[], k: number) => channels.map((c) => c.map((x) => x * k));
const level = (_id: SoundId, volume: number) => Math.max(0, Math.min(1, volume));

function fadeTo(p: Player, target: number, ms: number, done?: () => void) {
  if (p.fade) window.clearInterval(p.fade);
  const from = p.audio.volume, steps = Math.max(1, Math.round(ms / 50));
  let k = 0;
  p.fade = window.setInterval(() => {
    k += 1;
    p.audio.volume = Math.max(0, Math.min(1, from + ((target - from) * k) / steps));
    if (k >= steps) { window.clearInterval(p.fade!); p.fade = null; done?.(); }
  }, 50);
}

export function stopSound() {
  if (!player) return;
  const p = player;
  player = null;
  fadeTo(p, 0, 500, () => { p.audio.pause(); URL.revokeObjectURL(p.url); });
  try { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none'; } catch { /* not supported */ }
}

/** Starts a sound at a volume from 0 to 1, fading in; replaces any sound already playing. */
export function playSound(id: SoundId, volume: number) {
  stopSound();
  if (id === 'off' || typeof window === 'undefined') return;
  const url = URL.createObjectURL(new Blob([wavBytes(scaled(soundSamples(id), baseLevel(id)), RATE, 'float32')], { type: 'audio/wav' }));
  const audio = new Audio(url);
  audio.loop = true;
  audio.volume = 0;
  const p: Player = { audio, url, id, fade: null };
  player = p;
  void audio.play().then(() => fadeTo(p, level(id, volume), 1200)).catch(() => undefined);
  try {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: soundName(id), artist: 'Inner Atlas · BooksAtlas' });
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('pause', () => { audio.pause(); navigator.mediaSession.playbackState = 'paused'; });
      navigator.mediaSession.setActionHandler('play', () => { void audio.play(); navigator.mediaSession.playbackState = 'playing'; });
      navigator.mediaSession.setActionHandler('stop', () => stopSound());
    }
  } catch { /* lock-screen controls are optional */ }
}

export function setSoundVolume(id: SoundId, volume: number) {
  if (player && player.id === id) player.audio.volume = level(id, volume);
}

/**
 * A one-minute 24-bit WAV to keep and play in any music player, with no browser at all. One minute holds whole cycles
 * of every tone and beat, so a player set to repeat loops it without a click. Brown noise is not offered (it is random).
 */
export function downloadSound(id: Exclude<SoundId, 'off' | 'brown'>) {
  const rate = 44_100;
  // At a quarter of full scale (-12 dB), so it never starts loud in a music player.
  const blob = new Blob([wavBytes(scaled(soundSamples(id, rate, 60), 0.25), rate, 'pcm24')], { type: 'audio/wav' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `Inner Atlas - ${soundName(id)}.wav`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
