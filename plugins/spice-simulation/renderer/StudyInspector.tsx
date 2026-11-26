import { useRef, useState } from 'react';
type Row = { point: number[]; mean: number | null; ripple: number | null; status: string };
type Summary = { rows: Row[]; axes: string[]; vector: string; planned: number; mode: string };
function parseStudy(text: string): Summary {
  const { spec, cases, runs } = JSON.parse(text);
  if (
    !Array.isArray(spec?.axes) ||
    spec.axes.length < 1 ||
    spec.axes.length > 2 ||
    spec.axes.some((a: { ref: string }) => typeof a.ref !== 'string' || a.ref.length > 64) ||
    !['uniform', 'grid'].includes(spec.mode) ||
    typeof spec.vector !== 'string' ||
    spec.vector.length > 100 ||
    !Array.isArray(cases) ||
    cases.length > 32 ||
    !Array.isArray(runs) ||
    runs.length > cases.length
  )
    throw Error('Unsupported study record.');
  const rows: Row[] = runs.map((r) => {
    if (
      !Array.isArray(r.point) ||
      r.point.length !== spec.axes.length ||
      !r.point.every(Number.isFinite) ||
      !['complete', 'failed', 'cancelled'].includes(r.status)
    )
      throw Error('Invalid study point.');
    if (r.status !== 'complete')
      return { point: r.point, mean: null, ripple: null, status: r.status };
    const e = r.evidence;
    if (
      !Number.isFinite(e?.mean) ||
      !Number.isFinite(e?.peakToPeak) ||
      e.vector !== spec.vector ||
      typeof r.passes !== 'boolean'
    )
      throw Error('Incomplete study measurement.');
    return {
      point: r.point,
      mean: e.mean,
      ripple: e.peakToPeak,
      status: r.passes ? 'Pass' : 'Fail',
    };
  });
  return {
    rows,
    planned: cases.length,
    mode: spec.mode,
    axes: spec.axes.map((a: { ref: string }) => a.ref),
    vector: spec.vector,
  };
}
export default function StudyInspector() {
  const generation = useRef(0),
    [study, setStudy] = useState<Summary | null>(null),
    [error, setError] = useState('');
  const fmt = (v: number | null) => (v === null ? '—' : Number(v.toPrecision(6)));
  return (
    <details>
      <summary>Explore · study comparison</summary>
      <label>
        Open local study JSON
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const version = ++generation.current,
              file = e.target.files?.[0];
            if (!file) return;
            try {
              if (file.size > 2_000_000) throw Error('Maximum report size is 2 MB.');
              const result = parseStudy(await file.text());
              if (version !== generation.current) return;
              setStudy(result);
              setError('');
            } catch (err) {
              if (version !== generation.current) return;
              setStudy(null);
              setError(err instanceof Error ? err.message : 'Invalid report.');
            }
          }}
        />
      </label>
      {error && <p role="status">{error}</p>}
      {study && (
        <>
          <p>
            {study.mode === 'grid' ? 'Parameter sweep' : 'Seeded uniform tolerance study'} ·{' '}
            {study.vector} · {study.rows.filter((r) => r.mean !== null).length} of {study.planned}{' '}
            completed
          </p>
          <table>
            <caption>Imported study measurements · SI units</caption>
            <thead>
              <tr>
                {[...study.axes, 'Mean', 'Peak–peak', 'Constraint'].map((label, i) => (
                  <th key={i}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {study.rows.map((r, i) => (
                <tr key={i}>
                  {r.point.map((x, j) => (
                    <td key={j}>{fmt(x)}</td>
                  ))}
                  <td>{fmt(r.mean)}</td>
                  <td>{fmt(r.ripple)}</td>
                  <td>{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </details>
  );
}
