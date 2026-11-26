import { setImmediate as nextTurn } from 'node:timers/promises';

const cosineWindows = {
  Rectangular: [1],
  Hann: [0.5, -0.5],
  Hamming: [0.54, -0.46],
  Blackman: [0.42, -0.5, 0.08],
};

/** Unnormalized forward radix-2 FFT. Both arrays are private to this analysis. */
function fft(real, imag) {
  const n = real.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n / 2;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) [real[i], real[j]] = [real[j], real[i]];
  }
  for (let size = 2; size <= n; size *= 2) {
    for (let k = 0; k < size / 2; k++) {
      const phase = (-2 * Math.PI * k) / size,
        c = Math.cos(phase),
        s = Math.sin(phase);
      for (let i = k; i < n; i += size) {
        const j = i + size / 2,
          r = c * real[j] - s * imag[j],
          v = s * real[j] + c * imag[j];
        real[j] = real[i] - r;
        imag[j] = imag[i] - v;
        real[i] += r;
        imag[i] += v;
      }
    }
  }
}

function transform(samples, rate, window) {
  const n = samples.length,
    real = new Float64Array(n),
    imag = new Float64Array(n);
  let sum = 0,
    energy = 0;
  for (let i = 0; i < n; i++) {
    const w = cosineWindows[window].reduce(
      (a, c, k) => a + c * Math.cos((2 * Math.PI * k * i) / n),
      0,
    );
    real[i] = samples[i] * w;
    sum += w;
    energy += w * w;
  }
  fft(real, imag);
  const amplitude = [],
    psd = [];
  for (let k = 0; k <= n / 2; k++) {
    const factor = k === 0 || k === n / 2 ? 1 : 2;
    const mag = Math.hypot(real[k], imag[k]);
    amplitude.push((factor * mag) / sum);
    psd.push((factor * mag * mag) / (rate * energy));
  }
  if ([...amplitude, ...psd].some((v) => !Number.isFinite(v)))
    throw Error('Spectrum exceeds numerical range.');
  return { amplitude, psd, coherentGain: sum / n, enbwHz: (rate * energy) / (sum * sum) };
}

/** Samples on [start,end); native segments arrive in time order after reader validation. */
export function createSpectrum(config, start, end) {
  if (
    !config ||
    Object.keys(config).sort().join(',') !== 'count,fundamentalHz,window' ||
    ![256, 512, 1024, 2048, 4096].includes(config.count) ||
    !Object.hasOwn(cosineWindows, config.window) ||
    !(
      config.fundamentalHz === null ||
      (Number.isFinite(config.fundamentalHz) && config.fundamentalHz > 0)
    ) ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end <= start
  )
    throw Error('Choose a finite spectral interval and supported FFT settings.');
  const n = config.count,
    dt = (end - start) / n,
    rate = 1 / dt,
    df = rate / n;
  if (!(dt > 0 && Number.isFinite(rate) && start + dt > start))
    throw Error('Spectral sampling interval exceeds floating-point resolution.');
  const points = new Float64Array(n);
  let index = 0,
    maxGap = 0,
    minGap = Infinity,
    segments = 0;
  return {
    segment(left, right, a, b, nativeGap) {
      maxGap = Math.max(maxGap, nativeGap);
      minGap = Math.min(minGap, nativeGap);
      segments++;
      while (index < n) {
        const t = start + index * dt;
        if (t > right) break;
        if (t < left) throw Error('Native samples do not cover the spectral grid.');
        points[index++] = a + (b - a) * ((t - left) / (right - left));
      }
    },
    async finish(origin, signal) {
      signal?.throwIfAborted();
      if (index !== n || segments < 4) throw Error('Insufficient native coverage for spectrum.');
      let offset = 0;
      for (const value of points) offset += value / n;
      for (let i = 0; i < n; i++) points[i] -= offset;
      const spectrum = transform(points, rate, config.window);
      const amp = spectrum.amplitude,
        peaks = [];
      for (let k = 1; k <= n / 2; k++)
        if (amp[k] > amp[k - 1] && (k === n / 2 || amp[k] >= amp[k + 1])) peaks.push(k);
      peaks.sort((a, b) => amp[b] - amp[a]);
      const strongest = peaks[0];
      const f = config.fundamentalHz ?? (strongest ? strongest * df : null);
      const k0 = f === null ? 0 : Math.round(f / df);
      const usable = Math.min(n / 2, Math.floor(0.5 / maxGap / df + 1e-9));
      const harmonics = [];
      if (f !== null && k0 > 0 && k0 <= usable) {
        for (let h = 1; h <= 32 && Math.round((h * f) / df) <= usable; h++) {
          const k = Math.round((h * f) / df);
          harmonics.push({ order: h, bin: k, hz: k * df, amplitude: amp[k] });
        }
      }
      // Bin-amplitude THD is eligible only for an explicitly identified coherent fundamental.
      const coherent = config.fundamentalHz !== null && Math.abs(f / df - k0) < 1e-7 && k0 >= 4;
      const thd =
        coherent && harmonics.length >= 2 && amp[k0] > 64 * Number.EPSILON * Math.max(...amp)
          ? Math.hypot(
              ...harmonics.slice(1).map((h) => h.amplitude * (h.bin === n / 2 ? Math.SQRT2 : 1)),
            ) / amp[k0]
          : null;
      const frames = [],
        frameSize = 128,
        hop = 64;
      for (let i = 0; i + frameSize <= n; i += hop) {
        await nextTurn();
        signal?.throwIfAborted();
        frames.push(transform(points.subarray(i, i + frameSize), rate, config.window).psd);
      }
      return {
        ...spectrum,
        window: config.window,
        count: n,
        rateHz: rate,
        dfHz: df,
        dc: origin + offset,
        maxGapS: maxGap,
        minGapS: minGap,
        nativeSegments: segments,
        usableHz: usable * df,
        fundamentalHz: f,
        estimated: config.fundamentalHz === null,
        peaks: peaks.slice(0, 12),
        harmonics,
        thd,
        frames,
        frameSize,
        hop,
        method: 'uniform-linear-demeaned-fft-v1',
      };
    },
  };
}
