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
 * Playback, two ways (owner request 2026-12-25: tones of the highest quality, playing with the screen locked):
 *  - Web Audio on computers: the loop is sample-exact, fades are scheduled on the audio clock, and tones are made at
 *    the device's own sample rate so nothing is resampled. See "Web Audio playback" below.
 *  - An ordinary audio element playing the tone itself on phones and tablets, because that is what keeps playing with
 *    the screen off (Web Audio stopped there, owner report 2026-12-25). Browsers leave a short silence each time an
 *    element's loop wraps (10.7 ms in Chromium, measured), so these loops last a minute and wrap on a zero crossing.
 */
/** Seconds of the loop files played by an audio element (phones): whole cycles of every tone, one wrap a minute. */
export const ELEMENT_LOOP_S = 60;
type Player = { audio: HTMLAudioElement; url: string; id: SoundId; fade: number | null };
/**
 * The format sounds are played in: 32-bit float (exactly the computed samples). If a browser cannot play that, every
 * sound from then on is made as 24-bit PCM instead (its rounding sits about 146 dB below the tone), see onFormatError.
 */
let playFormat: 'float32' | 'pcm24' = 'float32';
const wavUrl = (channels: Float32Array[]) => URL.createObjectURL(new Blob([wavBytes(channels, RATE, playFormat)], { type: 'audio/wav' }));
/** Switches to 24-bit and asks for the sound again, once, when the browser rejects a float WAV. */
function onFormatError(audio: HTMLAudioElement, again: () => void) {
  audio.addEventListener('error', () => {
    if (playFormat === 'pcm24' || audio.error?.code !== 4) return;
    playFormat = 'pcm24';
    again();
  });
}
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
  stopWeb();
  endJourney();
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
  if (webAudio()) { startWeb([id], Infinity, 1, volume, true); return; }
  const url = wavUrl(scaled(soundSamples(id, RATE, ELEMENT_LOOP_S), baseLevel(id)));
  const audio = new Audio(url);
  onFormatError(audio, () => {
    if (player !== p) return;
    URL.revokeObjectURL(p.url);
    p.url = wavUrl(scaled(soundSamples(id, RATE, ELEMENT_LOOP_S), baseLevel(id)));
    audio.src = p.url;
    void audio.play().then(() => fadeTo(p, level(id, volume), 1200)).catch(() => undefined);
  });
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
  if (web?.single) { webVolume(volume); return; }
  if (player && player.id === id) player.audio.volume = level(id, volume);
}

/**
 * A one-minute 24-bit WAV to keep and play in any music player, with no browser at all. One minute holds whole cycles
 * of every tone and beat, so a player set to repeat loops it without a click. Brown noise is not offered (it is random).
 */
export function downloadSound(id: Exclude<SoundId, 'off' | 'brown'>) {
  const rate = RATE;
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

/* ------------------------------------------------------------------------------------------------------------------
 * Tone Journey (owner request 2026-12-25): every tone in turn, each for as long as the listener chooses, for as many
 * rounds as they choose. Each tone is one seamless 10 s loop of sin(2π·f·t), played by one audio element for the whole
 * of its time: no file is swapped while a tone sounds, so there is never a drop-out (swapping files mid-tone left
 * 0.1-0.2 s gaps, measured in Chromium). It keeps going with the screen locked.
 * Changes of tone: where the browser lets a page set the volume, each tone rises from silence and falls back to it
 * over 3 s along a raised-cosine curve, and files are swapped only in silence. Where it does not (iPhones), a tone
 * stops at the end of a whole 10 s pass, so on a zero crossing, and the next starts from zero: no click either way.
 * ---------------------------------------------------------------------------------------------------------------- */
export type Steady = Exclude<SoundId, 'off' | 'brown'>;
/** Seconds each tone takes to fade in and to fade out. */
export const FADE_S = 3;
/** Every pure tone, lowest first. */
export const TONES_LOW_TO_HIGH = (Object.keys(ALL_TONE_HZ) as ToneId[]).sort((a, b) => ALL_TONE_HZ[a] - ALL_TONE_HZ[b]);

/** Where a journey begins (owner request 2026-12-25): 174 Hz, grounding and comfort, rising to 1111 Hz. */
export const JOURNEY_FROM_HZ = 174;
/** The order of a journey: the tones from 174 to 1111 Hz (lowest first, or highest first), then the two beats if asked for. */
export function journeySteps(order: 'up' | 'down', beats: boolean): Steady[] {
  const from = TONES_LOW_TO_HIGH.filter((id) => ALL_TONE_HZ[id] >= JOURNEY_FROM_HZ);
  const tones: Steady[] = order === 'up' ? from : [...from].reverse();
  return beats ? [...tones, 'schumann', 'theta'] : tones;
}

/** The fade curve: 0 → 1 along half a cosine, so the loudness starts and ends without a corner. */
export const raisedCosine = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));

