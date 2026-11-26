/** Each voltage is referred to simulator ground. A positive oriented input supplies
 * the converter; a positive oriented output delivers energy to the load. */
export function createPortMeasurement(ports, deck) {
  if (
    !ports ||
    !['input,output', 'input,lossVectors,output'].includes(Object.keys(ports).sort().join(','))
  )
    throw Error('Choose explicit input and output ports.');
  const definitions = [ports.input, ports.output].map((port) => {
    if (
      !port ||
      Object.keys(port).sort().join(',') !== 'current,sign,voltage' ||
      ![1, -1].includes(port.sign)
    )
      throw Error('Invalid power port direction.');
    const index = (vector, unit) =>
      deck.traces.findIndex((trace) => trace.vector === vector && trace.unit === unit) + 1;
    const voltage = index(port.voltage, 'V'),
      current = index(port.current, 'A');
    if (!voltage || !current) throw Error('Each port needs a supported voltage and current trace.');
    return { voltage, current, sign: port.sign };
  });
  if (
    definitions[0].voltage === definitions[1].voltage &&
    definitions[0].current === definitions[1].current
  )
    throw Error('Input and output ports must be distinct.');
  if (
    ports.lossVectors !== undefined &&
    (!Array.isArray(ports.lossVectors) ||
      ports.lossVectors.length > 32 ||
      new Set(ports.lossVectors).size !== ports.lossVectors.length ||
      ports.lossVectors.some(
        (vector) =>
          !deck.traces.some((trace) => trace.vector === vector && trace.dissipation) ||
          vector === ports.input.current ||
          vector === ports.output.current,
      ))
  )
    throw Error('Choose modeled internal loss paths distinct from the selected port currents.');
  const energy = [0, 0],
    correction = [0, 0],
    peak = [0, 0],
    endW = [0, 0];
  return {
    segment(prev, row, left, right) {
      const dt = row[0] - prev[0],
        a = (left - prev[0]) / dt,
        b = (right - prev[0]) / dt;
      const value = (col, t) => prev[col] + t * (row[col] - prev[col]);
      definitions.forEach(({ voltage, current, sign }, j) => {
        const v0 = value(voltage, a),
          v1 = value(voltage, b),
          i0 = sign * value(current, a),
          i1 = sign * value(current, b);
        const mid = ((v0 + v1) * (i0 + i1)) / 4;
        // The product of two linear traces is quadratic. Simpson integration is exact here.
        const increment = ((right - left) * (v0 * i0 + 4 * mid + v1 * i1)) / 6;
        const y = increment - correction[j],
          next = energy[j] + y;
        correction[j] = next - energy[j] - y;
        energy[j] = next;
        endW[j] = v1 * i1;
        peak[j] = Math.max(
          peak[j],
          Math.max(Math.abs(v0), Math.abs(v1)) * Math.max(Math.abs(i0), Math.abs(i1)),
        );
      });
    },
    finish(duration) {
      const [inputW, outputW] = energy.map((x) => x / duration);
      if (![...energy, ...peak, ...endW, inputW, outputW, inputW - outputW].every(Number.isFinite))
        throw Error('Power exceeds numerical range.');
      const intervalPowerRatio =
        inputW > Number.EPSILON * peak[0] && outputW >= 0 ? outputW / inputW : null;
      return {
        ports,
        inputW,
        outputW,
        inputJ: energy[0],
        outputJ: energy[1],
        inputEndW: endW[0],
        outputEndW: endW[1],
        intervalPowerRatio: Number.isFinite(intervalPowerRatio) ? intervalPowerRatio : null,
        efficiency: null,
        efficiencyQualification: 'Stored-energy change and periodic steady state are unverified.',
        netW: inputW - outputW,
      };
    },
  };
}
