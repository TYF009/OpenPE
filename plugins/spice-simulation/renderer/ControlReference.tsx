import { useState } from 'react';
import { rcTransfer } from '../domain/rc-response';

export default function ControlReference() {
  const [fields, setFields] = useState(['1000', '100', '10', '100000']);
  const [r, nf, lo, hi] = fields.map(Number);
  const valid =
    [r, nf, lo, hi].every((x) => Number.isFinite(x) && x >= 1e-9 && x <= 1e12) && hi > lo;
  const curve = valid
    ? Array.from({ length: 129 }, (_, i) => rcTransfer(r, nf * 1e-9, lo * (hi / lo) ** (i / 128)))
    : [];
  return (
    <div className="inst-layout">
      <aside>
        <h3>RC reference</h3>

        <p>
          Ideal AC voltage source, series resistor and unloaded shunt capacitor. Output is measured
          across the capacitor. Magnitude is relative to the input voltage. Loop margins are
          unavailable for this passive transfer.
        </p>
        {['Resistance (Ω)', 'Capacitance (nF)', 'Start frequency (Hz)', 'End frequency (Hz)'].map(
          (label, i) => (
            <label key={label}>
              {label}
              <input
                type="number"
                value={fields[i]}
                onChange={(e) => setFields(fields.map((v, j) => (i === j ? e.target.value : v)))}
              />
            </label>
          ),
        )}
      </aside>
      <main>
        <h2>Unloaded RC response</h2>
        {valid ? (
          <>
            <p>
              −3 dB corner {Number((1 / (2 * Math.PI * r * nf * 1e-9)).toPrecision(6))} Hz · phase
              −45° at corner
            </p>
            {(['db', 'phase'] as const).map((key) => {
              const bottom = key === 'db' ? Math.min(-3, Math.floor(curve[128].db)) : -90;
              return (
                <figure key={key}>
                  <figcaption>
                    {key === 'db' ? 'Magnitude (dB re 1 V/V)' : 'Phase (degrees)'} · {bottom} to 0
                  </figcaption>
                  <svg viewBox="0 0 420 88" role="img" aria-label={key + ' versus log frequency'}>
                    <path d="M1 1V84H419" fill="none" stroke="currentColor" />
                    {valid &&
                      1 / (2 * Math.PI * r * nf * 1e-9) >= lo &&
                      1 / (2 * Math.PI * r * nf * 1e-9) <= hi && (
                        <path
                          stroke="currentColor"
                          strokeDasharray="3 3"
                          d={
                            'M' +
                            (2 +
                              (416 * Math.log(1 / (2 * Math.PI * r * nf * 1e-9) / lo)) /
                                Math.log(hi / lo)) +
                            ' 1v83'
                          }
                        />
                      )}
                    <polyline
                      fill="none"
                      stroke="currentColor"
                      points={curve
                        .map((v, i) => 2 + (i * 416) / 128 + ',' + (2 + (80 * v[key]) / bottom))
                        .join(' ')}
                    />
                  </svg>
                  <small>
                    {lo} Hz — logarithmic frequency — {hi} Hz
                  </small>
                </figure>
              );
            })}
          </>
        ) : (
          <p role="status">Enter positive values within range and an increasing frequency sweep.</p>
        )}
      </main>
      <aside>
        <h3>Reference model</h3>
        <p>H(jω) = 1 / (1 + jωRC)</p>
        {valid && <p>At cutoff: −3.0103 dB · −45°</p>}
      </aside>
    </div>
  );
}