/** Whether this browser lets a page set the volume (iPhones do not: it reads back as 1). */
export function volumeWorks(audio: HTMLAudioElement) {
  const before = audio.volume;
  audio.volume = 0.5;
  const ok = Math.abs(audio.volume - 0.5) < 0.01;
  audio.volume = before;
  return ok;
}

export type JourneyInfo = {
  id: Steady; index: number; count: number; round: number; rounds: number;
  /** When this tone ends and when the whole journey ends (ms since 1970; frozen while paused). */
  stepEndsAt: number; endsAt: number; paused: boolean;
};
type Journey = {
  audio: HTMLAudioElement; url: string; steps: Steady[]; stepMs: number; rounds: number; volume: number; fades: boolean;
  index: number; round: number; stepStart: number; due: boolean; pausedAt: number | null; timer: number; fade: number | null; gain: number;
};
let journey: Journey | null = null;
const listeners = new Set<(j: JourneyInfo | null) => void>();

export function journeyInfo(): JourneyInfo | null {
  if (web) return web.single ? null : webInfo(web);
  const j = journey;
  if (!j) return null;
  const shift = j.pausedAt ? Date.now() - j.pausedAt : 0;
  const stepEndsAt = j.stepStart + j.stepMs + shift;
  const left = j.steps.length * j.rounds - ((j.round - 1) * j.steps.length + j.index) - 1;
  return { id: j.steps[j.index]!, index: j.index, count: j.steps.length, round: j.round, rounds: j.rounds, stepEndsAt, endsAt: stepEndsAt + left * j.stepMs, paused: !!j.pausedAt };
}
/** Calls fn now and on every change of tone, pause or end; returns the unsubscribe. */
export function onJourney(fn: (j: JourneyInfo | null) => void) {
  listeners.add(fn);
  fn(journeyInfo());
  return () => { listeners.delete(fn); };
}
const notify = () => { const i = journeyInfo(); listeners.forEach((fn) => fn(i)); };

/** Moves the fade gain (0..1) to `to` over FADE_S along the raised cosine, in 20 ms steps; the volume is gain × chosen level. */
function fadeGain(j: Journey, to: 0 | 1, done?: () => void) {
  if (j.fade) window.clearInterval(j.fade);
  const from = j.gain, t0 = Date.now(), ms = FADE_S * 1000;
  j.fade = window.setInterval(() => {
    const x = Math.min(1, (Date.now() - t0) / ms);
    j.gain = from + (to - from) * raisedCosine(x);
    j.audio.volume = level('off', j.volume) * j.gain;
    if (x >= 1) { window.clearInterval(j.fade!); j.fade = null; done?.(); }
  }, 20);
}

/** Starts the tone of the current step: its seamless loop, rising from silence where the volume can be set. */
/**
 * Whether this change of tone may fade by volume: only where the volume can be set and the page is on screen. With the
 * screen off, browsers run a page's timers about once a second, so a fade would come out in audible steps; the tone
 * then ends with its whole pass instead (on a zero crossing) and the next starts from zero, as on iPhones.
 */
const canFade = (j: Journey) => j.fades && !(typeof document !== 'undefined' && document.hidden);

