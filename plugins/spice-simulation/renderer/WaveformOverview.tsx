'use client';
import { useMemo, useRef } from 'react';
import type { SimulationResult } from '../domain/spice';
import { waveformIndices } from '../domain/waveform';
import type { WaveformAxis } from '../domain/waveform-view';

export default function WaveformOverview({
  result,
  vector,
  axis,
  cursors,
  onInterval,
}: {
  result: SimulationResult;
  vector: string;
  axis: WaveformAxis;
  cursors: (number | null)[];
  onInterval: (axis: WaveformAxis) => void;
}) {
  const drag = useRef<number | null>(null);
  const first = result.time[0],
    last = result.time[result.time.length - 1],
    span = last - first;
  const x = (time: number) => (1000 * (time - first)) / span;
  const points = useMemo(() => {
    const trace = result.traces.find((t) => t.vector === vector);
    if (!trace) return '';
    const ids = waveformIndices(trace.values, 0, result.time.length - 1, 400);
    const vals = ids.map((i) => trace.values[i]),
      min = Math.min(...vals),
      max = Math.max(...vals);
    return ids
      .map((i, k) =>
        [
          (1000 * (result.time[i] - first)) / span,
          max === min ? 16 : 30 - (28 * (vals[k] - min)) / (max - min),
        ].join(','),
      )
      .join(' ');
  }, [result, vector, first, span]);
  function position(el: SVGSVGElement, clientX: number) {
    const box = el.getBoundingClientRect();
    return first + span * Math.max(0, Math.min(1, (clientX - box.left) / box.width));
  }
  return (
    <details className="simulation-overview">
      <summary>Overview · {vector}</summary>
      <svg
        aria-label="Full-record display overview. Drag to select a detail interval."
        viewBox="0 0 1000 32"
        preserveAspectRatio="none"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          drag.current = position(e.currentTarget, e.clientX);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onPointerUp={(e) => {
          const start = drag.current;
          drag.current = null;
          if (start === null) return;
          const end = position(e.currentTarget, e.clientX);
          onInterval({ min: Math.min(start, end), max: Math.max(start, end) });
        }}
      >
        <polyline
          points={points}
          fill="none"
          stroke="currentColor"
          vectorEffect="non-scaling-stroke"
        />
        <rect
          x={x(axis.min)}
          width={x(axis.max) - x(axis.min)}
          y="0"
          height="32"
          fill="var(--accent)"
          fillOpacity=".16"
          stroke="var(--accent)"
          vectorEffect="non-scaling-stroke"
        />
        {cursors.map((t, i) =>
          t === null ? null : (
            <line
              key={i}
              x1={x(t)}
              x2={x(t)}
              y1="0"
              y2="32"
              stroke="var(--text)"
              vectorEffect="non-scaling-stroke"
            />
          ),
        )}
      </svg>
      <div>
        {(['min', 'max'] as const).map((field, i) => (
          <label key={field}>
            {i ? 'End' : 'Start'} · {Number(axis[field].toPrecision(6))} s
            <input
              aria-label={i ? 'Overview end' : 'Overview start'}
              type="range"
              min={first}
              max={last}
              step={span / 10000}
              value={axis[field]}
              onChange={(e) => onInterval({ ...axis, [field]: Number(e.target.value) })}
            />
          </label>
        ))}
        <button
          type="button"
          className="dialog-button quiet"
          onClick={() => onInterval({ min: first, max: last })}
        >
          Full record
        </button>
      </div>
    </details>
  );
}
