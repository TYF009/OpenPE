import { useState } from 'react';
export function si(x: number, unit: string) {
  const scale =
    x === 0 ? 0 : Math.max(-12, Math.min(9, 3 * Math.floor(Math.log10(Math.abs(x)) / 3)));
  return (
    Number((x / 10 ** scale).toPrecision(4)) +
    ' ' +
    ({ '-12': 'p', '-9': 'n', '-6': 'µ', '-3': 'm', '0': '', '3': 'k', '6': 'M', '9': 'G' }[
      String(scale)
    ] ?? '') +
    unit
  );
}
export default function ScopeDisplay({
  time,
  traces,
  limits,
  cursors,
  levels,
}: {
  time: number[];
  traces: { vector: string; unit: string; values?: number[] }[];
  limits: number[];
  cursors: (number | null)[];
  levels: string[];
}) {
  const [zoom, setZoom] = useState(1),
    [pan, setPan] = useState(0),
    [hover, setHover] = useState<number | null>(null);
  if (time.length < 2) return null;
  function chart(trace: (typeof traces)[number], overview: boolean) {
    const ys = trace.values;
    if (!ys?.length) return null;
    const t0 = overview ? time[0] : Math.max(time[0], limits[0]),
      t1 = overview ? time.at(-1)! : Math.min(time.at(-1)!, limits[1]);
    const span = (t1 - t0) / (overview ? 1 : zoom),
      lo = t0 + (overview ? 0 : pan) * (t1 - t0 - span),
      hi = lo + span;
    if (!(span > 0)) return null;
    const indices = time.flatMap((t, i) => (t >= lo && t <= hi ? [i] : []));
    if (!indices.length) return null;
    let min = Infinity,
      max = -Infinity;
    for (const i of indices) {
      min = Math.min(min, ys[i]);
      max = Math.max(max, ys[i]);
    }
    const xx = (t: number) => 55 + (520 * (t - lo)) / span,
      yy = (v: number) => 12 + (104 * (max - v)) / (max - min || 1);
    const pts: number[] = [];
    const stride = Math.ceil(indices.length / 500);
    for (let j = 0; j < indices.length; j += stride) {
      let a = indices[j],
        b = a;
      for (let k = j; k < Math.min(j + stride, indices.length); k++) {
        const i = indices[k];
        if (ys[i] < ys[a]) a = i;
        if (ys[i] > ys[b]) b = i;
      }
      pts.push(Math.min(a, b), Math.max(a, b));
    }
    const selected =
      hover === null
        ? null
        : indices.reduce((a, b) => (Math.abs(time[a] - hover) < Math.abs(time[b] - hover) ? a : b));
    return (
      <figure key={trace.vector + overview}>
        <figcaption>
          {overview ? 'Full recording' : 'Detail'} · {trace.vector}
        </figcaption>
        <svg
          role="img"
          aria-label={trace.vector + ' versus time'}
          viewBox="0 0 610 145"
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setHover(
              lo +
                span *
                  Math.max(0, Math.min(1, (((e.clientX - r.left) / r.width) * 610 - 55) / 520)),
            );
          }}
          onPointerLeave={() => setHover(null)}
        >
          {Array.from({ length: 6 }, (_, i) => (
            <g key={i}>
              <path className="inst-grid" d={'M' + (55 + i * 104) + ' 12v104'} />
              <text x={55 + i * 104} y="139" textAnchor="middle">
                {si(lo + (span * i) / 5, 's')}
              </text>
            </g>
          ))}
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <path className="inst-grid" d={'M55 ' + (12 + 104 * f) + 'h520'} />
              <text x="51" y={16 + 104 * f} textAnchor="end">
                {si(max - f * (max - min), trace.unit)}
              </text>
            </g>
          ))}
          {overview && (
            <rect
              x={xx(Math.max(lo, limits[0]))}
              y="12"
              height="104"
              width={Math.max(0, xx(Math.min(hi, limits[1])) - xx(Math.max(lo, limits[0])))}
              fill="currentColor"
              opacity=".08"
            />
          )}
          <polyline
            className="inst-trace"
            points={pts.map((i) => xx(time[i]) + ',' + yy(ys[i])).join(' ')}
          />
          {cursors
            .filter((v): v is number => v !== null && v >= lo && v <= hi)
            .map((v, i) => (
              <path
                key={i}
                stroke="currentColor"
                strokeDasharray="3 3"
                d={'M' + xx(v) + ' 12v104'}
              />
            ))}
          {levels
            .slice(0, 2)
            .filter((s) => s.trim() && +s >= min && +s <= max)
            .map((s, i) => (
              <path
                key={i}
                stroke="currentColor"
                strokeDasharray="5 4"
                d={'M55 ' + yy(+s) + 'h520'}
              />
            ))}
          {selected !== null && (
            <circle cx={xx(time[selected])} cy={yy(ys[selected])} r="3" fill="currentColor" />
          )}
        </svg>
        <label>
          Inspect {overview ? 'overview' : 'detail'} sample · {trace.vector}
          <input
            type="range"
            min={0}
            max={indices.length - 1}
            value={selected === null ? 0 : indices.indexOf(selected)}
            aria-valuetext={
              si(time[selected ?? indices[0]], 's') +
              ' · ' +
              si(ys[selected ?? indices[0]], trace.unit)
            }
            onFocus={() => setHover(time[selected ?? indices[0]])}
            onChange={(e) => setHover(time[indices[Number(e.target.value)]])}
          />
        </label>
        <small>
          {selected !== null
            ? si(time[selected], 's') + ' · ' + si(ys[selected], trace.unit)
            : 'Time (s) · ' + trace.unit}
        </small>
      </figure>
    );
  }
  return (
    <>
      {traces[0] && chart(traces[0], true)}
      <label>
        Detail zoom
        <select value={zoom} onChange={(e) => setZoom(+e.target.value)}>
          {[1, 2, 4, 8, 16].map((x) => (
            <option key={x} value={x}>
              {x}×
            </option>
          ))}
        </select>
      </label>
      {zoom > 1 && (
        <label>
          Pan
          <input
            type="range"
            min="0"
            max="1"
            step=".01"
            value={pan}
            onChange={(e) => setPan(+e.target.value)}
          />
        </label>
      )}
      {traces.map((t) => chart(t, false))}
    </>
  );
}
