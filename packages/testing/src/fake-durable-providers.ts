/**
 * In-process stand-ins for the event, job, realtime and agent-state bindings of a test application
 * that runs with `resourceProviders: "fake"`, so its tests need no Postgres or Redis. They are the
 * local providers of `relkit/providers-local`, kept under one temporary root per binding and
 * removed when the application closes. An application cannot select them outside tests.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createLocalAgentStateProvider,
  createLocalEventProvider,
  createLocalJobProvider,
  createLocalRealtimeProvider,
} from "relkit/providers-local";

/** The capabilities whose bindings get an in-process stand-in. */
export const DURABLE_FAKE_CAPABILITIES = ["event", "job", "realtime", "agent-state"] as const;

/** One of {@link DURABLE_FAKE_CAPABILITIES}. */
export type DurableFakeCapability = (typeof DURABLE_FAKE_CAPABILITIES)[number];

/**
 * Creates the stand-in of one binding.
 * @param capability - The binding's capability.
 * @param profile - The binding's profile, which names the stored work.
 * @returns The provider and a close hook that releases it and removes its files.
 */
export async function createDurableFake(
  capability: DurableFakeCapability,
  profile: string,
): Promise<{ readonly provider: unknown; readonly close: () => Promise<void> }> {
  const root = await mkdtemp(join(tmpdir(), `relkit-test-${capability}-`));
  const remove = () => rm(root, { recursive: true, force: true });
  if (capability === "event") {
    const provider = await createLocalEventProvider(join(root, profile));
    return { provider, close: async () => (await provider.close(), await remove()) };
  }
  if (capability === "job") {
    const provider = createLocalJobProvider(root, profile);
    return { provider, close: async () => (await provider.close(), await remove()) };
  }
  const provider =
    capability === "realtime"
      ? createLocalRealtimeProvider(join(root, profile))
      : createLocalAgentStateProvider(join(root, profile));
  return { provider, close: remove };
}
