import test from 'node:test';
import assert from 'node:assert/strict';
import { createPortMeasurement } from '../plugins/spice-simulation/host/spice-port-power.mjs';
const deck = {
  traces: [
    { unit: 'V', vector: 'vi' },
    { unit: 'A', vector: 'ii' },
    { unit: 'V', vector: 'vo' },
    { unit: 'A', vector: 'io' },
  ],
};
const ports = {
  input: { voltage: 'vi', current: 'ii', sign: -1 },
  output: { voltage: 'vo', current: 'io', sign: 1 },
};
test('signed port energy integrates a clipped quadratic exactly', () => {
  const meter = createPortMeasurement(ports, deck);
  meter.segment([0, 0, 0, 1, 1], [1, 2, -3, 1, 1], 0.25, 0.75);
  const p = meter.finish(0.5);
  assert.equal(p.inputJ, 2 * (0.75 ** 3 - 0.25 ** 3));
  assert.equal(p.outputJ, 0.5);
  assert.equal(p.outputEndW, 1);
  assert.equal(p.intervalPowerRatio, p.outputJ / p.inputJ);
  assert.equal(p.efficiency, null);
  assert.equal(p.netW, p.inputW - p.outputW);
});
test('zero and reversed input leave forward efficiency undefined', () => {
  for (const i of [0, 2]) {
    const meter = createPortMeasurement(ports, deck);
    meter.segment([0, 1, i, 1, 1], [1, 1, i, 1, 1], 0, 1);
    assert.equal(meter.finish(1).intervalPowerRatio, null);
  }
  assert.throws(() => createPortMeasurement({ ...ports, output: ports.input }, deck), /distinct/);
  assert.throws(
    () => createPortMeasurement({ ...ports, input: { ...ports.input, voltage: 'io' } }, deck),
    /voltage/,
  );
});
