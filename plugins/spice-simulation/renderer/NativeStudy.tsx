import { useEffect, useRef, useState } from 'react';
type Param = { ref: string; libId: string; value: string };
type Axis = {
  ref: string;
  kind: 'list' | 'range';
  values: string;
  min: string;
  max: string;
  steps: string;
  tolerance: string;
};
type Row = {
  point: number[];
  status: string;
  message?: string;
  evidence?: { mean: number; unit: string; peakToPeak: number };
  passes?: boolean;
  overlay?: [number, number][];
};
type Report = {
  cases: number[][];
  runs: Row[];
  spec: { mode: string };
  unstarted: number;
  percentiles: { p: number; value: number | null }[];
};
const newAxis = (): Axis => ({
  ref: '',
  kind: 'list',
  values: '',
  min: '',
  max: '',
  steps: '3',
  tolerance: '5',
});
const fmt = (v: number) => Number(v.toPrecision(6));
function Curves({
  series,
  label,
  xUnit,
  yUnit,
}: {
  series: number[][][];
  label: string;
  xUnit: string;
  yUnit: string;
}) {
  const pts = series.flat();
  if (!pts.length) return null;
  const x = pts.map((p) => p[0]),
    y = pts.map((p) => p[1]),
    lo = Math.min(...x),
    hi = Math.max(...x),
    bot = Math.min(...y),
    top = Math.max(...y);
  return (
    <figure>
      <figcaption>{label}</figcaption>
      <svg viewBox="0 0 620 120" role="img" aria-label={label}>
        <path stroke="currentColor" fill="none" d="M2 1V118H618" />
        {series.map((line, i) => (
          <g key={i} stroke={'hsl(' + ((i * 67 + 200) % 360) + ' 65% 52%)'}>
            <polyline
              fill="none"
              points={line
                .map(
                  ([x, y]) =>
                    3 +
                    (612 * (x - lo)) / (hi - lo || 1) +
                    ',' +
                    (116 - (112 * (y - bot)) / (top - bot || 1)),
                )
                .join(' ')}
            />
            {line.length === 1 && (
              <circle
                cx={3 + (612 * (line[0][0] - lo)) / (hi - lo || 1)}
                cy={116 - (112 * (line[0][1] - bot)) / (top - bot || 1)}
                r="2"
              />
            )}
          </g>
        ))}
      </svg>
      <small>
        {fmt(lo)}–{fmt(hi)} {xUnit} · {fmt(bot)}–{fmt(top)} {yUnit}
      </small>
    </figure>
  );
}
export default function NativeStudy({
  fileId,
  traces,
}: {
  fileId: string;
  traces: { vector: string; unit: string }[];
}) {
  const [params, setParams] = useState<Param[]>([]),
    [axes, setAxes] = useState<Axis[]>([newAxis()]),
    [mode, setMode] = useState('grid'),
    [vector, setVector] = useState(traces[0]?.vector ?? ''),
    [minimum, setMinimum] = useState('0'),
    [seed, setSeed] = useState('209'),
    [count, setCount] = useState('6'),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [report, setReport] = useState<Report | null>(null),
    [progress, setProgress] = useState<{
      finished: number;
      total: number;
      status: string;
      rows?: Row[];
    } | null>(null);
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    const api = window.openpe;
    if (api?.waveformStudy)
      api
        .waveformStudy({ action: 'parameters', fileId })
        .then((list) => {
          if (alive.current) setParams(list);
        })
        .catch((e) => {
          if (alive.current) setMessage(e.message);
        });
    return () => {
      alive.current = false;
      void api?.waveformStudy?.({ action: 'cancel', fileId }).catch(() => {});
    };
  }, [fileId]);
  function update(i: number, patch: Partial<Axis>) {
    setAxes(axes.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  }
  async function run() {
    const api = window.openpe;
    if (!api || busy) return;
    const number = (s: string) => {
      if (!s.trim() || !Number.isFinite(Number(s)))
        throw Error('Enter a finite number in each active field.');
      return Number(s);
    };
    let timer: ReturnType<typeof setInterval> | undefined;
    try {
      const spec = {
        mode,
        axes: axes.map((a) => {
          if (!a.ref) throw Error('Select each component.');
          return mode === 'uniform'
            ? { ref: a.ref, tolerance: number(a.tolerance) / 100 }
            : a.kind === 'list'
              ? { ref: a.ref, values: a.values.split(',').map(number) }
              : { ref: a.ref, min: number(a.min), max: number(a.max), steps: number(a.steps) };
        }),
        vector,
        minimumMean: number(minimum),
        ...(mode === 'uniform' ? { seed: number(seed), count: number(count) } : {}),
      };
      setReport(null);
      setBusy(true);
      setMessage('Choose an evidence directory outside the project.');
      setProgress(null);
      timer = setInterval(() => {
        void api
          .waveformStudy({ action: 'status', fileId })
          .then((p) => {
            if (alive.current && p) setProgress(p);
          })
          .catch(() => {});
      }, 300);
      const result = await api.waveformStudy({ action: 'run', fileId, spec });
      if (alive.current) {
        setReport(result?.report ?? null);
        setMessage(
          result
            ? 'Saved study.json, study.html and isolated cases in ' + result.name + '.'
            : 'Study cancelled.',
        );
      }
    } catch (e) {
      if (alive.current) setMessage(e instanceof Error ? e.message : 'Study failed.');
    } finally {
      clearInterval(timer);
      if (alive.current) setBusy(false);
    }
  }
  const unit = traces.find((t) => t.vector === vector)?.unit ?? '',
    done = report?.runs.filter((r) => r.status === 'complete') ?? [];
  const groups = new Map<number, number[][]>();
  for (const r of done) {
    const key = r.point[1] ?? 0;
    groups.set(key, [...(groups.get(key) ?? []), [r.point[0], r.evidence!.mean]]);
  }
  const means = done.map((r) => r.evidence!.mean),
    lo = Math.min(...means),
    hi = Math.max(...means);
  const bins = Array(8).fill(0);
  for (const v of means) bins[Math.min(7, Math.floor((8 * (v - lo)) / (hi - lo || 1)))]++;
  return (
    <details>
      <summary>Design Explorer and Reliability Lab</summary>
      <fieldset
        disabled={busy}
        onChange={() => {
          setReport(null);
          setProgress(null);
          setMessage('');
        }}
      >
        <label>
          Study type
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="grid">Design Explorer · parameter sweep</option>
            <option value="uniform">Reliability Lab · independent uniform tolerances</option>
          </select>
        </label>
        {axes.map((a, i) => (
          <fieldset key={i}>
            <legend>Parameter {i + 1}</legend>
            <label>
              Component
              <select value={a.ref} onChange={(e) => update(i, { ref: e.target.value })}>
                <option value="">Select component</option>
                {params.map((p) => (
                  <option key={p.ref} value={p.ref}>
                    {p.ref} · {p.value}
                  </option>
                ))}
              </select>
            </label>
            {mode === 'uniform' ? (
              <label>
                Tolerance (± %)
                <input
                  value={a.tolerance}
                  onChange={(e) => update(i, { tolerance: e.target.value })}
                />
              </label>
            ) : (
              <>
                <label>
                  Values
                  <select
                    value={a.kind}
                    onChange={(e) => update(i, { kind: e.target.value as Axis['kind'] })}
                  >
                    <option value="list">Discrete list</option>
                    <option value="range">Linear range</option>
                  </select>
                </label>
                {a.kind === 'list' ? (
                  <label>
                    Comma-separated SI values
                    <input
                      value={a.values}
                      onChange={(e) => update(i, { values: e.target.value })}
                    />
                  </label>
                ) : (
                  (['min', 'max', 'steps'] as const).map((k) => (
                    <label key={k}>
                      {k}
                      <input value={a[k]} onChange={(e) => update(i, { [k]: e.target.value })} />
                    </label>
                  ))
                )}
              </>
            )}
          </fieldset>
        ))}
        <button
          type="button"
          onClick={() => {
            setAxes(axes.length === 1 ? [...axes, newAxis()] : axes.slice(0, 1));
            setReport(null);
          }}
        >
          {axes.length === 1 ? 'Add second parameter' : 'Remove second parameter'}
        </button>
        {mode === 'uniform' && (
          <>
            <label>
              Random seed
              <input value={seed} onChange={(e) => setSeed(e.target.value)} />
            </label>
            <label>
              Sample count
              <input value={count} onChange={(e) => setCount(e.target.value)} />
            </label>
          </>
        )}
        <label>
          Measurement signal
          <select value={vector} onChange={(e) => setVector(e.target.value)}>
            {traces.map((t) => (
              <option key={t.vector}>{t.vector}</option>
            ))}
          </select>
        </label>
        <label>
          Minimum mean ({unit})
          <input value={minimum} onChange={(e) => setMinimum(e.target.value)} />
        </label>
        <p>
          Saved native circuit · default transient settings · final 20% interval · up to 32 cases.
          Each case and both reports are saved in a new study directory.
        </p>
        <button type="button" disabled={!params.length} onClick={run}>
          Run and export study
        </button>
      </fieldset>
      {!params.length && <p>Studies require a saved, supported ideal switching circuit.</p>}
      {busy && (
        <button
          type="button"
          onClick={() =>
            void window.openpe
              ?.waveformStudy({ fileId, action: 'cancel' })
              .catch((e) => setMessage(e.message))
          }
        >
          Cancel study
        </button>
      )}
      <p role="status">
        {busy && progress
          ? progress.finished + ' / ' + progress.total + ' · ' + progress.status
          : message}
      </p>
      {busy &&
        progress?.rows?.map((r, i) => (
          <div key={i}>
            {i + 1} · {r.point.map(fmt).join(', ')} · {r.status}
          </div>
        ))}
      {report && (
        <>
          <table>
            <caption>Native study results · final interval</caption>
            <thead>
              <tr>
                <th>Case</th>
                <th>Parameters (SI)</th>
                <th>Mean ({unit})</th>
                <th>Peak–peak ({unit})</th>
                <th>Outcome</th>
              </tr>
            </thead>
            <tbody>
              {report.cases.map((p, i) => {
                const r = report.runs[i];
                return (
                  <tr key={i}>
                    <th>{i + 1}</th>
                    <td>{p.map(fmt).join(', ')}</td>
                    <td>{r?.evidence && fmt(r.evidence.mean)}</td>
                    <td>{r?.evidence && fmt(r.evidence.peakToPeak)}</td>
                    <td>
                      {r?.status === 'complete'
                        ? r.passes
                          ? 'Pass'
                          : 'Fail'
                        : (r?.message ?? r?.status ?? 'Unstarted')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Curves
            series={done.map((r) => r.overlay ?? [])}
            label="Waveform overlays · case order"
            xUnit="s"
            yUnit={unit}
          />
          {report.spec.mode === 'grid' ? (
            <Curves
              series={[...groups.values()].map((g) => g.sort((a, b) => a[0] - b[0]))}
              label="Interval mean by first parameter"
              xUnit={axes[0].ref + ' (SI)'}
              yUnit={unit}
            />
          ) : (
            !!done.length && (
              <>
                <table>
                  <caption>Distribution of completed interval means</caption>
                  <tbody>
                    {bins.map((n, i) => (
                      <tr key={i}>
                        <td>
                          {fmt(lo + (i * (hi - lo)) / 8)}–{fmt(lo + ((i + 1) * (hi - lo)) / 8)}{' '}
                          {unit}
                        </td>
                        <td>{n} cases</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p>
                  {report.percentiles
                    .map(
                      (p) =>
                        'P' +
                        Math.round(100 * p.p) +
                        ' ' +
                        (p.value === null ? 'Unavailable' : fmt(p.value) + ' ' + unit),
                    )
                    .join(' · ')}
                </p>
              </>
            )
          )}
        </>
      )}
    </details>
  );
}
