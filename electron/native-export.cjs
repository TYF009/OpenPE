const path = require('node:path');
const { assertContainedPath, canonicalDirectory } = require('../server/host-path.cjs');

async function destinationGuard(file) {
  const message = 'Choose a regular export file without linked directories.';
  const rooted = await canonicalDirectory(path.dirname(file), { message });
  await assertContainedPath(rooted, file, { message, kind: 'file', allowMissing: true });
  return { message, parentCanonical: rooted.canonical };
}

async function savePrepared(
  output,
  definition,
  isCurrent,
  { showSaveDialog, atomicWrite, fileGrants },
) {
  isCurrent();
  const result = await showSaveDialog({
    title: 'Export ' + definition.label,
    buttonLabel: 'Export',
    defaultPath: output.name,
    filters: [{ name: definition.label, extensions: [definition.extension] }],
  });
  isCurrent();
  if (result.canceled || !result.filePath) return null;
  if (!path.isAbsolute(result.filePath)) throw new Error('Invalid export destination.');
  const file = path.resolve(
    path.extname(result.filePath)
      ? result.filePath
      : result.filePath + (definition.requiredSuffix ?? '.' + definition.extension),
  );
  if (
    !(definition.requiredSuffix
      ? file.toLowerCase().endsWith(definition.requiredSuffix)
      : path.extname(file).toLowerCase() === '.' + definition.extension)
  )
    throw new Error('Choose a .' + definition.extension + ' export file.');
  const guard = await destinationGuard(file);
  const check = async () => {
    isCurrent();
    if (fileGrants.owners(file).length)
      throw new Error('Export cannot overwrite an open project source.');
    await destinationGuard(file);
    isCurrent();
  };
  await check();
  await atomicWrite(file, Buffer.from(output.bytes), check, {
    parentCanonical: guard.parentCanonical,
    message: guard.message,
  });
  return { name: path.basename(file), format: definition.id };
}
function createNativeExport({
  parseProject,
  exportProjectFile,
  projectExportFormats,
  showSaveDialog,
  atomicWrite,
  fileGrants,
}) {
  let pending = false;
  return async (options, isCurrent = () => {}) => {
    if (pending) return null;
    pending = true;
    try {
      if (
        !options ||
        typeof options !== 'object' ||
        Array.isArray(options) ||
        Object.keys(options).some((key) => !['source', 'name', 'format'].includes(key)) ||
        typeof options.source !== 'string' ||
        typeof options.name !== 'string' ||
        options.name.length > 200
      )
        throw new Error('Invalid export request.');
      const definition = projectExportFormats.find((entry) => entry.id === options.format);
      if (!definition) throw new Error('Unsupported export format.');
      const project = parseProject(options.source);
      const output = exportProjectFile(project, options.format, options.name);
      return await savePrepared(output, definition, isCurrent, {
        showSaveDialog,
        atomicWrite,
        fileGrants,
      });
    } finally {
      pending = false;
    }
  };
}

function createEvidenceExport({ measure, showSaveDialog, atomicWrite, fileGrants }) {
  let busy = false;
  return async (options, isCurrent) => {
    if (busy) return null;
    if (
      !options ||
      Object.keys(options).sort().join(',') !== 'context,format,requests' ||
      !['json', 'html'].includes(options.format) ||
      !Array.isArray(options.requests) ||
      !options.requests.length ||
      options.requests.length > 32
    )
      throw Error('Invalid evidence export.');
    const context = options.context;
    if (!context || Object.keys(context).sort().join(',') !== 'config,fileId,receipt,source')
      throw Error('Invalid evidence context.');
    const granted = fileGrants.location(context.fileId);
    if (!granted) throw Error('Save the project before exporting evidence.');
    const check = () => {
      isCurrent();
      if (fileGrants.location(context.fileId) !== granted)
        throw Error('The project grant changed.');
    };
    busy = true;
    try {
      const results = [];
      for (const request of options.requests) {
        check();
        results.push(
          await measure({
            fileId: context.fileId,
            source: context.source,
            config: context.config,
            measurementReceipt: context.receipt,
            request,
          }),
        );
      }
      check();
      const report = JSON.stringify({ format: 'openpe-analysis-evidence-v1', results }, null, 2);
      const escape = (value) =>
        String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const html = options.format === 'html';
      const content = html
        ? '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;"><title>OpenPE waveform evidence</title><h1>Waveform analysis</h1><table><tr><th>Signal</th><th>Interval (s)</th><th>Mean</th><th>RMS</th><th>Native rows</th></tr>' +
          results
            .map(
              (r) =>
                '<tr><td>' +
                escape(r.vector) +
                '</td><td>' +
                r.startS +
                ' – ' +
                r.endS +
                '</td><td>' +
                r.mean +
                ' ' +
                escape(r.unit) +
                '</td><td>' +
                r.rms +
                ' ' +
                escape(r.unit) +
                '</td><td>' +
                r.sampleCount +
                '</td></tr>',
            )
            .join('') +
          '</table><h2>Reproducibility record</h2><pre>' +
          escape(report) +
          '</pre>'
        : report;
      const suffix = '.wavelab.' + options.format;
      return await savePrepared(
        { name: 'analysis' + suffix, bytes: Buffer.from(content) },
        {
          id: options.format,
          label: 'Waveform evidence',
          extension: options.format,
          requiredSuffix: suffix,
        },
        check,
        { showSaveDialog, atomicWrite, fileGrants },
      );
    } finally {
      busy = false;
    }
  };
}
module.exports = { createNativeExport, createEvidenceExport };
