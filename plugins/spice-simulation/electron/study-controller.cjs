const { readNativeProject } = require('../../../electron/native-project.cjs');

function createStudyController({ grants, service, chooseFolder, trusted, isDirty }) {
  let active;
  return async function study(event, options) {
    trusted(event);
    const { fileId, action } = options;
    const design = grants.get(fileId);
    if (!design) throw Error('Save the native project before starting a study.');
    if (action === 'status') return active?.fileId === fileId ? active.progress : null;
    if (action === 'cancel') {
      if (active?.fileId === fileId) active.controller.abort();
      return null;
    }
    if (isDirty()) throw Error('Save edits before studying the saved circuit.');
    const check = () => {
      trusted(event);
      if (grants.get(fileId) !== design || isDirty())
        throw Error('Saved project changed during study.');
    };
    if (action === 'parameters') {
      const { projectFromNativeFiles } = await import('../../../server/project-format.mjs');
      const { studyParameters } = await import('../host/spice-format.mjs');
      const saved = projectFromNativeFiles(await readNativeProject(design));
      check();
      return studyParameters(saved.schematic);
    }
    if (action !== 'run' || active)
      throw Error('A study is already active or the operation is unsupported.');
    const controller = new AbortController();
    active = {
      fileId,
      controller,
      progress: { finished: 0, total: 0, status: 'Choosing evidence directory' },
    };
    try {
      const selection = await chooseFolder();
      check();
      if (selection.canceled || controller.signal.aborted) return null;
      const { runStudy } = await import('./waveform-study.mjs');
      const { report, root } = await runStudy({
        design,
        parent: selection.filePaths[0],
        spec: options.spec,
        service,
        grants,
        signal: controller.signal,
        check,
        progress: (p) => {
          active.progress = p;
        },
      });
      check();
      return { report, name: require('node:path').basename(root) };
    } finally {
      active = null;
    }
  };
}
module.exports = { createStudyController };
