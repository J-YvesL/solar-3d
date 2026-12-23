import { describe, expect, it } from "vitest";
import { AnimationTime } from "./animationTime";

describe("AnimationTime", () => {
  it("adds up the frame deltas", () => {
    const time = new AnimationTime({ matches: false });
    time.tick(0.016);
    time.tick(0.033);
    expect(time.seconds).toBeCloseTo(0.049, 6);
  });

  it("clamps a long delta (hidden tab) to 0.1 s", () => {
    const time = new AnimationTime({ matches: false });
    time.tick(3600);
    expect(time.seconds).toBeCloseTo(0.1, 6);
  });

  it("stands still while reduced motion is set, and follows the setting", () => {
    const preference = { matches: true };
    const time = new AnimationTime(preference);
    time.tick(0.05);
    expect(time.seconds).toBe(0);
    preference.matches = false;
    time.tick(0.05);
    preference.matches = true;
    time.tick(0.05);
    expect(time.seconds).toBeCloseTo(0.05, 6);
  });
});
