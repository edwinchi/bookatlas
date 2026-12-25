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
