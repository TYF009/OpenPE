'use client';
import { useEffect, useRef, useState } from 'react';
import type { NativeIntervalMeasurement } from '../domain/measurement';
type Spectrum = NonNullable<NativeIntervalMeasurement['spectrum']>;
const fmt = (x: number) => Number(x.toPrecision(5));
export default function SpectralPlot({
  s,
  unit,
  start,
}: {
  s: Spectrum;
  unit: string;
  start: number;
}) {
  const [log, setLog] = useState(false),
    [density, setDensity] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current,
      ctx = el?.getContext('2d');
    if (!ctx || !el) return;
    const width = s.frames.length,
      height = s.frames[0].length;
    el.width = width;
    el.height = height;
    const image = ctx.createImageData(width, height);
    const peak = Math.max(...s.frames.map((frame) => Math.max(...frame)));
    s.frames.forEach((frame, x) =>
      frame.forEach((value, k) => {
        const level = peak && value ? Math.max(0, 1 + (10 * Math.log10(value / peak)) / 80) : 0;
        const i = 4 * ((height - 1 - k) * width + x);
        image.data.set(
          [
            Math.round(250 * level),
            Math.round(220 * Math.sqrt(level)),
            Math.round(50 + 80 * level),
            255,
          ],
          i,
        );
      }),
    );
    ctx.putImageData(image, 0, 0);
  }, [s]);
  const data = density ? s.psd : s.amplitude,
    max = Math.max(...data) || 1,
    last = data.length - 1;
  const x = (k: number) =>
    log ? (1000 * Math.log(Math.max(1, k))) / Math.log(last) : (1000 * k) / last;
  const points = data
    .slice(log ? 1 : 0)
    .map((v, i) => [x(i + (log ? 1 : 0)), 96 - (92 * v) / max].join(','))
    .join(' ');
  return (
    <section className="simulation-spectrum" aria-label="Spectral results">
      <strong>
        {density ? 'One-sided PSD' : 'One-sided peak amplitude'} · {density ? unit + '²/Hz' : unit}
      </strong>
      <div>
        <label>
          <input type="checkbox" checked={log} onChange={(e) => setLog(e.target.checked)} /> Log
          frequency
        </label>
        <label>
          <input type="checkbox" checked={density} onChange={(e) => setDensity(e.target.checked)} />{' '}
          PSD
        </label>
      </div>
      <svg
        viewBox="0 0 1000 100"
        preserveAspectRatio="none"
        role="img"
        aria-label="One-sided spectrum"
      >
        <polyline
          fill="none"
          stroke="var(--accent)"
          vectorEffect="non-scaling-stroke"
          points={points}
        />
        {s.harmonics.slice(0, 10).map((h) => (
          <circle
            key={h.order}
            cx={x(h.bin)}
            cy={96 - (92 * data[h.bin]) / max}
            r="3"
            fill="currentColor"
          >
            <title>
              H{h.order} · {fmt(h.hz)} Hz
            </title>
          </circle>
        ))}
      </svg>
      <div>
        {fmt(log ? s.dfHz : 0)}–{fmt(s.rateHz / 2)} Hz · vertical 0–{fmt(max)}{' '}
        {density ? unit + '²/Hz' : unit}
      </div>
      <p>
        {s.window} · {s.count} samples · Δf {fmt(s.dfHz)} Hz · ENBW {fmt(s.enbwHz)} Hz · coherent
        gain {fmt(s.coherentGain)}
      </p>
      <p>
        Mean removed: {fmt(s.dc)} {unit}.{' '}
        {s.estimated ? 'Strongest-bin estimate' : 'Specified fundamental'}:{' '}
        {s.fundamentalHz === null ? 'undefined' : fmt(s.fundamentalHz) + ' Hz'}. THD{' '}
        {s.thd === null ? 'unavailable' : fmt(s.thd * 100) + '%'}.
      </p>
      <details>
        <summary>Peaks and harmonics</summary>
        <p>Peak bins (Hz): {s.peaks.map((k) => fmt(k * s.dfHz)).join(', ') || 'none'}</p>
        <table>
          <tbody>
            {s.harmonics.map((h) => (
              <tr key={h.order}>
                <th>H{h.order}</th>
                <td>{fmt(h.hz)} Hz</td>
                <td>
                  {fmt(h.amplitude)} {unit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <strong>Spectrogram · relative PSD</strong>
      <canvas ref={canvas} aria-label="Time-frequency PSD, relative to maximum, from −80 to 0 dB" />
      <div>
        Frame centres {fmt(start + s.frameSize / (2 * s.rateHz))}–
        {fmt(start + ((s.frames.length - 1) * s.hop + s.frameSize / 2) / s.rateHz)} s · vertical 0–
        {fmt(s.rateHz / 2)} Hz · −80 to 0 dB relative to maximum frame PSD.
      </div>
      <p>
        Native gaps {fmt(s.minGapS)}–{fmt(s.maxGapS)} s. Largest-gap sampling limit{' '}
        {fmt(s.usableHz)} Hz. Linear resampling can attenuate peaks or alias content above the
        analysis Nyquist frequency.
      </p>
    </section>
  );
}
