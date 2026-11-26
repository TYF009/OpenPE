/** Optional step-response and periodic measurements on clipped linear segments.
 * Levels and tolerance use the selected trace unit. The observation starts at startS.
 */
export function createResponseMeasurement({ initial, target, tolerance }) {
  const span = target - initial;
  if (![initial, target, tolerance, span].every(Number.isFinite) || span === 0 || tolerance <= 0)
    throw new Error(
      'Choose distinct finite reference levels and a positive absolute settling tolerance.',
    );
  const low = Math.min(initial, target),
    high = Math.max(initial, target);
  const lower = low + 0.1 * (high - low),
    upper = low + 0.9 * (high - low);
  const middle = low + (high - low) / 2;
  let firstRise,
    lastRise,
    cycles = 0,
    highTime = 0,
    completeHighTime = 0;
  let riseStart,
    fallStart,
    riseTime = null,
    fallTime = null;
  let lastOutside,
    finalValue,
    minimum = Infinity,
    maximum = -Infinity;
  let firstTime;
  return {
    segment(left, right, a, b) {
      firstTime ??= left;
      const cross = (level) => left + (right - left) * ((level - a) / (b - a));
      const up = (level) => a < level && b >= level;
      const down = (level) => a > level && b <= level;
      if (up(lower)) riseStart = cross(lower);
      if (down(lower)) riseStart = undefined;
      if (up(upper) && riseStart !== undefined && riseTime === null)
        riseTime = cross(upper) - riseStart;
      if (down(upper)) fallStart = cross(upper);
      if (up(upper)) fallStart = undefined;
      if (down(lower) && fallStart !== undefined && fallTime === null)
        fallTime = cross(lower) - fallStart;
      if (up(middle)) {
        const t = cross(middle);
        if (firstRise === undefined) firstRise = t;
        else {
          cycles++;
          completeHighTime += highTime;
        }
        lastRise = t;
        highTime = right - t;
      } else if (firstRise !== undefined) {
        if (a >= middle && b >= middle) highTime += right - left;
        else if (a >= middle && b < middle) highTime += cross(middle) - left;
      }
      const bandLow = target - tolerance,
        bandHigh = target + tolerance;
      if (b < bandLow || b > bandHigh) lastOutside = right;
      else if (a < bandLow || a > bandHigh) lastOutside = cross(a < bandLow ? bandLow : bandHigh);
      minimum = Math.min(minimum, a, b);
      maximum = Math.max(maximum, a, b);
      finalValue = b;
    },
    finish() {
      const elapsed = lastRise - firstRise;
      const period = cycles > 0 ? elapsed / cycles : null;
      const result = {
        periodS: period,
        frequencyHz: period === null ? null : 1 / period,
        duty: cycles > 0 ? completeHighTime / elapsed : null,
        cycles,
        riseTimeS: riseTime,
        fallTimeS: fallTime,
        overshootRatio: Math.max(0, maximum - high) / (high - low),
        undershootRatio: Math.max(0, low - minimum) / (high - low),
        observedSettlingS:
          finalValue >= target - tolerance && finalValue <= target + tolerance
            ? (lastOutside ?? firstTime) - firstTime
            : null,
        endpointError: target - finalValue,
      };
      if (Object.values(result).some((value) => value !== null && !Number.isFinite(value)))
        throw new Error('Response measurement exceeds numerical range.');
      return result;
    },
  };
}
