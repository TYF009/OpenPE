import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { studyHtml } from './waveform-study-report.mjs';
import {
  projectFromNativeFiles,
  projectNativeFiles,
  serializeProject,
  replaceSchematic,
} from '../../../server/project-format.mjs';
import { atomicWrite } from '../../../server/atomic-write.mjs';
import native from '../../../electron/native-project.cjs';
import { defaultTransient, passiveValue, studyParameters } from '../host/spice-format.mjs';
import containment from '../../../server/host-path.cjs';
export async function runStudy({
  design,
  parent,
  spec,
  service,
  grants,
  signal,
  check = () => {},
  progress = () => {},
}) {
  check();
  if (JSON.stringify(spec).length > 8192) throw Error('Study configuration is too large.');
  const { readNativeProject, writeNativeProject } = native;
  const relativeOutput = path.relative(
    path.dirname(await fs.realpath(design)),
    await fs.realpath(parent),
  );
  if (
    !relativeOutput ||
    !(
      relativeOutput === '..' ||
      relativeOutput.startsWith('..' + path.sep) ||
      path.isAbsolute(relativeOutput)
    )
  )
    throw Error('Choose a study directory outside the native project directory.');
  const original = projectFromNativeFiles(await readNativeProject(path.resolve(design)));
  const supported = studyParameters(original.schematic);
  if (!supported.length) throw Error('Study runner supports the ideal switching profile only.');
  const axes = spec.axes;
  if (
    !Array.isArray(axes) ||
    axes.length < 1 ||
    axes.length > 2 ||
    new Set(axes.map((a) => a.ref)).size !== axes.length
  )
    throw Error('Select one or two distinct passive components.');
  if (typeof spec.vector !== 'string' || !Number.isFinite(spec.minimumMean))
    throw Error('Specify output vector and finite minimumMean.');
  const mc = spec.mode === 'uniform';
  if (!mc && spec.mode !== 'grid') throw Error('Choose grid or uniform.');
  if (
    mc &&
    (!Number.isInteger(spec.count) ||
      spec.count < 2 ||
      spec.count > 32 ||
      !Number.isInteger(spec.seed) ||
      spec.seed < 0 ||
      spec.seed > 0xffffffff)
  )
    throw Error('Choose 2–32 samples and an unsigned 32-bit seed.');
  let state = spec.seed >>> 0;
  function random() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return (state + 0.5) / 4294967296;
  }
  const values = axes.map((a) => {
    const parts = supported.filter((p) => p.ref === a.ref);
    if (parts.length !== 1 || !['Device:R', 'Device:C', 'Device:L'].includes(parts[0].libId))
      throw Error('Choose an unambiguous Device:R, C or L reference.');
    const nominal = passiveValue(parts[0].value, parts[0].libId.slice(-1));
    if (mc) {
      if (!(a.tolerance > 0 && a.tolerance < 1 && Number.isFinite(a.tolerance)))
        throw Error('Specify fractional tolerance between zero and one.');
      return Array.from(
        { length: spec.count },
        () => nominal * (1 + a.tolerance * (2 * random() - 1)),
      );
    }
    let list = a.values;
    if (!list && Number.isInteger(a.steps) && a.steps >= 2 && a.steps <= 32 && a.max > a.min)
      list = Array.from(
        { length: a.steps },
        (_, i) => a.min + ((a.max - a.min) * i) / (a.steps - 1),
      );
    if (
      !Array.isArray(list) ||
      !list.length ||
      list.length > 32 ||
      list.some((v) => !(Number.isFinite(v) && v > 0))
    )
      throw Error('Supply 1–32 positive SI values per axis.');
    return list;
  });
  const cases = mc
    ? values[0].map((_, i) => values.map((v) => v[i]))
    : values.length === 1
      ? values[0].map((v) => [v])
      : values[0].flatMap((x) => values[1].map((y) => [x, y]));
  if (cases.length > 32) throw Error('Study exceeds 32 runs.');
  check();
  signal.throwIfAborted();
  const anchor = await containment.canonicalDirectory(parent, {
    message: 'Choose a regular study directory.',
  });
  const root = await fs.mkdtemp(path.join(path.resolve(parent), 'study-'));
  const runs = [];
  const began = performance.now();
  const rootAnchor = await containment.canonicalDirectory(root, {
    message: 'Study directory changed.',
  });
  async function checkRoot() {
    check();
    await containment.assertContainedPath(anchor, root, {
      message: 'Study directory changed.',
      kind: 'directory',
    });
  }
  progress({ total: cases.length, finished: 0, status: 'Starting' });
  for (const [index, point] of cases.entries()) {
    if (signal.aborted) break;
    await checkRoot();
    const dir = path.join(root, 'run-' + String(index + 1).padStart(2, '0'));
    await fs.mkdir(dir);
    const start = performance.now();
    let caseId;
    try {
      const circuit = structuredClone(original.schematic);
      axes.forEach((axis, i) => {
        const part = circuit.parts.find((p) => p.ref === axis.ref);
        part.value = point[i].toFixed(15).replace(/0+$/, '').replace(/\.$/, '');
        if (Number(part.value) !== point[i] && Math.abs(Number(part.value) / point[i] - 1) > 1e-8)
          throw Error('Component value exceeds supported decimal precision.');
      });
      const project = replaceSchematic(original, circuit);
      const file = path.join(dir, path.basename(design));
      await writeNativeProject(
        file,
        projectNativeFiles(project, path.basename(file)),
        atomicWrite,
        checkRoot,
      );
      const base = {
        source: serializeProject(project),
        fileId: (caseId = grants.create(file)),
        config: defaultTransient(circuit),
      };
      async function post(route, fields = {}) {
        check();
        signal.throwIfAborted();
        const res = await fetch(service.base + '/api/simulation/' + route, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-OpenPE-Token': service.token,
            Accept: 'application/json; native-measurements=1',
          },
          signal: signal,
          body: JSON.stringify({ ...base, ...fields }),
        });
        const body = await res.json();
        if (!res.ok) throw Error(body.error || res.statusText);
        return body;
      }
      const transient = await post('transient');
      const trace = transient.traces.find((t) => t.vector === spec.vector);
      const evidence = await post('measure', {
        measurementReceipt: transient.measurementReceipt,
        request: { vector: spec.vector, startS: base.config.stop * 0.8, endS: base.config.stop },
      });
      runs.push({
        point,
        status: 'complete',
        overlay: transient.time.flatMap((t, i) =>
          i % Math.ceil(transient.time.length / 256) === 0 || i === transient.time.length - 1
            ? [[t, trace.values[i]]]
            : [],
        ),
        evidence,
        passes: evidence.mean >= spec.minimumMean,
        ms: performance.now() - start,
      });
    } catch (e) {
      runs.push({
        point,
        status: signal.aborted ? 'cancelled' : 'failed',
        message: String(e),
        ms: performance.now() - start,
      });
    } finally {
      if (caseId) grants.release(caseId);
    }
    progress({
      total: cases.length,
      finished: index + 1,
      status: runs.at(-1).status,
      rows: runs.map((r) => ({ point: r.point, status: r.status })),
    });
  }

  const completed = runs.filter((r) => r.status === 'complete');
  const sorted = completed.map((r) => r.evidence.mean).sort((a, b) => a - b);
  const percentile = (p) => {
    if (!sorted.length) return null;
    const x = (sorted.length - 1) * p,
      i = Math.floor(x);
    return sorted[i] + (x - i) * (sorted[Math.ceil(x)] - sorted[i]);
  };
  const report = {
    spec,
    cases,
    runs,
    unstarted: cases.length - runs.length,
    percentiles: [0.05, 0.5, 0.95].map((p) => ({ p, value: percentile(p) })),
    elapsedMs: performance.now() - began,
    cpu: os.cpus()[0]?.model,
    hostRssBytes: process.memoryUsage().rss,
  };
  for (const [name, content] of [
    ['study.json', JSON.stringify(report, null, 2)],
    ['study.html', studyHtml(report)],
  ]) {
    await atomicWrite(path.join(root, name), content, checkRoot, {
      parentCanonical: rootAnchor.canonical,
      message: 'Study report destination changed.',
    });
  }
  return { report, root };
}
