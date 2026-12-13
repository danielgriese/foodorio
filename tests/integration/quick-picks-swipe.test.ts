import { describe, expect, it } from "vitest";

import {
  releaseDirection,
  SWIPE_DISTANCE,
  SWIPE_VELOCITY,
} from "../../src/components/quick-picks-swipe";

describe("Quick picks swipe release", () => {
  it("answers past the distance, in the drag's direction", () => {
    expect(releaseDirection(SWIPE_DISTANCE, 0)).toBe("right");
    expect(releaseDirection(-SWIPE_DISTANCE - 40, 0)).toBe("left");
    // A slow drag back toward the middle still counts where it is released.
    expect(releaseDirection(SWIPE_DISTANCE + 5, -200)).toBe("right");
  });

  it("springs back on a short, slow drag", () => {
    expect(releaseDirection(SWIPE_DISTANCE - 1, 0)).toBeNull();
    expect(releaseDirection(-60, -100)).toBeNull();
    expect(releaseDirection(0, 0)).toBeNull();
  });

  it("answers a fast flick that moved a little, but not a tap or a flick back", () => {
    expect(releaseDirection(40, SWIPE_VELOCITY)).toBe("right");
    expect(releaseDirection(-40, -SWIPE_VELOCITY - 300)).toBe("left");
    expect(releaseDirection(10, SWIPE_VELOCITY * 2)).toBeNull();
    expect(releaseDirection(60, -SWIPE_VELOCITY * 2)).toBeNull();
  });
});
