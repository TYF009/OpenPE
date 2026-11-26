import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpectrum } from '../plugins/spice-simulation/host/spice-spectrum.mjs';

const n = 1024;
function sample(
  fn: (t: number) => number,
  window = 'Hann',
  fundamentalHz: number | null = null,
  irregular = false,
) {
  const engine = createSpectrum({ count: n, window, fundamentalHz }, 0, 1);
  let left = 0;
  for (let i = 1; i <= n; i++) {
    const right = (i + (irregular && i % 2 === 1 ? 0.2 : 0)) / n;
    engine.segment(left, right, fn(left), fn(right), right - left);
    left = right;
  }
  return engine;
}
const near = (x: number, y: number, tol: number) =>
  assert.ok(Math.abs(x - y) <= tol, `${x} vs ${y}, tolerance ${tol}`);
for (const window of ['Rectangular', 'Hann', 'Hamming', 'Blackman']) {
  test(window + ' coherent amplitude, THD and integrated PSD', async () => {
    const s = await sample(
      (t) => 2 * Math.sin(2 * Math.PI * 16 * t) + 0.2 * Math.cos(2 * Math.PI * 32 * t),
      window,
      16,
    ).finish(1e9);
    near(s.amplitude[16], 2, 1e-12);
    near(s.amplitude[32], 0.2, 1e-12);
    assert.notEqual(s.thd, null);
    near(s.thd!, 0.1, 1e-12);
    near(s.psd.reduce((a, b) => a + b) * s.dfHz, 2.02, 1e-12);
    near(s.dc, 1e9, 1e-8);
  });
}
test('noncoherent irregular sampling matches direct DFT of linearly interpolated record', async () => {
  const fn = (t: number) => Math.sin(2 * Math.PI * 17.3 * t);
  const s = await sample(fn, 'Rectangular', null, true).finish(0);
  const x = Array.from({ length: n }, (_, i) =>
    i % 2 === 0 ? fn(i / n) : fn((i - 1) / n) + (fn((i + 0.2) / n) - fn((i - 1) / n)) / 1.2,
  );
  for (const k of [1, 16, 17, 18, 19]) {
    let re = 0,
      im = 0;
    x.forEach((v, i) => {
      re += v * Math.cos((2 * Math.PI * k * i) / n);
      im -= v * Math.sin((2 * Math.PI * k * i) / n);
    });
    near(s.amplitude[k], (2 * Math.hypot(re, im)) / n, 1e-12);
  }
  assert.equal(s.thd, null);
  assert.ok(s.maxGapS > s.minGapS);
});
test('DC, Nyquist, chirp ridge, cancellation and missing coverage', async () => {
  const dc = await sample(() => 0).finish(123);
  assert.equal(dc.dc, 123);
  assert.equal(dc.fundamentalHz, null);
  const ny = await sample((t) => Math.cos(Math.PI * n * t), 'Rectangular').finish(0);
  near(ny.amplitude[n / 2], 1, 1e-12);
  near(ny.psd[n / 2], 1, 1e-12);
  const chirp = await sample((t) => Math.sin(2 * Math.PI * (32 * t + 64 * t * t))).finish(0);
  chirp.frames.forEach((frame: number[], i: number) => {
    const bin = frame.indexOf(Math.max(...frame));
    near((bin * n) / 128, 32 + (128 * (i * 64 + 64)) / n, 8);
  });
  await assert.rejects(sample(() => 0).finish(0, AbortSignal.abort()), /abort/i);
  const partial = createSpectrum({ count: 256, window: 'Hann', fundamentalHz: null }, 0, 1);
  partial.segment(0, 0.3, 1, 1, 0.3);
  await assert.rejects(partial.finish(0), /coverage/);
});

test('THD omits a requested fundamental below transform roundoff', async () => {
  const result = await sample((t) => Math.sin(2 * Math.PI * 32 * t), 'Rectangular', 16).finish(0);
  assert.equal(result.thd, null);
});