function startTone(j: Journey) {
  const id = j.steps[j.index]!;
  const old = j.url;
  j.url = wavUrl(scaled(soundSamples(id, RATE, ELEMENT_LOOP_S), baseLevel(id)));
  j.due = false;
  j.stepStart = Date.now();
  const fadeIn = canFade(j);
  j.gain = fadeIn ? 0 : 1;
  j.audio.volume = level('off', j.volume) * j.gain;
  j.audio.src = j.url;
  j.audio.loop = true;
  void j.audio.play().catch(() => undefined);
  if (old) URL.revokeObjectURL(old);
  if (fadeIn) fadeGain(j, 1);
  try {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: soundName(id), album: `Tone Journey ${j.index + 1}/${j.steps.length} · ${j.round}/${j.rounds}`, artist: 'Inner Atlas · BooksAtlas',
      });
    }
  } catch { /* optional */ }
  notify();
}

/** On to the next tone, the next round, or the end. */
function advance() {
  const j = journey;
  if (!j) return;
  j.index += 1;
  if (j.index >= j.steps.length) { j.index = 0; j.round += 1; }
  if (j.round > j.rounds) { endJourney(); return; }
  startTone(j);
}

/** Ends the current tone: a 3 s fade to silence, or (no volume control) the end of its current whole 10 s pass. */
function finishTone(j: Journey) {
  if (j.due) return;
  j.due = true;
  if (canFade(j)) fadeGain(j, 0, () => { if (journey === j) advance(); });
  else j.audio.loop = false;
}

/** Checks the clock: once a tone has had its time (less the fade-out), it ends. */
function tick() {
  const j = journey;
  if (j && !j.pausedAt && !j.due && Date.now() >= j.stepStart + j.stepMs - (canFade(j) ? FADE_S * 1000 : 0)) finishTone(j);
}
function onEnded() { if (journey && journey.due) advance(); }

/** Starts a journey; call it from a tap or click (browsers only start sound after one). Stops any other sound first. */
export function startJourney(steps: Steady[], minutesEach: number, rounds: number, volume: number) {
  stopSound();
  if (typeof window === 'undefined' || steps.length === 0) return;
  if (webAudio()) { startWeb(steps, Math.max(FADE_S * 2 + 10, minutesEach * 60), Math.max(1, rounds), volume, false); return; }
  const audio = new Audio();
  const j: Journey = { audio, url: '', steps, stepMs: Math.max(FADE_S * 2 + 10, minutesEach * 60) * 1000, rounds: Math.max(1, rounds), volume,
    fades: volumeWorks(audio), index: 0, round: 1, stepStart: Date.now(), due: false, pausedAt: null, timer: 0, fade: null, gain: 0 };
  journey = j;
  audio.addEventListener('ended', onEnded);
  audio.addEventListener('timeupdate', tick);
  onFormatError(audio, () => {
    if (journey !== j) return;
    URL.revokeObjectURL(j.url);
    const id = j.steps[j.index]!;
    j.url = wavUrl(scaled(soundSamples(id, RATE, ELEMENT_LOOP_S), baseLevel(id)));
    audio.src = j.url;
    void audio.play().catch(() => undefined);
  });
  j.timer = window.setInterval(tick, 1000);
  try {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('pause', () => pauseJourney(true));
      navigator.mediaSession.setActionHandler('play', () => pauseJourney(false));
      navigator.mediaSession.setActionHandler('stop', () => stopSound());
      navigator.mediaSession.setActionHandler('nexttrack', () => nextJourneyTone());
    }
  } catch { /* optional */ }
  startTone(j);
}

export function pauseJourney(pause: boolean) {
  if (web) { webPause(pause); return; }
  const j = journey;
  if (!j || pause === !!j.pausedAt) return;
  if (pause) { j.pausedAt = Date.now(); j.audio.pause(); }
  else { j.stepStart += Date.now() - j.pausedAt!; j.pausedAt = null; void j.audio.play().catch(() => undefined); }
  try { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = pause ? 'paused' : 'playing'; } catch { /* optional */ }
  notify();
}

/** Moves on now: the tone fades out over 3 s (on iPhones it ends with its current 10 s pass) and the next one begins. */
export function nextJourneyTone() {
  if (web) { webNext(); return; }
  const j = journey;
  if (!j) return;
  if (j.pausedAt) pauseJourney(false);
  finishTone(j);
}

