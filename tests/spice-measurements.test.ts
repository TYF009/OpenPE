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
  assert.equal(result.rippleRatio, result.acRms / Math.abs(result.mean));
  assert.equal(result.minimum, dc + 0.25);
  assert.equal(result.maximum, dc + 0.75);
  assert.equal(result.mean, dc + 0.5);
  assert.equal(result.integral, (dc + 0.5) / 2);
  assert.equal(result.peakToPeak, 0.5);
  assert.ok(Math.abs(result.acRms - 0.5 / Math.sqrt(12)) < 1e-14);
  await assert.rejects(measureNativeInterval(file, deck, request, AbortSignal.abort()), /abort/i);
  await assert.rejects(measureNativeInterval(file, deck, { ...request, startS: 2 }), /interval/);
  data.writeDoubleLE(0.0625, 0);
  for (let i = 0; i < times.length; i++) data.writeDoubleLE(3, 16 * i + 8);
  await writeFile(file, Buffer.concat([header, data]));
  const full = await measureNativeInterval(file, deck, {
    vector: request.vector,
    startS: null,
    endS: null,
  });
  assert.equal(full.startS, 0.0625);
  assert.equal(full.endS, 1);
  assert.equal(full.integral, 3 * (1 - 0.0625));
  assert.equal(full.rms, 3);
  assert.equal(full.rippleRatio, 0);
  const settled = await measureNativeInterval(file, deck, {
    vector: request.vector,
    startS: null,
    endS: null,
    response: { initial: 0, target: 3.125, tolerance: 0.25 },
  });
  assert.equal(settled.response?.steadyWindowError, 0.125);
  assert.equal(settled.response?.observedSettlingS, 0);
  data.writeDoubleLE(0.0625, 16);
  await writeFile(file, Buffer.concat([header, data]));
  await assert.rejects(measureNativeInterval(file, deck, request), /non-monotonic/);
});

test('native interval metrics agree with analytical periodic waveforms', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'openpe-periodic-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'waveforms.raw');
  const deck = {
    stop: 1,
    netlist: '',
    assumptions: [],
    traces: [{ label: 'Current', vector: 'i(v1)', unit: 'A' as const }],
  };
  const request = { vector: 'i(v1)', startS: null, endS: null };
  const fixtures = [
    {
      name: 'asymmetric-time triangle',
      times: [0, 0.125, 1],
      values: [-2, 2, -2],
      rms: 2 / Math.sqrt(3),
      mean: 0,
      tolerance: 1e-14,
    },
    {
      name: 'trapezoidal square with resolved transitions',
      times: [0, 0.24, 0.26, 0.74, 0.76, 1],
      values: [-1, -1, 1, 1, -1, -1],
      rms: Math.sqrt(0.96 + 0.04 / 3),
      mean: 0,
      tolerance: 1e-14,
    },
  ];
  const times = Array.from({ length: 4097 }, (_, i) => i / 4096);
  fixtures.push({
    name: 'two tones on DC',
    times,
    values: times.map((t) => 3 + Math.sin(2 * Math.PI * t) + 0.25 * Math.sin(6 * Math.PI * t)),
    mean: 3,
    rms: Math.sqrt(9 + (1 + 0.25 ** 2) / 2),
    tolerance: 2e-6,
  });
  for (const fixture of fixtures) {
    const header = Buffer.from(
      [
        'Plotname: Transient Analysis',
        'Flags: real',
        'No. Variables: 2',
        'No. Points: ' + fixture.times.length,
        'Variables:',
        '0 time time',
        '1 i(v1) current',
        'Binary:',
        '',
      ].join('\n'),
    );
    const bytes = Buffer.alloc(16 * fixture.times.length);
    fixture.times.forEach((time, i) => {
      bytes.writeDoubleLE(time, 16 * i);
      bytes.writeDoubleLE(fixture.values[i], 16 * i + 8);
    });
    await writeFile(file, Buffer.concat([header, bytes]));
    const value = await measureNativeInterval(file, deck, request);
    assert.ok(Math.abs(value.rms - fixture.rms) < fixture.tolerance, fixture.name);
    assert.ok(Math.abs(value.mean - fixture.mean) < fixture.tolerance, fixture.name);
    assert.equal(value.integralUnit, 'A·s');
  }
});
