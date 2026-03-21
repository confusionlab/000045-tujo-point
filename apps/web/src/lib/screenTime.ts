export function formatBucketStart(timestamp: number, bucketSeconds = 15) {
  const bucketMs = bucketSeconds * 1000;
  return Math.floor(timestamp / bucketMs) * bucketMs;
}

export function buildUsageBucketKey(
  target: "youtube" | "geometry_dash",
  timestamp: number,
  bucketSeconds = 15,
) {
  return `${target}:${formatBucketStart(timestamp, bucketSeconds)}`;
}
