/** Unloaded series-R shunt-C reference, observed across C, ideal source. */
export function rcTransfer(r: number, c: number, hz: number) {
  if (![r, c, hz].every((x) => Number.isFinite(x) && x > 0))
    throw Error('Choose positive finite R, C and frequency.');
  const x = 2 * Math.PI * hz * r * c;
  const gain = 1 / Math.hypot(1, x);
  return {
    real: gain * gain,
    imaginary: -x * gain * gain,
    db: 20 * Math.log10(gain),
    phase: (-Math.atan(x) * 180) / Math.PI,
  };
}
