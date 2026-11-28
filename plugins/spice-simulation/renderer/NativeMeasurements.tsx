'use client';
import { useEffect, useRef, useState } from 'react';
import type { NativeIntervalMeasurement } from '../domain/measurement';
import ScopeDisplay, { si } from './ScopeDisplay';
import Dialog from '../../../components/Dialog';
import CopyButton from '../../../components/CopyButton';
import NativeStudy from './NativeStudy';
import StudyInspector from './StudyInspector';
import ControlReference from './ControlReference';
import SpectralPlot from './SpectralPlot';
import { queryNativeEvidence, type MeasurementContext } from './native-analysis';
export type { MeasurementContext } from './native-analysis';
type Evidence = NativeIntervalMeasurement & {
  provenance: { analysis: object };
  rawSha256: string;
  solverVersion: string;
};

export default function NativeMeasurements({
  context,
  vectors: selected,
  time,
  start,
  end,
  cursors,
  viewport,
  traces,
  lossVectors,
}: {
  context?: MeasurementContext;
  vectors: string[];
  time: number[];
  lossVectors?: string[];
  traces?: { vector: string; unit: string; values?: number[] }[];
  start: number;
  end: number;
  cursors: [number | null, number | null];
  viewport?: { min: number; max: number };
}) {
  const [view, setView] = useState('Scope'),
    [signal, setSignal] = useState('');
  const vectors = signal ? [signal] : selected;
  const [internalLosses, setInternalLosses] = useState<string[]>([]);
  const [powerEnabled, setPowerEnabled] = useState(false);
  const [ports, setPorts] = useState({
    input: { voltage: '', current: '', sign: 1 },
    output: { voltage: '', current: '', sign: 1 },
  });
  const [spectral, setSpectral] = useState(false),
    [windowName, setWindowName] = useState('Hann'),
    [count, setCount] = useState(1024),
    [fundamental, setFundamental] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState(false);
  const [levels, setLevels] = useState(['', '', '']);
  const [full, setFull] = useState(true);
  const [bounds, setBounds] = useState([String(start), String(end)]);
  const [results, setResults] = useState<Evidence[]>([]);
  const [exportRecords, setExportRecords] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), [context?.source, context?.receipt]);
  function reset() {
    active.current?.abort();
    active.current = null;
    setBusy(false);
    setResults([]);
    setMessage('');
  }
  async function measure() {
    if (!context) return;
    reset();
    const [startS, endS] = bounds.map(Number);
    if (
      bounds.some((s) => !s.trim()) ||
      !Number.isFinite(startS) ||
      !Number.isFinite(endS) ||
      startS < start ||
      endS > end ||
      startS >= endS
    ) {
      setMessage('Choose an increasing interval within the recorded time range.');
      return;
    }
    const responseEnabled = levels.some((value) => value.trim() !== '');
    const [initial, target, tolerance] = levels.map(Number);
    if (
      responseEnabled &&
      (levels.some((value) => !value.trim()) ||
        ![initial, target, tolerance].every(Number.isFinite) ||
        initial === target ||
        tolerance <= 0 ||
        vectors.length !== 1)
    ) {
      setMessage(
        'For response measurements, select one signal and enter distinct reference levels and a positive tolerance.',
      );
      return;
    }
    const control = new AbortController();
    active.current = control;
    setBusy(true);
    try {
      const rows: Evidence[] = [];
      for (const vector of vectors) {
        rows.push(
          await queryNativeEvidence(
            context,
            {
              vector,
              startS: full && !spectral ? null : startS,
              endS: full && !spectral ? null : endS,
              ...(powerEnabled
                ? {
                    ports: {
                      ...ports,
                      lossVectors: internalLosses.filter(
                        (v) => v !== ports.input.current && v !== ports.output.current,
                      ),
                    },
                  }
                : {}),
              ...(spectral
                ? {
                    spectrum: {
                      window: windowName,
                      count,
                      fundamentalHz: fundamental.trim() ? Number(fundamental) : null,
                    },
                  }
                : {}),
              ...(responseEnabled ? { response: { initial, target, tolerance } } : {}),
            },
            control.signal,
          ),
        );
        control.signal.throwIfAborted();
      }
      setResults(rows);
    } catch (error) {
      if (!control.signal.aborted)
        setMessage(error instanceof Error ? error.message : 'Measurement failed.');
    } finally {
      if (active.current === control) {
        setBusy(false);
        active.current = null;
      }
    }
  }
  const interval = (
    <>
      {' '}
      <div>
        {bounds.map((value, i) => (
          <label key={i}>
            {i ? 'End (s)' : 'Start (s)'}{' '}
            <input
              type="number"
              step="any"
              value={value}
              onChange={(e) => {
                reset();
                setFull(false);
                setBounds(bounds.map((v, j) => (i === j ? e.target.value : v)));
              }}
            />
          </label>
        ))}
      </div>
      <button
        type="button"
        onClick={() => {
          reset();
          setFull(true);
          setBounds([String(start), String(end)]);
        }}
      >
        Full duration
      </button>
      <button
        type="button"
        disabled={cursors.some((v) => v === null)}
        onClick={() => {
          reset();
          setFull(false);
          setBounds([...cursors].sort((a, b) => Number(a) - Number(b)).map(String));
        }}
      >
        Use cursors
      </button>
      {viewport && (
        <button
          type="button"
          onClick={() => {
            reset();
            setFull(false);
            setBounds([String(viewport.min), String(viewport.max)]);
          }}
        >
          Use viewport
        </button>
      )}{' '}
    </>
  );
  const fft = (
    <>
      {' '}
      <label>
        <input
          type="checkbox"
          checked={spectral}
          onChange={(e) => {
            reset();
            setSpectral(e.target.checked);
          }}
        />
        Spectral Lab
      </label>
      {spectral && (
        <div>
          <label>
            Window
            <select
              value={windowName}
              onChange={(e) => {
                reset();
                setWindowName(e.target.value);
              }}
            >
              {['Rectangular', 'Hann', 'Hamming', 'Blackman'].map((w) => (
                <option key={w}>{w}</option>
              ))}
            </select>
          </label>
          <label>
            FFT samples
            <select
              value={count}
              onChange={(e) => {
                reset();
                setCount(Number(e.target.value));
              }}
            >
              {[256, 512, 1024, 2048, 4096].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            Fundamental (Hz)
            <input
              type="number"
              placeholder="Estimate"
              min="0"
              value={fundamental}
              onChange={(e) => {
                reset();
                setFundamental(e.target.value);
              }}
            />
          </label>
        </div>
      )}
    </>
  );
  const port = (
    <>
      {' '}
      <label>
        <input
          type="checkbox"
          checked={powerEnabled}
          onChange={(e) => {
            reset();
            setPowerEnabled(e.target.checked);
          }}
        />
        Power ports
      </label>
      {powerEnabled &&
        (['input', 'output'] as const).map((side) => (
          <fieldset key={side}>
            <legend>{side === 'input' ? 'Input · into converter' : 'Output · into load'}</legend>
            {(['voltage', 'current'] as const).map((field) => (
              <label key={field}>
                {field === 'voltage' ? 'Ground-referenced V' : 'Branch current'}
                <select
                  value={ports[side][field]}
                  onChange={(e) => {
                    reset();
                    setPorts({
                      ...ports,
                      [side]: { ...ports[side], [field]: e.target.value },
                    });
                  }}
                >
                  <option value="">Select trace</option>
                  {traces
                    ?.filter((t) => t.unit === (field === 'voltage' ? 'V' : 'A'))
                    .map((t) => (
                      <option key={t.vector}>{t.vector}</option>
                    ))}
                </select>
              </label>
            ))}
            <label>
              Current direction
              <select
                value={ports[side].sign}
                onChange={(e) => {
                  reset();
                  setPorts({
                    ...ports,
                    [side]: { ...ports[side], sign: Number(e.target.value) },
                  });
                }}
              >
                <option value={1}>As recorded</option>
                <option value={-1}>Reversed</option>
              </select>
            </label>
          </fieldset>
        ))}{' '}
      {powerEnabled && !!lossVectors?.length && (
        <details>
          <summary>Internal modeled losses</summary>
          {lossVectors
            .filter((v) => v !== ports.input.current && v !== ports.output.current)
            .map((v) => (
              <label key={v}>
                <input
                  type="checkbox"
                  checked={internalLosses.includes(v)}
                  onChange={(e) => {
                    reset();
                    setInternalLosses(
                      e.target.checked
                        ? [...internalLosses, v]
                        : internalLosses.filter((id) => id !== v),
                    );
                  }}
                />
                {v}
              </label>
            ))}
        </details>
      )}{' '}
    </>
  );
  const threshold = (
    <>
      {' '}
      <details>
        <summary>Response thresholds</summary>
        {['Initial level', 'Target level', 'Absolute settling tolerance'].map((name, i) => (
          <label key={name}>
            {name} (trace units)
            <input
              type="number"
              step="any"
              value={levels[i]}
              onChange={(e) => {
                reset();
                setLevels(levels.map((v, j) => (j === i ? e.target.value : v)));
              }}
            />
          </label>
        ))}
      </details>
    </>
  );
  const action = (
    <>
      {' '}
      <button type="button" disabled={busy} onClick={measure}>
        Measure
      </button>
      {busy && (
        <button
          type="button"
          onClick={() => {
            reset();
            setMessage('Cancelled.');
          }}
        >
          Cancel
        </button>
      )}
      <div role="status">{busy ? 'Reading native samples…' : message}</div>
    </>
  );
  const exports = (
    <>
      {' '}
      {results.length > 0 && (
        <details>
          <summary>Engineering evidence</summary>
          <p>
            {results.length} verified result(s) · {results[0].solverVersion}
          </p>
          {context &&
            window.openpe?.exportEvidence &&
            (['json', 'html'] as const).map((format) => (
              <button
                type="button"
                key={format}
                onClick={async () => {
                  try {
                    const saved = await window.openpe!.exportEvidence({
                      context,
                      requests: results.map((r) => r.provenance.analysis),
                      format,
                    });
                    if (saved)
                      setExportRecords((records) => [
                        ...records,
                        saved.name + ' · ' + results[0].rawSha256,
                      ]);
                    setMessage(saved ? 'Exported ' + saved.name : 'Export cancelled.');
                  } catch (e) {
                    setMessage(e instanceof Error ? e.message : 'Evidence export failed.');
                  }
                }}
              >
                Export {format.toUpperCase()}
              </button>
            ))}{' '}
          <CopyButton
            label="Copy structured evidence JSON"
            text={JSON.stringify({ format: 'openpe-analysis-evidence-v1', results }, null, 2)}
          />
          <CopyButton
            label="Copy engineering review report"
            text={results
              .map((r) =>
                [
                  'OpenPE waveform analysis',
                  r.vector + ' · ' + r.solverVersion,
                  'Interval ' + r.startS + '–' + r.endS + ' s; ' + r.sampleCount + ' native rows',
                  'Mean ' +
                    r.mean +
                    ' ' +
                    r.unit +
                    '; RMS ' +
                    r.rms +
                    ' ' +
                    r.unit +
                    '; AC RMS ' +
                    r.acRms +
                    ' ' +
                    r.unit,
                  'Native SHA-256 ' + r.rawSha256,
                  JSON.stringify(r, null, 2),
                ].join('\n'),
              )
              .join('\n\n')}
          />
        </details>
      )}{' '}
    </>
  );
  const powerTable = (
    <>
      {' '}
      {results[0]?.power && (
        <section aria-label="Power balance">
          <strong>
            Power balance · {results[0].startS}–{results[0].endS} s
          </strong>
          <p>
            The interval port ratio can exceed 100% during a transient. Steady-state efficiency is
            unavailable.
          </p>
          <table>
            <tbody>
              {Object.entries({
                'Input mean (W)': results[0].power.inputW,
                'Output mean (W)': results[0].power.outputW,
                'Input energy (J)': results[0].power.inputJ,
                'Output energy (J)': results[0].power.outputJ,
                'Input at interval end (W)': results[0].power.inputEndW,
                'Output at interval end (W)': results[0].power.outputEndW,
                'Interval output/input (%)':
                  results[0].power.intervalPowerRatio === null
                    ? null
                    : 100 * results[0].power.intervalPowerRatio,
                'Steady-state efficiency (%)': results[0].power.efficiency,
                'Net port flow (W)': results[0].power.netW,
                'Residual after modeled losses (W)': results[0].power.residualW,
              }).map(([name, v]) => (
                <tr key={name}>
                  <th>{name}</th>
                  <td>{v == null ? 'Unavailable' : String(v)}</td>
                </tr>
              ))}
              {results[0].power.losses?.map((p) => (
                <tr key={p.vector}>
                  <th>{p.vector} loss (W)</th>
                  <td>{p.powerW}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>Stored-energy change and residual after storage require a separate energy audit.</p>
          <p>
            {results[0].power.efficiencyQualification} Net flow includes stored energy and unmodeled
            paths. Loss breakdown requires the exact saved dissipation interval.
          </p>
        </section>
      )}{' '}
    </>
  );
  const spectrum = (
    <>
      {' '}
      {results.map(
        (r) =>
          r.spectrum && (
            <SpectralPlot key={r.vector} s={r.spectrum} unit={r.unit} start={r.startS} />
          ),
      )}
    </>
  );
  const numbers = (
    <>
      {' '}
      {results.map((r) => (
        <table key={r.vector}>
          <caption>
            {r.vector} · {r.solverVersion} · {r.sampleCount} native rows · {r.startS}–{r.endS} s
          </caption>
          <tbody>
            {(
              [
                ['Mean', r.mean, r.unit],
                ['RMS', r.rms, r.unit],
                ['AC RMS', r.acRms, r.unit],
                ['Minimum', r.minimum, r.unit],
                ['Maximum', r.maximum, r.unit],
                ['Peak-to-peak', r.peakToPeak, r.unit],
                ['Integral', r.integral, r.integralUnit],
                ['Ripple (AC RMS / |mean|)', r.rippleRatio, ''],
                ...(r.response
                  ? ([
                      ['Period', r.response.periodS, 's'],
                      ['Frequency', r.response.frequencyHz, 'Hz'],
                      ['Duty', r.response.duty === null ? null : r.response.duty * 100, '%'],
                      ['Rise (10–90%)', r.response.riseTimeS, 's'],
                      ['Fall (90–10%)', r.response.fallTimeS, 's'],
                      ['Above high level', 100 * r.response.overshootRatio, '%'],
                      ['Below low level', 100 * r.response.undershootRatio, '%'],
                      ['Observed settling', r.response.observedSettlingS, 's'],
                      ['Endpoint error', r.response.endpointError, r.unit],
                      ['Steady-window mean error', r.response.steadyWindowError, r.unit],
                    ] as const)
                  : []),
              ] as const
            ).map(([label, value, unit]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{value === null ? 'Undefined' : si(value, unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </>
  );
  const [showConfig, setShowConfig] = useState(true);
  const [showResults, setShowResults] = useState(true);
  const modules = ['Scope', 'Spectrum', 'Power', 'Control', 'Explore', 'Reliability', 'Evidence'];
  const scope = (
    <ScopeDisplay
      time={time}
      traces={(traces ?? []).filter((t) => vectors.includes(t.vector))}
      limits={full ? [start, end] : bounds.map(Number)}
      cursors={cursors}
      levels={levels}
    />
  );
  const workspace = (
    <div className="instrument">
      <nav aria-label="Analysis modules">
        {modules.map((m) => (
          <button key={m} aria-pressed={view === m} onClick={() => setView(m)}>
            {m}
          </button>
        ))}
      </nav>
      {['Scope', 'Spectrum', 'Power', 'Evidence'].includes(view) && (
        <div
          className="inst-layout"
          data-config={view !== 'Spectrum' || showConfig}
          data-results={view !== 'Spectrum' || showResults}
        >
          <aside>
            <h3>Configuration</h3>
            <label>
              Signal
              <select
                value={signal}
                onChange={(e) => {
                  reset();
                  setSignal(e.target.value);
                }}
              >
                <option value="">Scope selection</option>
                {traces?.map((t) => (
                  <option key={t.vector}>{t.vector}</option>
                ))}
              </select>
            </label>
            {view !== 'Evidence' && (
              <>
                {interval}
                {view === 'Scope' ? threshold : view === 'Spectrum' ? fft : port}
                {action}
              </>
            )}
            {view === 'Evidence' && <StudyInspector />}
          </aside>
          <main>
            <h2>
              {view === 'Scope'
                ? 'Waveform inspection'
                : view === 'Spectrum'
                  ? 'Frequency analysis'
                  : view === 'Power'
                    ? 'Port power balance'
                    : 'Measurement record'}
            </h2>
            {view === 'Spectrum' && (
              <div className="inst-inspectors">
                <button aria-expanded={showConfig} onClick={() => setShowConfig(!showConfig)}>
                  Configuration
                </button>
                <button aria-expanded={showResults} onClick={() => setShowResults(!showResults)}>
                  Measurements
                </button>
              </div>
            )}
            {view === 'Scope' ? (
              scope
            ) : view === 'Spectrum' ? (
              <>
                {spectrum}
                {!results.some((r) => r.spectrum) && (
                  <p>Enable Spectral Lab and measure the selected interval.</p>
                )}
                {scope}
              </>
            ) : view === 'Power' ? (
              <>
                {powerTable}
                <details>
                  <summary>Archived Buck energy audit · 1.6–2 ms</summary>
                  <p>
                    Independent reconciliation of the saved 22 µH, 100 µF and 47 µF model. The
                    output capacitor released energy during this interval.
                  </p>
                  <dl>
                    <dt>Input mean (W)</dt>
                    <dd>15.613486296245298</dd>
                    <dt>Output mean (W)</dt>
                    <dd>15.735433982296806</dd>
                    <dt>Interval output/input</dt>
                    <dd>1.0078104072170502</dd>
                    <dt>Steady-state efficiency</dt>
                    <dd>Unavailable (null)</dd>
                    <dt>@d4[id] loss (W)</dt>
                    <dd>0.2422221189867279</dd>
                    <dt>i(vsensesw) loss (W)</dt>
                    <dd>0.022570309901969596</dd>
                    <dt>Stored-energy change (W)</dt>
                    <dd>-0.385813790213605</dd>
                    <dt>Signed unaccounted residual (W)</dt>
                    <dd>-0.0009263247266001473</dd>
                    <dt>Archived waveform SHA-256</dt>
                    <dd>f7765cf6f2b126c57bf5f4d4c38ae36434bb0962ad4ecdfc67727ebf191bd18c</dd>
                  </dl>
                </details>
                {results[0]?.power && (
                  <figure>
                    <figcaption>Mean port power · W</figcaption>
                    {[
                      ['Input', results[0].power.inputW],
                      ['Output', results[0].power.outputW],
                    ].map(([name, w]) => (
                      <div key={name}>
                        <span>
                          {name} · {si(Number(w), 'W')}
                        </span>
                        <svg aria-label={String(name) + ' signed mean power'} viewBox="0 0 400 14">
                          <path stroke="currentColor" d="M200 0v14" />
                          <rect
                            x={
                              Number(w) < 0
                                ? 200 -
                                  (190 * Math.abs(Number(w))) /
                                    Math.max(
                                      1e-30,
                                      Math.abs(results[0].power!.inputW),
                                      Math.abs(results[0].power!.outputW),
                                    )
                                : 200
                            }
                            width={
                              (190 * Math.abs(Number(w))) /
                              Math.max(
                                1e-30,
                                Math.abs(results[0].power!.inputW),
                                Math.abs(results[0].power!.outputW),
                              )
                            }
                            height="12"
                            fill="var(--accent)"
                          />
                        </svg>
                      </div>
                    ))}
                  </figure>
                )}
                {!results[0]?.power && (
                  <p>Select oriented voltage and current ports, then measure.</p>
                )}
              </>
            ) : (
              <>
                {exportRecords.length > 0 && (
                  <details>
                    <summary>Session export records</summary>
                    <ul>
                      {exportRecords.map((record, i) => (
                        <li key={i}>{record}</li>
                      ))}
                    </ul>
                  </details>
                )}
                <h3>Current native measurement</h3>
                <p>
                  Exported files are archived snapshots. Measurement eligibility belongs to the
                  current native run.
                </p>
                {exports}
                {results.map((r) => (
                  <dl key={r.vector}>
                    <dt>Signal</dt>
                    <dd>{r.vector}</dd>
                    <dt>Solver</dt>
                    <dd>{r.solverVersion}</dd>
                    <dt>Interval (s)</dt>
                    <dd>
                      {r.startS}–{r.endS}
                    </dd>
                    <dt>Method</dt>
                    <dd>{r.method}</dd>
                    <dt>Raw SHA-256</dt>
                    <dd>{r.rawSha256}</dd>
                  </dl>
                ))}
              </>
            )}
          </main>
          <aside>
            <h3>Measurements</h3>
            {results.length ? numbers : <p>No measured interval.</p>}
          </aside>
        </div>
      )}
      <div hidden={view !== 'Control'}>
        <ControlReference />
      </div>
      {context &&
        ['Explore', 'Reliability'].map((m) => (
          <div key={m} hidden={view !== m}>
            <NativeStudy
              fileId={context.fileId}
              traces={traces ?? []}
              mode={m === 'Explore' ? 'grid' : 'uniform'}
            />
          </div>
        ))}
      <footer role="status">
        {busy
          ? 'Reading native samples…'
          : message || results[0]?.solverVersion || 'Analysis workspace'}{' '}
        · {vectors.join(', ')} · {si(+bounds[0], 's')} – {si(+bounds[1], 's')}
      </footer>
    </div>
  );
  const panel = open ? (
    <section aria-label="Native waveform measurements" className="simulation-measurement-panel">
      <button onClick={() => setExpanded(true)}>Expand analysis</button>
      {context && vectors.length ? (
        <>
          {interval}
          {fft}
          {port}
          {threshold}
          {action}
          {exports}
          {powerTable}
          {spectrum}
          {numbers}
        </>
      ) : (
        <p>Select a signal with accepted native evidence.</p>
      )}
    </section>
  ) : null;
  return (
    <div className="simulation-measurements">
      <button
        type="button"
        className="dialog-button quiet"
        aria-expanded={open}
        onClick={() => {
          reset();
          setOpen(!open);
        }}
      >
        Measurements
      </button>
      {expanded && open ? (
        <Dialog
          className="instrument-dialog"
          title="Waveform analysis"
          onClose={() => setExpanded(false)}
        >
          {workspace}
        </Dialog>
      ) : (
        panel
      )}
    </div>
  );
}
