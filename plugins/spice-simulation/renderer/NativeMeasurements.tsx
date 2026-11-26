'use client';
import { useEffect, useRef, useState } from 'react';
import type { NativeIntervalMeasurement } from '../domain/measurement';
import styles from './NativeMeasurements.module.css';
import { api } from '@/lib/bridge';
import type { TransientConfig } from '../domain/spice';

export type MeasurementContext = {
  receipt: string;
  source: string;
  fileId: string;
  config: TransientConfig;
};
type Evidence = NativeIntervalMeasurement & {
  rawSha256: string;
  solverVersion: string;
};

export default function NativeMeasurements({
  context,
  vectors,
  start,
  end,
  cursors,
}: {
  context?: MeasurementContext;
  vectors: string[];
  start: number;
  end: number;
  cursors: [number | null, number | null];
}) {
  const [open, setOpen] = useState(false);
  const [levels, setLevels] = useState(['', '', '']);
  const [full, setFull] = useState(true);
  const [bounds, setBounds] = useState([String(start), String(end)]);
  const [results, setResults] = useState<Evidence[]>([]);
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
        const response = await api('simulation/measure', {
          method: 'POST',
          signal: control.signal,
          body: JSON.stringify({
            fileId: context.fileId,
            source: context.source,
            config: context.config,
            measurementReceipt: context.receipt,
            request: {
              vector,
              startS: full ? null : startS,
              endS: full ? null : endS,
              ...(responseEnabled ? { response: { initial, target, tolerance } } : {}),
            },
          }),
        });
        rows.push(await response.json());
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
  return (
    <div className={styles.container}>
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
      {open && (
        <section aria-label="Native waveform measurements" className={styles.panel}>
          {!context ? (
            <p>Native evidence is unavailable for this result.</p>
          ) : !vectors.length ? (
            <p>Select a waveform to measure.</p>
          ) : (
            <>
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
              {results.map((r) => (
                <table key={r.vector}>
                  <caption>
                    {r.vector} · {r.solverVersion} · {r.sampleCount} native rows · {r.startS}–
                    {r.endS} s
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
                              [
                                'Duty',
                                r.response.duty === null ? null : r.response.duty * 100,
                                '%',
                              ],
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
                        <td>
                          {value === null ? 'Undefined' : Number(value.toPrecision(7))} {unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </>
          )}
        </section>
      )}
    </div>
  );
}
