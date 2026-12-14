/**
 * Plans the provider replacements of one test application from its options (design D16): the
 * deprecated capability-keyed `providers` first, then `replace`, keyed as the configuration is.
 * Under `fakes: "all"` a binding with no fake and no replacement fails before anything starts. The
 * plan also builds `app.fakes` once the registry has started. The earlier options keep working and
 * warn once per process with `RELKIT_DEPRECATED_TEST_PROVIDERS`.
 */
import { deprecated } from "relkit/diagnostics";
import type { ProviderRegistry } from "relkit/engine";
import {
  applicationEntries,
  entryReplacements,
  type TestReplacements,
} from "./application-entry-replacements.js";
import {
  applicationFakes,
  assertEntriesFaked,
  collectEntryFakes,
  hasTestFake,
} from "./application-entry-fakes.js";
import { withEmailStandIns } from "./provider-replacements-email.js";
import type { TestApplicationArtifacts } from "./application-registry.js";
import type { TestApplicationFakes } from "./application-entry-replacements.types.js";
import type { TestFakes } from "./fakes.types.js";
import type { TestProviderReplacements } from "./provider-replacements.types.js";

/** What the plan reads of the loaded options. */
interface PlanInput {
  readonly fakeAll: boolean;
  readonly strictFakes: boolean;
  readonly replace: TestReplacements | undefined;
}

/** The replacements to start the registry with, and how to build `app.fakes` after. */
export interface TestProviderPlan {
  readonly replacements: TestProviderReplacements;
  readonly fakes: (registry: ProviderRegistry | undefined) => TestApplicationFakes;
}

/**
 * Warns for the earlier test options, once per process.
 * @param options - The test application's options.
 * @returns Nothing.
 */
export function warnEarlierTestOptions(options: {
  readonly resourceProviders?: string;
  readonly providers?: object;
}): void {
  if (options.resourceProviders === "fake")
    deprecated("RELKIT_DEPRECATED_TEST_PROVIDERS", 'fakes: "all"');
  else if (options.providers !== undefined)
    deprecated("RELKIT_DEPRECATED_TEST_PROVIDERS", "replace, keyed as defineApp is");
}

/**
 * Plans the replacements of one test application.
 * @param app - The application passed to the harness.
 * @param artifacts - Its generated graph, if any.
 * @param base - The runtime's fake sources; `providers` holds the earlier capability-keyed option.
 * @param input - The loaded `fakes` and `replace` options.
 * @returns The plan.
 * @throws TypeError for a replacement that names no entry, or Error for a binding with no fake
 * under `fakes: "all"`.
 */
export function testProviderPlan(
  app: object,
  artifacts: TestApplicationArtifacts | undefined,
  base: TestFakes,
  input: PlanInput,
): TestProviderPlan {
  const entries = applicationEntries(app);
  const nodes = artifacts?.graph.nodes ?? [];
  if (artifacts === undefined && Object.keys(input.replace ?? {}).length > 0)
    throw new Error("Test provider replacements require generated application artifacts.");
  const replacements = withEmailStandIns(
    nodes,
    merge(base.providers, entryReplacements(entries, input.replace, nodes)),
  );
  if (input.strictFakes) assertEntriesFaked(entries, nodes, replacements);
  const faked = (capability: string, profile: string) =>
    replacements[capability as keyof TestProviderReplacements]?.[profile] !== undefined ||
    capability === "email" ||
    (input.fakeAll && hasTestFake(capability));
  return {
    replacements,
    fakes: (registry) =>
      applicationFakes(base, collectEntryFakes(entries, nodes, registry, faked, replacements)),
  };
}

/**
 * Lays the replacements by entry over the earlier capability-keyed ones.
 * @param earlier - The capability-keyed replacements.
 * @param entries - The replacements from `replace`.
 * @returns Both, `replace` winning for the same capability and profile.
 */
function merge(
  earlier: TestProviderReplacements,
  entries: TestProviderReplacements,
): TestProviderReplacements {
  const result: Record<string, Readonly<Record<string, unknown>>> = { ...earlier };
  for (const [capability, profiles] of Object.entries(entries))
    result[capability] = Object.freeze({ ...result[capability], ...profiles });
  return Object.freeze(result) as TestProviderReplacements;
}
