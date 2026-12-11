/**
 * Packaged creation evidence records which combinations CI has measured. Creation offers every
 * valid combination; one without matching evidence produces a coded warning, or, in strict mode,
 * a refusal before any file is written.
 */

import { createHash } from "node:crypto";
import manifest from "../package.json" with { type: "json" };
import { CREATE_OPTION_DEFAULTS, type CreateOptions, type CreateTemplate } from "./options.js";
import { applies, runtimeName, type RecordedCapability } from "./create-capabilities-match.js";
import { entries, nodeEntries } from "./create-capabilities-recorded.js";
import { creationPackageManager, type PackageManagerName } from "./package-manager.js";

import type {
  CreateCapabilityTuple,
  CreateCapabilityIdentity,
  CreateCapabilityWarning,
  PartialCreateCapability,
} from "./create-capabilities.types.js";
export type {
  CreateCapabilityTuple,
  CreateCapabilityIdentity,
  CreateCapabilityEvidence,
  CreateCapabilityWarning,
  CreateNodeCapabilityEvidence,
  CreateNodeCapabilityIdentity,
} from "./create-capabilities.types.js";

/** Stable code for a combination without current CI evidence. */
export const CREATE_UNTESTED_CODE = "RELKIT_CREATE_UNTESTED" as const;
/** Docs page for {@link CREATE_UNTESTED_CODE}. */
export const CREATE_UNTESTED_DOCS =
  "https://relkit.dev/docs/errors/relkit-create-untested" as const;

export const CREATE_CAPABILITY_TABLE = Object.freeze({
  version: 1,
  entries,
  node: nodeEntries,
});

/** A complete creation choice, with the package manager when it was given. */
type CheckedChoice = Pick<CreateOptions, "template" | "examples"> &
  Readonly<{ packageManager?: PackageManagerName | undefined }>;

/** Bun and Node evidence, compared alike by release and template. */
const recorded: readonly RecordedCapability[] = [...entries, ...nodeEntries];

/** Strict-mode refusal of a combination without current CI evidence. */
export class CreateUntestedError extends Error {
  /** Stable code shared with the untested warning. */
  readonly code = CREATE_UNTESTED_CODE;
  /** Usage exit status. */
  readonly exitCode = 2 as const;
  /**
   * Creates the strict-mode refusal.
   * @param message - User-facing diagnostic.
   */
  constructor(message: string) {
    super(message);
    this.name = "CreateUntestedError";
  }
}

/**
 * Reads the executing SDK's release and pinned dependency catalog without acquiring application clients.
 * @param template - Template whose source identity is reported.
 * @returns The identity that packaged evidence is compared against.
 */
export function currentCreateCapabilityIdentity(
  template: CreateTemplate = CREATE_OPTION_DEFAULTS.template,
): CreateCapabilityIdentity {
  const catalog = manifest.relkit.buildCatalog;
  return {
    release: manifest.version,
    // Bun evidence matches the Bun line; on Node this names the Node version Node evidence matches.
    bun: process.versions.bun ?? `node-${process.versions.node}`,
    typescript: catalog.dependencies.typescript,
    packageCatalogDigest: createHash("sha256").update(JSON.stringify(catalog)).digest("hex"),
    template: templateIdentity(template),
    snapshotProtocol: 1,
  };
}

/**
 * Checks a complete combination before destination planning or installation.
 * @param options - Complete public creation choice.
 * @param settings - Strict refusal and an explicit identity used by compatibility checks.
 * @returns A coded warning when the combination is untested, or undefined when it is tested.
 * @throws CreateUntestedError when strict mode is set and the combination is untested.
 */
export function checkCreateCapability(
  options: CheckedChoice,
  settings: { readonly strict?: boolean; readonly identity?: CreateCapabilityIdentity } = {},
): CreateCapabilityWarning | undefined {
  const identity = projectIdentity(settings.identity, options.template, options.packageManager);
  if (supported(options, identity)) return undefined;
  const project = runtimeName(identity);
  const subject = `${formatTuple(options)} has not been tested with RelKit ${identity.release} for ${project}`;
  if (settings.strict === true) {
    const tested =
      testedTuples(identity).join(", ") || `none for RelKit ${identity.release} for ${project}`;
    throw new CreateUntestedError(
      `${subject}, and --strict refuses untested combinations. Tested: ${tested}. See ${CREATE_UNTESTED_DOCS}`,
    );
  }
  return Object.freeze({
    code: CREATE_UNTESTED_CODE,
    message: `${subject}. Creation continues; pass --strict to refuse untested combinations.`,
    docs: CREATE_UNTESTED_DOCS,
  });
}

