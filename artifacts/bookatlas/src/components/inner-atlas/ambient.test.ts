import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_TONE_HZ, SCHUMANN, THETA, binauralBeat, loopSeconds, pureTone } from './ambient';

/** A stand-in for the browser's audio context: just enough to collect the samples pureTone writes. */
function fakeContext(sampleRate: number) {
  let data = new Float32Array(0);
  const src = { buffer: null as unknown, loop: false };
  return {
    ctx: { sampleRate, createBuffer: (_c: number, n: number) => { data = new Float32Array(n); return { getChannelData: () => data }; }, createBufferSource: () => src } as unknown as BaseAudioContext,
    samples: () => data, src,
  };
}

test('the 432 Hz and 963 Hz tones are pure sines at exactly that frequency, looping without a seam', () => {
  for (const rate of [44_100, 48_000]) {
    for (const hz of Object.values(ALL_TONE_HZ)) {
      const seconds = loopSeconds(hz);
      const f = fakeContext(rate);
      pureTone(f.ctx, hz);
      const x = f.samples();
      assert.equal(x.length, rate * seconds);
      assert.equal(f.src.loop, true);
      // Every sample is sin(2π·f·t), nothing added.
      let worst = 0;
      for (let i = 0; i < x.length; i += 1) worst = Math.max(worst, Math.abs(x[i]! - Math.sin((2 * Math.PI * hz * i) / rate)));
      assert.ok(worst < 1e-6, `${hz} Hz at ${rate}: off by ${worst}`);
      // Exactly hz whole cycles: the sample after the last one is the first again, so the loop has no click.
      assert.ok(Math.abs(Math.sin((2 * Math.PI * hz * x.length) / rate) - x[0]!) < 1e-6);
      // Rising zero crossings count the cycles: exactly hz per second.
      let crossings = 0;
      for (let i = 1; i < x.length; i += 1) if (x[i - 1]! < 0 && x[i]! >= 0) crossings += 1;
      assert.equal(crossings + (x[x.length - 1]! < 0 && x[0]! >= 0 ? 1 : 0), Math.round(hz * seconds));
    }
  }
});

test('the theta beat is a pure 200 Hz tone left and 206 Hz right (a 6 Hz beat), looping without a seam', () => {
  const rate = 48_000;
  const ch: Float32Array[] = [];
  const src = { buffer: null as unknown, loop: false };
  const ctx = { sampleRate: rate, createBuffer: (c: number, n: number) => { for (let k = 0; k < c; k += 1) ch.push(new Float32Array(n)); return { getChannelData: (k: number) => ch[k]! }; }, createBufferSource: () => src } as unknown as BaseAudioContext;
  binauralBeat(ctx, THETA.left, THETA.right);
  assert.equal(THETA.right - THETA.left, 6);
  assert.equal(src.loop, true);
  for (const [k, hz] of [[0, THETA.left], [1, THETA.right]] as const) {
    let worst = 0;
    for (let i = 0; i < rate; i += 1) worst = Math.max(worst, Math.abs(ch[k]![i]! - Math.sin((2 * Math.PI * hz * i) / rate)));
    assert.ok(worst < 1e-6);
  }
});

test('WAV files: the header is right, float32 keeps the samples exactly, 24-bit rounds them by at most one step', async () => {
  const { soundSamples, wavBytes, toneSamples } = await import('./ambient');
  const x = toneSamples(528, 48_000, 1);
  for (const [format, bytes] of [['float32', 4], ['pcm24', 3]] as const) {
    const w = wavBytes([x], 48_000, format);
    const v = new DataView(w.buffer);
    const text = (o: number) => String.fromCharCode(...w.slice(o, o + 4));
    assert.deepEqual([text(0), text(8), text(12), text(36)], ['RIFF', 'WAVE', 'fmt ', 'data']);
    assert.equal(v.getUint16(20, true), format === 'float32' ? 3 : 1);
    assert.equal(v.getUint32(24, true), 48_000);
    assert.equal(v.getUint32(40, true), x.length * bytes);
    let worst = 0;
    for (let i = 0; i < x.length; i += 1) {
      const got = format === 'float32' ? v.getFloat32(44 + i * 4, true) : (((w[44 + i * 3]! | (w[45 + i * 3]! << 8) | (w[46 + i * 3]! << 16)) << 8) >> 8) / 8_388_607;
      worst = Math.max(worst, Math.abs(got - x[i]!));
    }
    assert.ok(worst <= (format === 'float32' ? 0 : 1 / 8_388_607 + 1e-12), `${format}: ${worst}`);
  }
  // Ten seconds (playback) and one minute (download) hold whole cycles of every tone and both beats.
  for (const id of ['136.1', 'schumann', 'theta', '1111'] as const) {
    for (const seconds of [10, 60]) {
      for (const c of soundSamples(id, 44_100, seconds)) assert.equal(c.length, 44_100 * seconds);
    }
  }
});

