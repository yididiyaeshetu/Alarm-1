export type PushupPhase = 'hands-check' | 'up' | 'down';

export interface PushupTrackerState {
  phase: PushupPhase;
  reps: number;
  handsPlanted: boolean;
  shoulderDepth: number; // 0 (top) to 1 (bottom near floor)
  baselineShoulderCentroidY: number | null;
  lastTimestampMs: number;
}

export interface FrameMetrics {
  handsMotionRatio: number; // 0..1 how much bottom floor region changed
  handsPresenceRatio: number; // 0..1 non-background contrast in bottom region
  shoulderCentroidY: number; // 0 (top of shoulder zone) to 1 (bottom of shoulder zone)
  shoulderMotionRatio: number; // 0..1 motion in shoulder zone
}

export function createInitialPushupState(): PushupTrackerState {
  return {
    phase: 'hands-check',
    reps: 0,
    handsPlanted: false,
    shoulderDepth: 0,
    baselineShoulderCentroidY: null,
    lastTimestampMs: 0,
  };
}

/**
 * Computes hands-on-floor stability and shoulder vertical centroid from two sequential RGBA frames.
 * Designed for a 64x48 downscaled canvas where:
 * - Shoulder zone: y in [10%, 72%] of frame height
 * - Floor/Hands zone: y in [72%, 98%] of frame height
 */
export function extractFrameMetrics(
  currentRgba: Uint8ClampedArray,
  prevRgba: Uint8ClampedArray | null,
  width: number,
  height: number
): FrameMetrics {
  const shoulderStartY = Math.floor(height * 0.1);
  const shoulderEndY = Math.floor(height * 0.72);
  const handsStartY = shoulderEndY;
  const handsEndY = Math.floor(height * 0.98);

  let handsDiffSum = 0;
  let handsCount = 0;
  let handsContrastCount = 0;

  let shoulderMotionSum = 0;
  let shoulderWeightSum = 0;
  let shoulderWeightedY = 0;
  let shoulderCount = 0;

  for (let y = shoulderStartY; y < handsEndY; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const lum = (currentRgba[idx] * 0.299 + currentRgba[idx + 1] * 0.587 + currentRgba[idx + 2] * 0.114) / 255;
      const prevLum = prevRgba
        ? (prevRgba[idx] * 0.299 + prevRgba[idx + 1] * 0.587 + prevRgba[idx + 2] * 0.114) / 255
        : lum;
      const diff = Math.abs(lum - prevLum);

      if (y >= handsStartY) {
        handsDiffSum += diff;
        handsCount += 1;
        // Edge/shadow presence near floor
        if (lum > 0.12 && lum < 0.88) {
          handsContrastCount += 1;
        }
      } else {
        shoulderMotionSum += diff;
        shoulderCount += 1;
        const relY = (y - shoulderStartY) / Math.max(1, shoulderEndY - shoulderStartY);
        const weight = 0.2 + Math.min(1, diff * 6);
        shoulderWeightSum += weight;
        shoulderWeightedY += relY * weight;
      }
    }
  }

  return {
    handsMotionRatio: handsCount > 0 ? handsDiffSum / handsCount : 0,
    handsPresenceRatio: handsCount > 0 ? handsContrastCount / handsCount : 0,
    shoulderCentroidY: shoulderWeightSum > 0 ? shoulderWeightedY / shoulderWeightSum : 0.3,
    shoulderMotionRatio: shoulderCount > 0 ? shoulderMotionSum / shoulderCount : 0,
  };
}

/**
 * Advances the push-up state machine:
 * 1. Hands must stay planted steady on the floor (low jitter in bottom zone).
 * 2. Shoulder drops down toward floor (depth >= 0.62) -> phase 'down'.
 * 3. Shoulder presses back up (depth <= 0.28) -> counts 1 rep -> phase 'up'.
 */
export function stepPushupTracker(
  prev: PushupTrackerState,
  metrics: FrameMetrics,
  timestampMs: number
): PushupTrackerState {
  // Hands stick steady on the floor when bottom region has presence and isn't wildly shifting
  const handsPlanted = metrics.handsPresenceRatio >= 0.12 && metrics.handsMotionRatio < 0.14;

  // Calibrate top shoulder baseline smoothly when hands first lock or when in 'up'
  let baselineY = prev.baselineShoulderCentroidY;
  if (baselineY === null) {
    baselineY = Math.min(0.45, Math.max(0.15, metrics.shoulderCentroidY));
  } else if (prev.phase === 'up' && metrics.shoulderCentroidY < baselineY) {
    baselineY = baselineY * 0.85 + metrics.shoulderCentroidY * 0.15;
  }

  // Normalized shoulder drop depth (0 at top, 1 when shoulders drop by +0.22 of zone height)
  const rawDepth = (metrics.shoulderCentroidY - baselineY) / 0.22;
  const shoulderDepth = Math.min(1, Math.max(0, rawDepth));

  if (!handsPlanted && prev.phase === 'hands-check') {
    return {
      ...prev,
      handsPlanted: false,
      shoulderDepth,
      baselineShoulderCentroidY: baselineY,
      lastTimestampMs: timestampMs,
    };
  }

  if (prev.phase === 'hands-check') {
    return {
      ...prev,
      phase: 'up',
      handsPlanted: true,
      shoulderDepth,
      baselineShoulderCentroidY: baselineY,
      lastTimestampMs: timestampMs,
    };
  }

  // Require at least 350ms between phase transitions to avoid noise double-counts
  const elapsed = timestampMs - prev.lastTimestampMs;

  if (prev.phase === 'up' && handsPlanted && shoulderDepth >= 0.62 && elapsed >= 250) {
    return {
      ...prev,
      phase: 'down',
      handsPlanted,
      shoulderDepth,
      baselineShoulderCentroidY: baselineY,
      lastTimestampMs: timestampMs,
    };
  }

  if (prev.phase === 'down' && handsPlanted && shoulderDepth <= 0.28 && elapsed >= 350) {
    return {
      ...prev,
      phase: 'up',
      reps: prev.reps + 1,
      handsPlanted,
      shoulderDepth,
      baselineShoulderCentroidY: baselineY,
      lastTimestampMs: timestampMs,
    };
  }

  return {
    ...prev,
    handsPlanted,
    shoulderDepth,
    baselineShoulderCentroidY: baselineY,
  };
}
