import test from 'node:test';
import assert from 'node:assert/strict';
import { rcTransfer } from '../plugins/spice-simulation/domain/rc-response';
test('RC reference at pole and frequency decades', () => {
  const fc = 1 / (2 * Math.PI * 1000 * 100e-9);
  const pole = rcTransfer(1000, 100e-9, fc);
  assert.ok(Math.abs(pole.real - 0.5) < 1e-15 && Math.abs(pole.imaginary + 0.5) < 1e-15);
  assert.ok(Math.abs(pole.phase + 45) < 1e-12 && Math.abs(pole.db + 3.01029995664) < 1e-11);
  assert.ok(rcTransfer(1000, 100e-9, 100 * fc).phase < -89);
  assert.throws(() => rcTransfer(-1, 1, 1));
});