test('every tone and beat holds whole cycles in the 10 s playback loop and the 60 s download, and the labels match', async () => {
  const { soundSamples, soundName } = await import('./ambient');
  for (const id of [...Object.keys(ALL_TONE_HZ), 'theta', 'schumann'] as const) {
    const hzs = id === 'theta' ? [THETA.left, THETA.right] : id === 'schumann' ? [SCHUMANN.left, SCHUMANN.right] : [ALL_TONE_HZ[id as keyof typeof ALL_TONE_HZ]];
    for (const seconds of [10, 60]) for (const hz of hzs) assert.ok(Math.abs(hz * seconds - Math.round(hz * seconds)) < 1e-9, `${id} ${hz} Hz in ${seconds} s`);
    assert.equal(soundSamples(id as never, 8_000, 10).length, hzs.length);
  }
  assert.equal(Number((SCHUMANN.right - SCHUMANN.left).toFixed(6)), 7.8);
  assert.match(soundName('schumann'), /7\.8 Hz/);
  assert.match(soundName('theta'), /6 Hz/);
  assert.equal(Math.min(...Object.values(ALL_TONE_HZ)), 111);
  assert.equal(Math.max(...Object.values(ALL_TONE_HZ)), 1111);
  assert.equal(Object.keys(ALL_TONE_HZ).length, 22);
});

test('Tone Journey fades follow a raised cosine: silent at the start, full at the end, never stepping back', async () => {
  const { raisedCosine, journeySteps } = await import('./ambient');
  assert.equal(raisedCosine(0), 0);
  assert.equal(raisedCosine(1), 1);
  assert.ok(Math.abs(raisedCosine(0.5) - 0.5) < 1e-12);
  for (let x = 0; x < 1; x += 0.01) assert.ok(raisedCosine(x + 0.01) >= raisedCosine(x));
  assert.deepEqual(journeySteps('down', false).slice(0, 2), ['1111', '999']);
  assert.deepEqual(journeySteps('up', true).slice(-2), ['schumann', 'theta']);
  // From 174 Hz (grounding and comfort) up to 1111 Hz: 19 tones.
  const up = journeySteps('up', false);
  assert.equal(up.length, 19);
  assert.equal(up[0], '174');
  assert.equal(up[up.length - 1], '1111');
  assert.ok(up.every((id, i) => i === 0 || ALL_TONE_HZ[id as keyof typeof ALL_TONE_HZ] > ALL_TONE_HZ[up[i - 1] as keyof typeof ALL_TONE_HZ]));
  assert.deepEqual(journeySteps('down', false).slice(-1), ['174']);
});

