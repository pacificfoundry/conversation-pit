/**
 * Keeps the room smooth on slow machines. It watches how long frames take once
 * you are inside and, while the room runs under about 30 frames a second, takes
 * one step down at a time, cheapest losses first:
 *
 *   1. draw at three quarters of the screen's resolution (never under one pixel per point)
 *   2. freeze the fire's and the arc lamp's shadows, refresh the rest less often
 *   3. half as many layers in the shag pile
 *   4. draw below one pixel per point, refresh shadows rarely
 *   5. freeze every shadow where it lies
 *
 * Pure bookkeeping, so it can be tested without a GPU; main.ts applies the steps.
 */

export const MAX_TIER = 5;
/** Below this many frames a second (averaged over a window), step down. */
export const TARGET_FPS = 30;

export class Governor {
  tier = 0;
  private frames = 0;
  private time = 0;
  private settle = 0;

  /**
   * One frame took dt seconds. Returns the new tier when it is time to step down,
   * otherwise null. The first frames after a step are ignored while things settle.
   */
  sample(dt: number): number | null {
    if (this.tier >= MAX_TIER) return null;
    if (this.settle < 20) { this.settle++; return null; }
    this.frames++; this.time += dt;
    if (this.frames < 60) return null;
    const fps = this.frames / this.time;
    this.frames = 0; this.time = 0;
    if (fps >= TARGET_FPS) return null;
    this.tier++; this.settle = 0;
    return this.tier;
  }
}

/** How often (in frames) the shadows are redrawn at each tier; 0 means frozen. */
export function shadowEvery(tier: number): number {
  return tier >= 5 ? 0 : tier >= 4 ? 60 : tier >= 2 ? 24 : 8;
}

/** Ease towards a target at a steady rate, whatever the frame rate: the share of the gap to close this frame. */
export function ease(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}
