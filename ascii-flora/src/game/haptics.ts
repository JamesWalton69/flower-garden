/**
 * Subtle haptic feedback for touch devices (Android Chrome / Samsung Internet).
 * iOS Safari has no Vibration API — calls degrade to silent no-ops there.
 */

function vibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore — haptics are strictly best-effort
  }
}

export function hapticPlant(): void {
  vibrate(18);
}

export function hapticDiscovery(): void {
  vibrate([26, 42, 26]);
}

export function hapticTravel(): void {
  vibrate([14, 30, 14]);
}

export function hapticPhoto(): void {
  vibrate(10);
}