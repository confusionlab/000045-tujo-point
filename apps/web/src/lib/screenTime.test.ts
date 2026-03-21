import { describe, expect, it } from "vitest";
import { buildUsageBucketKey, formatBucketStart } from "./screenTime";

describe("screen time helpers", () => {
  it("rounds down to the bucket boundary", () => {
    expect(formatBucketStart(31_999, 15)).toBe(30_000);
    expect(formatBucketStart(44_000, 15)).toBe(30_000);
  });

  it("builds stable bucket keys for the same window", () => {
    expect(buildUsageBucketKey("youtube", 31_000, 15)).toBe(
      "youtube:30000",
    );
    expect(buildUsageBucketKey("youtube", 44_999, 15)).toBe(
      "youtube:30000",
    );
  });
});
