import test from 'node:test';
import assert from 'node:assert/strict';
import { createResponseMeasurement } from '../plugins/spice-simulation/host/spice-response.mjs';
const close = (a: number | null, b: number) => assert.ok(a !== null && Math.abs(a - b) < 1e-12);
function calculate(points: number[][]) {
  const meter = createResponseMeasurement({ initial: 0, target: 1, tolerance: 0.1 });
  for (let i = 1; i < points.length; i++)
    meter.segment(points[i - 1][0], points[i][0], points[i - 1][1], points[i][1]);
  return meter.finish();
}
test('resolved trapezoid gives analytical period, duty and transition durations', () => {
  const pts = [
    [0, 0],
    [1, 1],
    [2, 1],
    [3, 0],
    [4, 0],
    [5, 1],
    [6, 1],
    [7, 0],
    [8, 0],
    [9, 1],
  ];
  const r = calculate(pts);
  assert.equal(r.cycles, 2);
  close(r.periodS, 4);
  close(r.frequencyHz, 0.25);
  close(r.duty, 0.5);
  close(r.riseTimeS, 0.8);
  close(r.fallTimeS, 0.8);
  close(r.observedSettlingS, 8.9);
  close(r.endpointError, 0);
  close(r.overshootRatio, 0);
  close(r.undershootRatio, 0);
});
test('step ringing uses the last band entry, and a partial cycle has undefined frequency', () => {
  const r = calculate([
    [3, -0.2],
    [4, 1.2],
    [5, 0.8],
    [6, 1],
  ]);
  close(r.overshootRatio, 0.2);
  close(r.undershootRatio, 0.2);
  close(r.observedSettlingS, 2.5);
  assert.equal(r.periodS, null);
  assert.equal(r.frequencyHz, null);
  assert.equal(r.duty, null);
  assert.equal(
    calculate([
      [0, 0],
      [1, 0.75],
    ]).observedSettlingS,
    null,
  );
  assert.equal(
    calculate([
      [0, 0.4],
      [1, 1],
    ]).riseTimeS,
    null,
  );
  assert.throws(
    () => createResponseMeasurement({ initial: 1, target: 1, tolerance: 0.1 }),
    /distinct/,
  );
});

test('negative target and a final sample on the inclusive settling boundary', () => {
  const meter = createResponseMeasurement({ initial: 0, target: -1, tolerance: 0.1 });
  meter.segment(2, 3, 0, -1);
  meter.segment(3, 4, -1, -1.1);
  const result = meter.finish();
  close(result.fallTimeS, 0.8);
  close(result.observedSettlingS, 0.9);
  assert.equal(result.riseTimeS, null);
});

test('an interrupted rise restarts at its next lower crossing and counts a threshold plateau once', () => {
  const result = calculate([[0, 0], [1, 0.6], [2, 0], [3, 0.1], [4, 0.1], [5, 0.9]]);
  close(result.riseTimeS, 2);
  assert.equal(result.cycles, 1);
});
