import { describe, expect, it } from "vitest";
import { formatPlaybackTime } from "../../src/components/playback-bar/playback-bar-format.js";

describe("playback time formatting", () => {
  it("formats regular and hour-long media times", () => {
    expect(formatPlaybackTime(0)).toBe("00:00");
    expect(formatPlaybackTime(65.9)).toBe("01:05");
    expect(formatPlaybackTime(3661)).toBe("01:01:01");
  });

  it("normalizes invalid or negative values to zero", () => {
    expect(formatPlaybackTime(Number.NaN)).toBe("00:00");
    expect(formatPlaybackTime(Number.POSITIVE_INFINITY)).toBe("00:00");
    expect(formatPlaybackTime(-3)).toBe("00:00");
  });
});
