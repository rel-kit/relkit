/**
 * Asks for what `relkit add email`, `relkit add pdf` and `relkit add pdf-block` leave unresolved
 * when run interactively: the email adapter when the application has no email entry, what to do
 * when the template name is taken, and which block to copy. Headless runs take flags instead.
 */

import { join } from "node:path";
import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";
import { GeneratorFileSystem } from "create-relkit/generator-filesystem";
import { domainError, domainTry, scaffoldErrors } from "create-relkit/generator-errors";
import { normalizeArtifactName } from "./add-name.js";
import { AddResolutionState } from "./add-resolution-state.js";
import { emailProviderChoices, NO_EMAIL_PROVIDER } from "./email-providers.js";
import { fetchPdfcnBlockEffect, PDF_BLOCKS } from "./pdfcn-registry.js";
import { placeBlockFiles } from "./render-pdf-block.js";
import type { ProjectDiscovery } from "./project-discovery-types.js";

/**
 * Asks for the block to copy when none is named, and for confirmation before it replaces files
 * that exist.
 * @param state - Invocation-owned state.
 * @param projectRoot - The application root.
 * @returns Completion after the name and the confirmation are recorded.
 */
export const pdfBlockNameEffect = Effect.fn("AddResolution.pdfBlockName")(function* (
  state: AddResolutionState,
  projectRoot: string,
) {
  if (!state.interactive) return;
  if (!state.parsed.positional) {
    const name = yield* state.selectEffect(
      "Which pdfcn block?",
      PDF_BLOCKS.map((block) => ({ value: block, label: block })),
    );
    if (name) yield* state.positionalEffect(name);
  }
  const block = state.parsed.positional;
  if (!block || state.has("overwrite") || !PDF_BLOCKS.includes(block as never)) return;
  const fs = yield* GeneratorFileSystem;
  const existing: string[] = [];
  const fetched = yield* fetchPdfcnBlockEffect(block);
  for (const file of yield* domainTry(() => placeBlockFiles(fetched.files)))
    if ((yield* fs.metadata(join(projectRoot, file.path))) !== undefined) existing.push(file.path);
  if (existing.length === 0) return;
  const replace = yield* state.confirmEffect(
    `These files of the block exist: ${existing.join(", ")}. Replace them?`,
    false,
  );
  if (replace) return yield* state.flagEffect("overwrite");
  return yield* domainError(
    new AddScaffoldError(ADD_FAILURE_CODES.cancellation, "Scaffolding was cancelled."),
  );
});

/**
 * Asks for the email adapter and the template choice.
 * @param state - Invocation-owned state.
 * @param discovery - Declaration-only project facts.
 * @returns Completion after the answers are recorded as flags.
 */
export const templateOptionsEffect = Effect.fn("AddResolution.templateOptions")(
  function* (state: AddResolutionState, discovery: ProjectDiscovery) {
    const kind = state.parsed.kind;
    if ((kind !== "email" && kind !== "pdf") || !state.interactive) return;
    if (
      kind === "email" &&
      !state.has("provider") &&
      !discovery.profiles.some((profile) => profile.capability === "email")
    ) {
      const value = yield* state.selectEffect(
        "Which email adapter sends these emails?",
        emailProviderChoices(),
        NO_EMAIL_PROVIDER,
      );
      if (value && value !== NO_EMAIL_PROVIDER) yield* state.optionEffect("provider", value);
    }
    const positional = state.parsed.positional;
    if (positional === undefined || state.has("template") || state.has("share-template")) return;
    const folder = kind === "email" ? "emails" : "pdfs";
    const path = `src/templates/${folder}/${normalizeArtifactName(positional).fileStem}.tsx`;
    const fs = yield* GeneratorFileSystem;
    if ((yield* fs.metadata(join(discovery.projectRoot, path))) === undefined) return;
    const choice = yield* state.selectEffect(`${path} exists. What should this ${kind} use?`, [
      { value: "share", label: "Share that template" },
      { value: "rename", label: "Create a template with another name" },
      { value: "cancel", label: "Cancel" },
    ]);
    if (choice === "share") return yield* state.flagEffect("share-template");
    if (choice === "rename") {
      const name = yield* state.textEffect("Template name", undefined, true);
      if (name) return yield* state.optionEffect("template", name);
    }
    return yield* domainError(
      new AddScaffoldError(ADD_FAILURE_CODES.cancellation, "Scaffolding was cancelled."),
    );
  },
  (effect) => observeExecution("generator", "add.resolve.templateOptions", scaffoldErrors(effect)),
);
