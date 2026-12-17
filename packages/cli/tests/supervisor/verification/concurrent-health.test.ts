/**
 * Development verifies a candidate with liveness and readiness in flight together (task 4.5 of
 * `fast-start-and-build`): the readiness probe is sent before the liveness probe has answered.
 */
import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { API_VERSION, GENERATOR_VERSION, GRAPH_VERSION, MANIFEST_VERSION } from "relkit/contracts";
import { mockFetch } from "../fixtures/fetch.ts";
import { verifyCandidate } from "../../../src/supervisor/verification.js";
import { DEV_SESSION_OPTIONS } from "../../../src/commands/dev-command-session.js";

const identity = { sourceToken: 2, generationToken: 3 };
const fingerprint = {
  graphHash: "sha256:test",
  manifestHash: "sha256:manifest",
  runtimeIntegrationsPlanHash: "sha256:runtime",
};

/**
 * Answers one probe as a healthy candidate does.
 * @param endpoint - Last path segment.
 * @returns The response.
 */
function healthy(endpoint: string): Response {
  return Response.json({
    protocol: "relkit.inspector",
    version: API_VERSION,
    ...identity,
    activationFingerprint: fingerprint,
    status: endpoint === "live" ? "ok" : "ready",
    environmentReady: true,
    providerReady: true,
    graphHash: fingerprint.graphHash,
    manifestGraphHash: fingerprint.graphHash,
    graphContractVersion: GRAPH_VERSION,
    manifestContractVersion: MANIFEST_VERSION,
    manifestGeneratorVersion: GENERATOR_VERSION,
  });
}

it.live("development sends the readiness probe while liveness is still pending", () =>
  Effect.promise(async () => {
    expect(DEV_SESSION_OPTIONS.candidateVerificationConcurrentHealth).toBe(true);
    let readySent: () => void = () => undefined;
    const ready = new Promise<"ready">((resolve) => {
      readySent = () => resolve("ready");
    });
    let overlapped = false;
    const result = await verifyCandidate({
      candidate: { port: 3001, token: identity },
      activationFingerprint: fingerprint,
      logger: { human: false, json: false },
      concurrentHealth: DEV_SESSION_OPTIONS.candidateVerificationConcurrentHealth,
      fetch: mockFetch(async (input) => {
        const endpoint = new URL(input.toString()).pathname.split("/").at(-1)!;
        if (endpoint === "ready") readySent();
        if (endpoint === "live") {
          // Liveness answers only once readiness was sent, or after a second without it.
          const first = await Promise.race([
            ready,
            new Promise<"late">((resolve) => setTimeout(() => resolve("late"), 1_000)),
          ]);
          overlapped = first === "ready";
        }
        return healthy(endpoint);
      }),
    });
    expect(result.token).toEqual(identity);
    expect(overlapped).toBe(true);
  }),
);