/**
 * Refuses a combination without current evidence, as strict creation does.
 * @param options - Complete public creation choice.
 * @param identity - Executing tool identity, or an explicit identity used by compatibility checks.
 * @returns When current evidence covers the complete combination.
 */
export function assertCreateCapability(
  options: CheckedChoice,
  identity: CreateCapabilityIdentity = projectIdentity(
    undefined,
    options.template,
    options.packageManager,
  ),
): void {
  checkCreateCapability(options, { strict: true, identity });
}

/**
 * Lists templates with current evidence for the choices resolved so far.
 * @param options - Choices resolved so far by the native prompt flow.
 * @param identity - Executing tool identity, compared for each entry's own template; defaults to the running tool's.
 * @returns Templates that creation reports as tested.
 */
export function supportedCreateTemplates(
  options: PartialCreateCapability,
  identity?: CreateCapabilityIdentity,
): readonly CreateTemplate[] {
  return recorded
    .filter(
      (entry) =>
        applies(entry, {
          ...projectIdentity(identity, entry.template, options.packageManager),
          template: templateIdentity(entry.template),
        }) && matchesPartial(entry, options),
    )
    .map((entry) => entry.template);
}

/**
 * Checks every field of a complete tuple against evidence for the running tool.
 * @param options - Complete creation choice.
 * @param identity - Executing tool identity.
 * @returns Whether current evidence covers this choice.
 */
export function supported(
  options: CheckedChoice,
  identity: CreateCapabilityIdentity = projectIdentity(
    undefined,
    options.template,
    options.packageManager,
  ),
): boolean {
  return recorded.some(
    (entry) =>
      applies(entry, identity) &&
      entry.template === options.template &&
      entry.examples === options.examples,
  );
}

/**
 * Formats the tested choices for a strict refusal.
 * @param identity - Executing tool identity.
 * @returns Deterministic native option descriptions.
 */
function testedTuples(identity: CreateCapabilityIdentity): readonly string[] {
  return recorded
    .filter((entry) => applies(entry, { ...identity, template: templateIdentity(entry.template) }))
    .map(formatTuple);
}

/**
 * Completes an identity with the package manager of the project being created.
 * @param identity - Explicit identity, or undefined for the running tool's.
 * @param template - Public template choice, for the running tool's identity.
 * @param packageManager - `--package-manager`, when given.
 * @returns The identity, with the explicit identity's manager kept when it names one.
 */
function projectIdentity(
  identity: CreateCapabilityIdentity | undefined,
  template: CreateTemplate,
  packageManager: PackageManagerName | undefined,
): CreateCapabilityIdentity {
  if (identity === undefined)
    return {
      ...currentCreateCapabilityIdentity(template),
      packageManager: creationPackageManager(packageManager),
    };
  if (identity.packageManager !== undefined || packageManager === undefined) return identity;
  return { ...identity, packageManager };
}

/**
 * Names the packaged template directory evidence was measured from.
 * @param template - Public template choice.
 * @returns Template identity recorded in evidence.
 */
function templateIdentity(template: CreateTemplate): string {
  return `default/v1/${template}`;
}

/**
 * Preserves unresolved native prompt choices while filtering complete tested entries.
 * @param entry - Complete recorded tuple.
 * @param options - Choices already supplied by the user.
 * @returns Whether the entry agrees with every resolved choice.
 */
function matchesPartial(entry: CreateCapabilityTuple, options: PartialCreateCapability): boolean {
  return (
    (options.template === undefined || entry.template === options.template) &&
    (options.examples === undefined || entry.examples === options.examples)
  );
}

/**
 * Describes native options using the public wildcard semantics.
 * @param options - Complete or partially resolved tuple.
 * @returns One portable diagnostic string.
 */
function formatTuple(options: PartialCreateCapability): string {
  let examples = "*";
  if (options.examples !== undefined) examples = options.examples ? "on" : "off";
  return [`template=${options.template ?? "*"}`, `examples=${examples}`].join("/");
}
