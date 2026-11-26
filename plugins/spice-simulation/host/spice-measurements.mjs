import { createPortMeasurement } from './spice-port-power.mjs';
import { createSpectrum } from './spice-spectrum.mjs';
import { createResponseMeasurement } from './spice-response.mjs';
import { readNativeSpiceRows } from './spice-raw.mjs';

/** Host-only. The caller supplies the accepted run's host-resolved raw file.
 * @param {string} file
 * @param {import('../domain/spice').SpiceDeck} deck
 * @param {{vector: string, startS: number|null, endS: number|null, ports?:{input:import('../domain/measurement').PowerPort,output:import('../domain/measurement').PowerPort}, spectrum?: {count:number,window:string,fundamentalHz:number|null}, response?: {initial:number,target:number,tolerance:number}}} request
 * @param {AbortSignal} [signal]
 * @param {string} [expectedSha256]
 * @returns {Promise<import('../domain/measurement').NativeIntervalMeasurement>}
 */
export async function measureNativeInterval(file, deck, request, signal, expectedSha256) {
  const { vector } = request;
  const full = request.startS === null && request.endS === null;
  let startS = full ? 0 : request.startS;
  let endS = full ? Infinity : request.endS;
  const index = deck.traces.findIndex((trace) => trace.vector === vector);
  if (index < 0) throw new Error('Unknown waveform vector.');
  if (
    !full &&
    (!Number.isFinite(startS) ||
      !Number.isFinite(endS) ||
      startS < 0 ||
      endS <= startS ||
      endS > deck.stop)
  )
    throw new Error('Invalid measurement interval.');
  const spectral =
    request.spectrum === undefined
      ? null
      : createSpectrum(request.spectrum, request.startS, request.endS);
  const response = request.response ? createResponseMeasurement(request.response) : null;
  const power = request.ports === undefined ? null : createPortMeasurement(request.ports, deck);
  let previousRow;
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
      if (full && previousTime === undefined) startS = time;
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
        power?.segment(previousRow, row, left, right);
        spectral?.segment(left, right, a, b, time - previousTime);
        response?.segment(left, right, origin + a, origin + b);
        const weight = (right - left) / (right - startS);
        const delta = (a + b) / 2 - meanOffset;
        variance =
          (1 - weight) * variance + weight * ((b - a) ** 2 / 12 + (1 - weight) * delta ** 2);
        meanOffset += weight * delta;
        minimum = Math.min(minimum, a, b);
        maximum = Math.max(maximum, a, b);
        coveredEnd = right;
      }
      if (power) previousRow = row;
      previousTime = time;
      previousValue = value;
    },
    signal,
    expectedSha256,
  );
  if (full) endS = coveredEnd;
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
    rippleRatio:
      Math.abs(mean) <=
      Number.EPSILON * Math.max(Math.abs(metrics.minimum), Math.abs(metrics.maximum))
        ? null
        : acRms / Math.abs(mean),
    method: 'native-piecewise-linear-v1',
    ...metrics,
    ...(power ? { power: power.finish(endS - startS) } : {}),
    ...(spectral ? { spectrum: await spectral.finish(origin, signal) } : {}),
    ...(response
      ? {
          response: {
            ...response.finish(),
            ...request.response,
            steadyWindowError:
              metrics.minimum >= request.response.target - request.response.tolerance &&
              metrics.maximum <= request.response.target + request.response.tolerance
                ? request.response.target - mean
                : null,
          },
        }
      : {}),
  };
}