export function setJourneyVolume(volume: number) {
  if (web) { webVolume(volume); return; }
  if (!journey) return;
  journey.volume = volume;
  if (!journey.fade) journey.audio.volume = level('off', volume) * journey.gain;
}

function endJourney() {
  const j = journey;
  if (!j) return;
  journey = null;
  window.clearInterval(j.timer);
  if (j.fade) window.clearInterval(j.fade);
  j.audio.removeEventListener('ended', onEnded);
  j.audio.removeEventListener('timeupdate', tick);
  j.audio.pause();
  if (j.url) URL.revokeObjectURL(j.url);
  try { if ('mediaSession' in navigator) { navigator.mediaSession.playbackState = 'none'; navigator.mediaSession.setActionHandler('nexttrack', null); } } catch { /* optional */ }
  notify();
}

/** The files of the all-tones download: every tone (lowest first) and both beats as seamless 10 s loops, 24-bit 48 kHz. */
export function allTonesFiles(seconds = 10, rate = RATE): Record<string, Uint8Array> {
  const out: Record<string, Uint8Array> = {};
  [...TONES_LOW_TO_HIGH, 'schumann' as const, 'theta' as const].forEach((id, n) => {
    out[`${String(n + 1).padStart(2, '0')} ${soundName(id)}.wav`] = wavBytes(scaled(soundSamples(id, rate, seconds), 0.25), rate, 'pcm24');
  });
  return out;
}

/** Downloads every tone and both beats in one ZIP (about 37 MB). WAV does not shrink, so the files are stored as they are. */
export async function downloadAllTones() {
  const { zipSync } = await import('fflate');
  const zip = zipSync(allTonesFiles(), { level: 0 });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([zip as Uint8Array<ArrayBuffer>], { type: 'application/zip' }));
  a.download = 'Inner Atlas - all pure tones (24-bit 48 kHz).zip';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}

/* ------------------------------------------------------------------------------------------------------------------
 * Web Audio playback (computers and Android). Each tone is a looping AudioBufferSourceNode: the loop is sample-exact,
 * with no gap at the wrap. Its fade-in and fade-out are raised-cosine curves scheduled on the audio clock, and the next
 * tone is scheduled to begin at the very sample the last one falls silent, so a journey keeps its timing even while
 * the browser holds back the page's timers in the background. Two tones are always scheduled ahead.
 * ---------------------------------------------------------------------------------------------------------------- */
const CURVE_POINTS = 1024;
const UP = Float32Array.from({ length: CURVE_POINTS }, (_, i) => raisedCosine(i / (CURVE_POINTS - 1)));
const DOWN = UP.slice().reverse();

/** A seamless 10 s loop of the sound, at the context's own sample rate (whole cycles at any rate), at its base level. */
export function toneBuffer(ctx: BaseAudioContext, id: Exclude<SoundId, 'off'>): AudioBuffer {
  const chans = scaled(soundSamples(id, ctx.sampleRate, 10), baseLevel(id));
  const b = ctx.createBuffer(chans.length, chans[0]!.length, ctx.sampleRate);
  chans.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
  return b;
}

export type Voice = { src: AudioBufferSourceNode; skip: GainNode; k: number; start: number; end: number };
/**
 * Schedules one tone: silent at `start`, rising over FADE_S, looping, then (if `end` is finite) falling over FADE_S to
 * silence exactly at `end`. A second gain stage is left free for "next tone" fades.
 */
export function scheduleVoice(ctx: BaseAudioContext, out: AudioNode, buffer: AudioBuffer, k: number, start: number, end: number): Voice {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const fade = ctx.createGain(), skip = ctx.createGain();
  src.connect(fade).connect(skip).connect(out);
  fade.gain.value = 0;
  fade.gain.setValueCurveAtTime(UP, start, FADE_S);
  src.start(start);
  if (Number.isFinite(end)) { fade.gain.setValueCurveAtTime(DOWN, end - FADE_S, FADE_S); src.stop(end); }
  src.onended = () => { src.disconnect(); fade.disconnect(); skip.disconnect(); };
  return { src, skip, k, start, end };
}

