import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { measureNativeInterval } from '../plugins/spice-simulation/host/spice-measurements.mjs';

test('native-format fixture integrates a clipped nonuniform ramp above a large DC offset', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'openpe-measure-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'waveforms.raw');
  const times = [0, 0.125, 0.625, 1];
  const data = Buffer.alloc(times.length * 16);
  const dc = 2 ** 40;
  times.forEach((time, i) => {
    data.writeDoubleLE(time, 16 * i);
    data.writeDoubleLE(dc + time, 16 * i + 8);
  });
  const header = Buffer.from(
    'Plotname: Transient Analysis\nFlags: real\nNo. Variables: 2\nNo. Points: 4\nVariables:\n0 time time\n1 v(out) voltage\nBinary:\n',
  );
  await writeFile(file, Buffer.concat([header, data]));
  const deck = {
    netlist: '',
    assumptions: [],
    stop: 1,
    traces: [{ label: 'Output', vector: 'v(out)', unit: 'V' as const }],
  };
  const request = { vector: 'v(out)', startS: 0.25, endS: 0.75 };
  const result = await measureNativeInterval(file, deck, request);
  assert.equal(result.minimum, dc + 0.25);
  assert.equal(result.maximum, dc + 0.75);
  assert.equal(result.mean, dc + 0.5);
  assert.equal(result.integral, (dc + 0.5) / 2);
  assert.equal(result.peakToPeak, 0.5);
  assert.ok(Math.abs(result.acRms - 0.5 / Math.sqrt(12)) < 1e-14);
  await assert.rejects(measureNativeInterval(file, deck, request, AbortSignal.abort()), /abort/i);
  await assert.rejects(measureNativeInterval(file, deck, { ...request, startS: 2 }), /interval/);
});