/** Runs a journey against a fake audio element and clock. `volumeSettable` false is an iPhone. */
async function runJourney(volumeSettable: boolean, screenOff = false) {
  let now = 1_000_000;
  const realNow = Date.now;
  Date.now = () => now;
  const intervals = new Map<number, () => void>();
  let nextId = 1;
  const g = globalThis as Record<string, unknown>;
  const saved = { Audio: g.Audio, window: g.window };
  const srcs: string[] = [];
  let audio: { src: string; loop: boolean; volume: number; listeners: Record<string, () => void> } | null = null;
  g.Audio = class {
    src = ''; loop = false; listeners: Record<string, () => void> = {}; v = 1;
    get volume() { return this.v; }
    set volume(x: number) { if (volumeSettable) this.v = x; }
    constructor() { audio = this; }
    addEventListener(k: string, fn: () => void) { this.listeners[k] = fn; }
    removeEventListener() { /* */ }
    play() { srcs.push(this.src); return Promise.resolve(); }
    pause() { /* */ }
  };
  g.window = { setInterval: (fn: () => void) => { intervals.set(nextId, fn); return nextId++; }, clearInterval: (id: number) => intervals.delete(id), setTimeout: () => 1 };
  const origCreate = URL.createObjectURL, origRevoke = URL.revokeObjectURL;
  let n = 0;
  URL.createObjectURL = () => `blob:${n++}`;
  URL.revokeObjectURL = () => undefined;
  // Moves the clock on in 20 ms steps, running the timers as a browser would.
  const advance = (ms: number) => { for (let t = 0; t < ms; t += 20) { now += 20; [...intervals.values()].forEach((fn) => fn()); } };
  try {
    const { startJourney, journeyInfo } = await import('./ambient');
    const order: string[] = [];
    const volumes: number[] = [];
    startJourney(['432', '528'], 1, 2, 0.5);
    const a = audio!;
    for (let k = 0; k < 4; k += 1) {
      const info = journeyInfo()!;
      order.push(`${info.round}:${info.id}`);
      assert.equal(a.loop, true); // one seamless loop for the whole of the tone
      const srcsBefore = srcs.length;
      advance(1_000); volumes.push(a.volume);
      advance(55_000);
      assert.equal(srcs.length, srcsBefore, 'no file swapped while a tone sounds');
      if (volumeSettable && !screenOff) {
        assert.ok(Math.abs(a.volume - 0.5) < 1e-9, 'full chosen level after the fade-in');
        advance(2_000); // 58 s: a third of the way through the fade-out
        assert.ok(a.volume < 0.5 && a.volume > 0);
        advance(2_100); // 60.1 s: silent, next tone started
      } else {
        advance(4_000); // 60 s: the clock says done; the tone ends with its pass
        assert.equal(a.loop, false);
        a.listeners.ended!();
      }
    }
    return { order, volumes, done: journeyInfo() === null, files: srcs.length };
  } finally {
    Date.now = realNow; URL.createObjectURL = origCreate; URL.revokeObjectURL = origRevoke;
    g.Audio = saved.Audio; g.window = saved.window;
  }
}

test('Tone Journey with volume control: every tone in order and round, 3 s raised-cosine fades, one file per tone', async () => {
  const r = await runJourney(true);
  assert.deepEqual(r.order, ['1:432', '1:528', '2:432', '2:528']);
  assert.equal(r.done, true);
  assert.equal(r.files, 4);
  // About 1 s into a 3 s raised-cosine fade-in: about a quarter of the chosen level (0.5).
  for (const v of r.volumes) assert.ok(v > 0.1 && v < 0.2, `fade-in at about 1 s: ${v}`);
});

test('Tone Journey on an iPhone (no volume control): tones end on a whole pass, then the next starts from zero', async () => {
  const r = await runJourney(false);
  assert.deepEqual(r.order, ['1:432', '1:528', '2:432', '2:528']);
  assert.equal(r.done, true);
  assert.equal(r.files, 4);
});

test('the all-tones download holds 22 tones and 2 beats as seamless 24-bit 48 kHz loops', async () => {
  const { allTonesFiles } = await import('./ambient');
  const files = allTonesFiles(1);
  const names = Object.keys(files);
  assert.equal(names.length, 24);
  assert.equal(names[0], '01 111 Hz pure tone.wav');
  assert.equal(names[23], '24 Theta beat 6 Hz (200-206 Hz).wav');
  const v = new DataView(files[names[0]!]!.buffer);
  assert.equal(v.getUint32(24, true), 48_000);
  assert.equal(v.getUint16(34, true), 24);
});

test('phones and tablets get the audio element (it keeps playing with the screen off); computers get Web Audio', async () => {
  const { isPhoneOrTablet } = await import('./ambient');
  const phones = [
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
    'Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  ];
  for (const ua of phones) assert.equal(isPhoneOrTablet(ua, 5), true, ua);
  // iPadOS presents itself as a Mac, but with touch.
  assert.equal(isPhoneOrTablet('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', 5), true);
  assert.equal(isPhoneOrTablet('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', 0), false);
  assert.equal(isPhoneOrTablet('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 0), false);
});

test('Tone Journey with the screen off: no volume fades (timers are slowed); tones end on a whole pass instead', async () => {
  const g = globalThis as Record<string, unknown>;
  const savedDoc = g.document;
  g.document = { hidden: true };
  try {
    // Volume can be set (Android), but the screen is off: the iPhone-style hand-over is used.
    const r = await runJourney(true, true);
    assert.deepEqual(r.order, ['1:432', '1:528', '2:432', '2:528']);
    assert.equal(r.done, true);
    assert.equal(r.files, 4);
  } finally { g.document = savedDoc; }
});