type Web = {
  ctx: AudioContext; master: GainNode; keep: HTMLAudioElement; keepUrl: string; single: boolean;
  steps: Steady[] | [Exclude<SoundId, 'off'>]; stepS: number; total: number; voices: Voice[]; nextK: number; nextStart: number;
  buffers: Map<string, AudioBuffer>; timer: number; paused: boolean; lastK: number;
};
let web: Web | null = null;
let sharedCtx: AudioContext | null = null;
let webOk: boolean | null = null;
/** Web Audio is used where it exists and a page may set the volume (so not on iPhones, where it stops when locked). */
/**
 * Phones and tablets (Android, iPhone, iPad): an audio element plays the tone itself, because that is what keeps
 * playing with the screen off. Web Audio with a silent element beside it stopped on Android when the screen was
 * switched off (owner report 2026-12-25), and iPhones stop Web Audio on locking.
 */
export function isPhoneOrTablet(ua: string, touchPoints: number) {
  return /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
}
function webAudio() {
  if (webOk === null) {
    webOk = typeof window !== 'undefined' && typeof window.AudioContext === 'function' && volumeWorks(new Audio())
      && !isPhoneOrTablet(navigator.userAgent, navigator.maxTouchPoints ?? 0);
  }
  return webOk;
}

function fill(w: Web) {
  while (w.nextK < w.total && w.voices.filter((v) => v.start > w.ctx.currentTime).length < 2) {
    const id = w.steps[w.nextK % w.steps.length]!;
    let buffer = w.buffers.get(id);
    if (!buffer) {
      buffer = toneBuffer(w.ctx, id);
      w.buffers.set(id, buffer);
      // Keep only the few buffers in use (each is about 2 MB).
      if (w.buffers.size > 4) w.buffers.delete(w.buffers.keys().next().value!);
    }
    const start = w.nextStart, end = w.single ? Infinity : start + w.stepS;
    const v = scheduleVoice(w.ctx, w.master, buffer, w.nextK, start, end);
    const after = v.src.onended as () => void;
    v.src.onended = () => { after(); w.voices = w.voices.filter((x) => x !== v); if (web === w) webTick(); };
    w.voices.push(v);
    w.nextK += 1;
    w.nextStart = end;
  }
}

function current(w: Web) {
  const now = w.ctx.currentTime;
  return w.voices.find((v) => v.start <= now && now < v.end) ?? w.voices.find((v) => v.start > now) ?? null;
}

function webInfo(w: Web): JourneyInfo | null {
  const v = current(w);
  if (!v) return null;
  const left = Math.max(0, v.end - w.ctx.currentTime) * 1000;
  const stepEndsAt = Date.now() + left;
  return {
    id: w.steps[v.k % w.steps.length] as Steady, index: v.k % w.steps.length, count: w.steps.length,
    round: Math.floor(v.k / w.steps.length) + 1, rounds: Math.round(w.total / w.steps.length),
    stepEndsAt, endsAt: stepEndsAt + (w.total - v.k - 1) * w.stepS * 1000, paused: w.paused,
  };
}

function webMedia(w: Web) {
  try {
    if (!('mediaSession' in navigator)) return;
    const v = current(w);
    const id = v ? w.steps[v.k % w.steps.length]! : w.steps[0]!;
    const n = w.steps.length;
    navigator.mediaSession.metadata = new MediaMetadata(w.single
      ? { title: soundName(id), artist: 'Inner Atlas · BooksAtlas' }
      : { title: soundName(id), album: `Tone Journey ${(v?.k ?? 0) % n + 1}/${n} · ${Math.floor((v?.k ?? 0) / n) + 1}/${Math.round(w.total / n)}`, artist: 'Inner Atlas · BooksAtlas' });
  } catch { /* optional */ }
}

function webTick() {
  const w = web;
  if (!w || w.paused) return;
  fill(w);
  const v = current(w);
  if (!v && w.nextK >= w.total) { stopWeb(); return; }
  if (v && v.k !== w.lastK) { w.lastK = v.k; webMedia(w); notify(); }
}

