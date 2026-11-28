import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server/index.mjs';
import { createProjectSpiceStore } from '../server/project-spice-files.mjs';
import grantsModule from '../electron/file-grants.cjs';
import { runStudy } from '../plugins/spice-simulation/electron/waveform-study.mjs';
const [design, settings, parent] = process.argv.slice(2);
if (!parent) throw Error('Supply native project, settings JSON and study output directory.');
const spec = JSON.parse(await fs.readFile(settings, 'utf8'));
const grants = new grantsModule.FileGrants();
const service = await startServer({
  dataDir: await fs.mkdtemp(path.join(os.tmpdir(), 'openpe-study-')),
  simulationResultFiles: { forProject: (id) => createProjectSpiceStore(() => grants.get(id)) },
});
const controller = new AbortController();
process.once('SIGINT', () => controller.abort());
try {
  const { root, report } = await runStudy({
    design,
    parent,
    spec,
    grants,
    service,
    signal: controller.signal,
    progress: (p) => console.log(p.finished, '/', p.total, p.status),
  });
  console.log(root);
  if (report.runs.filter((r) => r.status === 'complete').length !== report.cases.length)
    process.exitCode = 1;
} finally {
  service.close();
}
