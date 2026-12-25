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
