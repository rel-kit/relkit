// Merges the reports of the instances of one level.

/**
 * Merges instance reports into one result.
 * @param parts - `{ operations, latencies, failures, errors, elapsedMs }` per instance.
 * @returns Operations, failures, failure rate, p50/p95/p99/max in ms and achieved rate.
 */
export function summarize(parts) {
  const latencies = parts.flatMap((part) => part.latencies).sort((a, b) => a - b);
  const operations = parts.reduce((sum, part) => sum + part.operations, 0);
  const failures = parts.reduce((sum, part) => sum + part.failures, 0);
  const errors = {};
  for (const part of parts)
    for (const [message, count] of Object.entries(part.errors))
      errors[message] = (errors[message] ?? 0) + count;
  const elapsedMs = Math.max(...parts.map((part) => part.elapsedMs));
  return {
    operations,
    failures,
    failureRate: operations === 0 ? 0 : failures / operations,
    p50: percentile(latencies, 0.5),
    p95: percentile(latencies, 0.95),
    p99: percentile(latencies, 0.99),
    max: round(latencies.at(-1) ?? 0),
    achievedRate: round((latencies.length * 1_000) / elapsedMs),
    errors,
  };
}

/**
 * Nearest-rank percentile of sorted values.
 * @param sorted - Ascending values. @param fraction - 0 to 1. @returns The value, rounded.
 */
export function percentile(sorted, fraction) {
  if (sorted.length === 0) return null;
  return round(sorted[Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1)]);
}

/** Rounds to one decimal. @param value - Number. @returns Rounded number. */
function round(value) {
  return Math.round(value * 10) / 10;
}
