/** Resolves provider choices and profile names for the selected resource, rejecting incompatible existing configuration before planning changes. */

import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { GeneratorFileSystem } from "create-relkit/generator-filesystem";
import { GeneratorPrompt } from "create-relkit/generator-prompt";

import {
  scaffoldErrors,
  type GeneratorDomainError,
  type GeneratorIoError,
  type GeneratorPromptError,
} from "create-relkit/generator-errors";

import { profiles } from "./add-resolution-discovery.js";
import { AddResolutionState } from "./add-resolution-state.js";
import type { ProjectDiscovery } from "./project-discovery-types.js";
/**
 * Resolves provider source through explicit prompt and filesystem authority.
 * @param state - Invocation-owned state or a read-only planning snapshot.
 * @param discovery - Declaration-only project facts.
 * @param capability - Requested provider capability.
 * @returns Completion after the cache/bucket provider and infrastructure source are recorded.
 */
export const providerSourceEffect = Effect.fn("AddResolution.providerSource")(
  function* (
    state: AddResolutionState,
    discovery: ProjectDiscovery,
    capability: "cache" | "bucket",
  ): Effect.fn.Return<
    void,
    GeneratorDomainError | GeneratorIoError | GeneratorPromptError,
    GeneratorPrompt | GeneratorFileSystem
  > {
    if (state.has("profile") || state.has("provider") || state.has("source")) return;
    // Several buckets may share one storage entry, so an existing entry is always offered.
    const existing = profiles(discovery, capability);
    const entry = capability === "cache" ? "redis" : "s3";
    const cloudflare =
      capability === "cache" ? "cloudflare-kv:connected" : "cloudflare-r2:connected";
    if (!state.interactive) {
      const preferred =
        existing.find((profile) => profile.isDefault) ??
        (existing.length === 1 ? existing[0] : undefined);
      if (preferred) yield* state.optionEffect("profile", preferred.name);
      else yield* state.optionEffect("provider", entry);
      return;
    }
    const value = yield* state.selectEffect(
      `${capability} provider`,
      providerChoices(capability, existing, discovery, entry, cloudflare),
      entry,
    );
    if (!value) return;
    if (value.startsWith("profile:")) yield* state.optionEffect("profile", value.slice(8));
    else {
      const [provider, source] = value.split(":");
      yield* state.optionEffect("provider", provider!);
      if (source !== undefined) yield* state.optionEffect("source", source);
    }
  },
  (effect) => observeExecution("generator", "add.resolve.providerSource", scaffoldErrors(effect)),
);

function providerChoices(
  capability: "cache" | "bucket",
  existing: ProjectDiscovery["profiles"],
  discovery: ProjectDiscovery,
  entry: string,
  cloudflare: string,
) {
  return [
    ...existing.map((profile) => ({
      value: `profile:${profile.name}`,
      label: profile.name,
      hint: profile.isDefault ? "used by features that name none" : "existing entry",
    })),
    { value: entry, label: capability === "cache" ? "Redis" : "S3" },
    ...(discovery.awsPulumiDeployment
      ? [
          {
            value: `${capability === "cache" ? "redis" : "s3"}:aws`,
            label: "Existing AWS / Pulumi deployment",
          },
        ]
      : []),
    {
      value: cloudflare,
      label: capability === "cache" ? "Connected Cloudflare KV" : "Connected Cloudflare R2",
    },
  ];
}
