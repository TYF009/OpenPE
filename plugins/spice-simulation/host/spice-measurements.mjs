import { readNativeSpiceRows } from './spice-raw.mjs';

/** Host-only. The caller supplies the accepted run's host-resolved raw file.
 * @param {string} file
 * @param {import('../domain/spice').SpiceDeck} deck
 * @param {{vector: string, startS: number, endS: number}} request
 * @param {AbortSignal} [signal]
 */
export async function measureNativeInterval(file, deck, request, signal) {
  const { vector, startS, endS } = request;
  const index = deck.traces.findIndex((trace) => trace.vector === vector);
  if (index < 0) throw new Error('Unknown waveform vector.');
  if (
    !Number.isFinite(startS) ||
    !Number.isFinite(endS) ||
    startS < 0 ||
    endS <= startS ||
    endS > deck.stop
  )
    throw new Error('Invalid measurement interval.');
  let previousTime, previousValue, origin;
  let meanOffset = 0,
    variance = 0,
    minimum = Infinity,
    maximum = -Infinity;
  let coveredEnd = startS;
  const sampleCount = await readNativeSpiceRows(
    file,
    deck,
    (row) => {
      const time = row[0],
        value = row[index + 1];
      if (previousTime === undefined && time > startS) throw new Error('Missing interval start.');
      if (previousTime !== undefined && time > startS && previousTime < endS) {
        const left = Math.max(startS, previousTime),
          right = Math.min(endS, time);
        origin ??= previousValue;
        const slopeDelta = value - previousValue;
        const interpolate = (t) =>
          previousValue - origin + slopeDelta * ((t - previousTime) / (time - previousTime));
        const a = interpolate(left),
          b = interpolate(right);
        const weight = (right - left) / (right - startS);
        const delta = (a + b) / 2 - meanOffset;
        variance =
          (1 - weight) * variance + weight * ((b - a) ** 2 / 12 + (1 - weight) * delta ** 2);
        meanOffset += weight * delta;
        minimum = Math.min(minimum, a, b);
        maximum = Math.max(maximum, a, b);
        coveredEnd = right;
      }
      previousTime = time;
      previousValue = value;
    },
    signal,
  );
  if (coveredEnd !== endS) throw new Error('Missing interval end.');
  const mean = origin + meanOffset,
    acRms = Math.sqrt(variance);
  const metrics = {
    minimum: origin + minimum,
    maximum: origin + maximum,
    mean,
    acRms,
    rms: Math.hypot(mean, acRms),
    peakToPeak: maximum - minimum,
    integral: mean * (endS - startS),
  };
  if (Object.values(metrics).some((v) => !Number.isFinite(v)))
    throw new Error('Measurement exceeds numerical range.');
  return {
    vector,
    unit: deck.traces[index].unit,
    integralUnit: deck.traces[index].unit + '·s',
    startS,
    endS,
    sampleCount,
    method: 'native-piecewise-linear-v1',
    ...metrics,
  };
}
