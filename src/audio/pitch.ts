// First strong autocorrelation peak in a comfortable vocal range, ignoring quiet frames.
export function pitch(data: Float32Array, rate: number) {
  const half = Math.floor(data.length / 2);
  let power = 0;
  for (let j = 0; j < half; j++) power += data[j] * data[j];
  if (power / half < 0.00012) return null;
  let previous = 0;
  for (let lag = Math.floor(rate / 780); lag < Math.min(half, rate / 75); lag++) {
    let dot = 0,
      energy = 0;
    for (let j = 0; j < half; j++) {
      dot += data[j] * data[j + lag];
      energy += data[j + lag] ** 2;
    }
    const corr = (2 * dot) / (power + energy);
    if (previous > 0.83 && corr < previous) return 69 + 12 * Math.log2(rate / (lag - 1) / 440);
    previous = corr;
  }
  return null;
}
export function quantize(samples: number[][], simple: boolean) {
  const medians = samples.map((values) =>
    values.length < 2 ? null : [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)],
  );
  const notes = medians.filter((n) => n !== null);
  if (!notes.length) return null;
  const center = notes.reduce((a, b) => a + b, 0) / notes.length;
  const scale = simple ? [60, 64, 67] : [60, 62, 64, 67, 69, 72];
  return medians.map((n) =>
    n === null
      ? null
      : scale.reduce((a, b) =>
          Math.abs(b - ((simple ? 64 : 66) + n - center)) <
          Math.abs(a - ((simple ? 64 : 66) + n - center))
            ? b
            : a,
        ),
  );
}
