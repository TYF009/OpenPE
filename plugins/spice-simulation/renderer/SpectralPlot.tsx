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
    [quantity, setQuantity] = useState('Peak amplitude');
  const [bin, setBin] = useState(0);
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
  const axisUnit =
    quantity === 'PSD' ? unit + '²/Hz' : quantity === 'Bin mean square' ? unit + '²' : unit;
  const data =
      quantity === 'PSD'
        ? s.psd
        : quantity === 'Bin mean square'
          ? s.psd.map((v) => v * s.dfHz)
          : s.amplitude,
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
      <label>
        Inspect frequency bin
        <input
          type="number"
          min={0}
          max={last}
          value={Math.min(bin, last)}
          onChange={(e) =>
            setBin(Math.max(0, Math.min(last, Math.trunc(Number(e.target.value) || 0))))
          }
        />
      </label>
      <output aria-live="polite">
        {Math.min(bin, last) * s.dfHz} Hz · {data[Math.min(bin, last)]} {axisUnit}
      </output>
      <strong>
        {quantity} · {axisUnit}
      </strong>
      <div>
        <label>
          <input type="checkbox" checked={log} onChange={(e) => setLog(e.target.checked)} /> Log
          frequency
        </label>
        <label>
          Quantity
          <select value={quantity} onChange={(e) => setQuantity(e.target.value)}>
            {['Peak amplitude', 'Bin mean square', 'PSD'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      <svg
        viewBox="0 0 1000 100"
        preserveAspectRatio="none"
        role="img"
        aria-label="One-sided spectrum"
      >
        {[0, 1, 2, 3, 4].map((tick) => (
          <g key={tick} stroke="var(--line-soft)">
            <line
              x1={tick * 250}
              x2={tick * 250}
              y1="0"
              y2="100"
              vectorEffect="non-scaling-stroke"
            />
            <line
              y1={tick * 25}
              y2={tick * 25}
              x1="0"
              x2="1000"
              vectorEffect="non-scaling-stroke"
            />
          </g>
        ))}{' '}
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
      <div className="simulation-frequency-ticks">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <span key={t}>{fmt((log ? last ** t : last * t) * s.dfHz)}</span>
        ))}
      </div>{' '}
      <div>
        {fmt(log ? s.dfHz : 0)}–{fmt(s.rateHz / 2)} Hz · vertical 0–{fmt(max)} {axisUnit}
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
      <div className="inst-colour-scale">
        <span>−80 dB</span>
        <i />
        <span>0 dB</span>
      </div>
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
