/**
 * The jobs `scripts/ci-local.ts` leaves to GitHub, by the condition it turns off in its local copy of
 * each reusable workflow. A job that publishes container ports on the host is one: the read replicas
 * of core-runtimes.yml start their pairs that way, and a job container cannot reach those ports.
 */

/** Conditions of the jobs the local run leaves to GitHub, by reusable workflow. */
export const LEFT_OUT: Readonly<Record<string, readonly string[]>> = {
  ".github/workflows/core-runtimes.yml": [
    "if: inputs.suites != '[]'",
    "if: contains(fromJSON(inputs.suites), 'database-replicas')",
    "if: inputs.container",
  ],
  ".github/workflows/release-readiness.yml": [
    "if: ${{ !inputs.version_only && !inputs.packaging_only && inputs.benchmark }}",
    // Publishes container ports on the host, which a job container cannot reach.
    "if: ${{ !inputs.packaging_only && !inputs.version_only }}",
  ],
};
