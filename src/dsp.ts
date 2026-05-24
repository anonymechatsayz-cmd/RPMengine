/**
 * Digital Signal Processing for Acoustic Tachometer
 * Contains pure functions for autocorrelation pitch detection.
 */

export interface DSPResult {
  hz: number;
  confidence: number;
}

/**
 * Applies a simple first-order IIR low-pass filter in-place.
 */
export function applyLowPassFilter(buffer: Float32Array, sampleRate: number, cutoffHz: number) {
  const dt = 1.0 / sampleRate;
  const rc = 1.0 / (2.0 * Math.PI * cutoffHz);
  const alpha = dt / (rc + dt);

  // Apply in-place forward pass
  let y_prev = buffer[0];
  for (let i = 1; i < buffer.length; i++) {
    buffer[i] = y_prev + alpha * (buffer[i] - y_prev);
    y_prev = buffer[i];
  }
}

/**
 * Calculates autocorrelation over a specified lag search range.
 * Uses parabolic interpolation for sub-sample accuracy.
 */
export function autocorrelate(
  buffer: Float32Array,
  sampleRate: number,
  minHz: number,
  maxHz: number
): DSPResult | null {
  const N = buffer.length;

  // 1. Remove DC offset (zero mean)
  let mean = 0;
  for (let i = 0; i < N; i++) {
    mean += buffer[i];
  }
  mean /= N;
  for (let i = 0; i < N; i++) {
    buffer[i] -= mean;
  }

  // 2. Base Energy of the full buffer for normalization constraints
  let r0 = 0;
  for (let i = 0; i < N; i++) {
    r0 += buffer[i] * buffer[i];
  }
  if (r0 === 0) return null;

  // 3. Define lag bounds based on target Hz range
  // maxLag corresponds to lowest frequency
  // minLag corresponds to highest frequency
  const minLag = Math.max(1, Math.floor(sampleRate / maxHz));
  const maxLag = Math.min(N - 2, Math.ceil(sampleRate / minHz));

  let bestLag = -1;
  let bestNormalizedR = 0;
  let bestRPrev = 0;
  let bestRNext = 0;
  let bestRPeak = 0;

  // We only compute r values for the required limits plus 1 on each side
  // for parabolic interpolation.
  const rValues = new Float32Array(maxLag + 2);

  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
    let r = 0;
    const limit = N - lag;
    
    // Core autocorrelation loop
    for (let i = 0; i < limit; i++) {
      r += buffer[i] * buffer[i + lag];
    }
    rValues[lag] = r;

    // We can check peaks one step behind the current calculation
    // to ensure we have the next value available for comparisons
    if (lag >= minLag + 1 && lag <= maxLag + 1) {
      const checkLag = lag - 1;
      const currentR = rValues[checkLag];
      const prevR = rValues[checkLag - 1];
      const nextR = rValues[checkLag + 1];

      // Is it a local peak?
      if (currentR > prevR && currentR > nextR) {
        // Normalize by the theoretical maximum overlapping energy
        // We multiply by N / (N - checkLag) to loosely normalize against the bleeding sample window
        const normalizedR = (currentR / r0) * (N / (N - checkLag));

        if (normalizedR > bestNormalizedR) {
          bestNormalizedR = normalizedR;
          bestLag = checkLag;
          bestRPrev = prevR;
          bestRNext = nextR;
          bestRPeak = currentR;
        }
      }
    }
  }

  if (bestLag === -1) {
    return null;
  }

  // 4. Parabolic interpolation for sub-sample accuracy
  // Finds the true continuous peak of the discrete sequence
  const d = bestRPrev - 2 * bestRPeak + bestRNext;
  let offset = 0;
  if (d !== 0) {
    offset = 0.5 * (bestRPrev - bestRNext) / d;
  }

  const exactLag = bestLag + offset;
  const hz = sampleRate / exactLag;

  // Strict bounds check after interpolation
  if (hz < minHz || hz > maxHz) {
    return null;
  }

  // Cap confidence at 1.0 (approximations can cause slight overflows)
  const confidence = Math.min(1.0, bestNormalizedR);

  return { hz, confidence };
}
