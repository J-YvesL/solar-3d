import type * as THREE from "three";

/** Largest step of one frame: after a hidden tab or a stall, effects resume without a jump. */
const MAX_STEP_SECONDS = 0.1;

/** What is read of a MediaQueryList: `matches` follows the setting live, so no listener. */
interface MotionPreference {
  readonly matches: boolean;
}

/**
 * Time of the visual effects (shaders), in seconds: the sum of the frame deltas, apart from
 * the simulated time. It stands still while the user asks for reduced motion (doc 05).
 */
export class AnimationTime {
  private elapsed = 0;

  constructor(
    private readonly reducedMotion: MotionPreference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ),
  ) {}

  /** Seconds of animation so far. */
  get seconds(): number {
    return this.elapsed;
  }

  /** Call once per frame with the seconds since the previous one. */
  tick(deltaSeconds: number): void {
    if (this.reducedMotion.matches) return;
    this.elapsed += Math.min(deltaSeconds, MAX_STEP_SECONDS);
  }
}

/** What the effects read of the animation clock. */
export type EffectClock = Pick<AnimationTime, "seconds">;

/** A `uTime` uniform that follows the clock by itself: no per-frame update to wire. */
export function timeUniform(clock: EffectClock): THREE.IUniform<number> {
  return {
    get value() {
      return clock.seconds;
    },
  };
}