function startWeb(steps: Web['steps'], stepS: number, rounds: number, volume: number, single: boolean) {
  if (!sharedCtx || sharedCtx.state === 'closed') sharedCtx = new AudioContext({ latencyHint: 'playback' });
  const ctx = sharedCtx;
  void ctx.resume();
  const master = ctx.createGain();
  master.gain.value = level('off', volume);
  master.connect(ctx.destination);
  // A silent looping audio element: it holds the lock-screen controls and keeps the page playing in the background.
  const keepUrl = URL.createObjectURL(new Blob([wavBytes([new Float32Array(8000)], 8000, 'float32')], { type: 'audio/wav' }));
  const keep = new Audio(keepUrl);
  keep.loop = true;
  void keep.play().catch(() => undefined);
  const w: Web = { ctx, master, keep, keepUrl, single, steps, stepS, total: single ? 1 : steps.length * rounds, voices: [], nextK: 0,
    nextStart: ctx.currentTime + 0.05, buffers: new Map(), timer: window.setInterval(webTick, 1000), paused: false, lastK: -1 };
  web = w;
  keep.addEventListener('timeupdate', webTick);
  fill(w);
  webTick();
  try {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('pause', () => webPause(true));
      navigator.mediaSession.setActionHandler('play', () => webPause(false));
      navigator.mediaSession.setActionHandler('stop', () => stopSound());
      navigator.mediaSession.setActionHandler('nexttrack', single ? null : () => webNext());
    }
  } catch { /* optional */ }
}

function webPause(pause: boolean) {
  const w = web;
  if (!w || w.paused === pause) return;
  w.paused = pause;
  // Suspending the context stops its clock, so every scheduled fade and change of tone waits too.
  if (pause) { void w.ctx.suspend(); w.keep.pause(); } else { void w.ctx.resume(); void w.keep.play().catch(() => undefined); }
  try { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = pause ? 'paused' : 'playing'; } catch { /* optional */ }
  notify();
}

/** Next tone: the current one falls silent over FADE_S, and the next begins at that very moment. */
function webNext() {
  const w = web;
  if (!w || w.single) return;
  if (w.paused) webPause(false);
  const v = current(w);
  if (!v || v.start > w.ctx.currentTime) return;
  const at = w.ctx.currentTime + 0.02, end = Math.min(v.end, at + FADE_S);
  if (end < v.end) {
    v.skip.gain.setValueCurveAtTime(DOWN, at, FADE_S);
    try { v.src.stop(end); } catch { /* already stopping */ }
    v.end = end;
  }
  for (const x of w.voices.filter((x) => x.start > w.ctx.currentTime)) { try { x.src.stop(); } catch { /* not started */ } x.src.disconnect(); }
  w.voices = w.voices.filter((x) => x.start <= w.ctx.currentTime);
  w.nextK = v.k + 1;
  w.nextStart = v.end;
  fill(w);
}

function webVolume(volume: number) {
  if (web) web.master.gain.setTargetAtTime(level('off', volume), web.ctx.currentTime, 0.05);
}

function stopWeb() {
  const w = web;
  if (!w) return;
  web = null;
  window.clearInterval(w.timer);
  w.keep.removeEventListener('timeupdate', webTick);
  w.keep.pause();
  URL.revokeObjectURL(w.keepUrl);
  // A short smooth fade (time constant 0.15 s), then everything is let go.
  const now = w.ctx.currentTime;
  w.master.gain.cancelScheduledValues(now);
  w.master.gain.setTargetAtTime(0, now, 0.15);
  for (const v of w.voices) { try { v.src.stop(now + 1.2); } catch { /* already stopping */ } }
  window.setTimeout(() => w.master.disconnect(), 1500);
  if (w.paused) void w.ctx.resume();
  try { if ('mediaSession' in navigator) { navigator.mediaSession.playbackState = 'none'; navigator.mediaSession.setActionHandler('nexttrack', null); } } catch { /* optional */ }
  if (!w.single) notify();
}
