/**
 * Plans `relkit add email` and `relkit add pdf`: the descriptor in the selected service, beside its
 * `service.ts` in the flat layout, and the template in `src/templates/emails/` or
 * `src/templates/pdfs/`. `service.ts` is not edited: emails and PDFs are not service members. The
 * first one prepares the project; the check after the write regenerates the context registry.
 */

import { join } from "node:path";
import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { ADD_FAILURE_CODES, AddScaffoldError, type AddRequest } from "create-relkit/add-types";
import { GeneratorFileSystem } from "create-relkit/generator-filesystem";
import { domainError, domainTry, scaffoldErrors } from "create-relkit/generator-errors";
import { normalizeArtifactName } from "./add-name.js";
import { assertAvailableId, domainArtifact, type DomainTarget } from "./domain-planning.js";
import type { DomainArtifact } from "./domain-planning.types.js";
import { PlanBuilder } from "./plan-builder.js";
import { planEmailProviderEffect } from "./render-email-provider.js";
import {
  emailDescriptorSource,
  emailTemplateSource,
  pdfDescriptorSource,
  pdfTemplateSource,
} from "./render-template-sources.js";
import { prepareTemplateProjectEffect } from "./template-project-preparation.js";

/** The example sender the first email adds to the environment example. */
export const EXAMPLE_SENDER = "hello@example.com";

/** What differs between an email and a PDF. */
const KINDS = {
  email: {
    folder: "emails",
    descriptor: emailDescriptorSource,
    template: emailTemplateSource,
    flag: "email",
  },
  pdf: {
    folder: "pdfs",
    descriptor: pdfDescriptorSource,
    template: pdfTemplateSource,
    flag: "PDF",
  },
} as const;

/**
 * Plans an email.
 * @param builder - Per-request planning owner.
 * @param target - The selected service.
 * @param request - The normalized request.
 * @returns The descriptor.
 */
export const renderEmailEffect = Effect.fn("Scaffold.renderEmail")(
  function* (
    builder: PlanBuilder,
    target: DomainTarget,
    request: Extract<AddRequest, { kind: "email" }>,
  ) {
    const first = !builder.artifacts.some((artifact) => artifact.kind === "email");
    const artifact = yield* renderTemplatedEffect(builder, target, request, "email");
    if (first) yield* builder.envExampleEffect("EMAIL_FROM", EXAMPLE_SENDER);
    yield* planEmailProviderEffect(builder, request.provider);
    return artifact;
  },
  (effect) => observeExecution("generator", "planning.renderEmail", scaffoldErrors(effect)),
);

/**
 * Plans a PDF.
 * @param builder - Per-request planning owner.
 * @param target - The selected service.
 * @param request - The normalized request.
 * @returns The descriptor.
 */
export const renderPdfEffect = Effect.fn("Scaffold.renderPdf")(
  function* (
    builder: PlanBuilder,
    target: DomainTarget,
    request: Extract<AddRequest, { kind: "pdf" }>,
  ) {
    return yield* renderTemplatedEffect(builder, target, request, "pdf");
  },
  (effect) => observeExecution("generator", "planning.renderPdf", scaffoldErrors(effect)),
);

/**
 * Plans the descriptor and its template, sharing an existing template only when asked to.
 * @param builder - Per-request planning owner.
 * @param target - The selected service.
 * @param request - The normalized request.
 * @param kind - `email` or `pdf`.
 * @returns The descriptor.
 */
const renderTemplatedEffect = Effect.fn("Scaffold.renderTemplated")(function* (
  builder: PlanBuilder,
  target: DomainTarget,
  request: Extract<AddRequest, { kind: "email" | "pdf" }>,
  kind: "email" | "pdf",
) {
  const shape = KINDS[kind];
  yield* prepareTemplateProjectEffect(builder, kind);
  const artifact: DomainArtifact = domainArtifact(target, request.name, shape.folder, kind);
  yield* domainTry(() => assertAvailableId(builder, artifact.id));
  const name = yield* domainTry(
    () => normalizeArtifactName(request.template ?? request.name).fileStem,
  );
  const path = `src/templates/${shape.folder}/${name}.tsx`;
  const exists =
    (yield* (yield* GeneratorFileSystem).metadata(join(builder.discovery.projectRoot, path))) !==
    undefined;
  if (exists && request.shareTemplate !== true)
    return yield* domainError(
      new AddScaffoldError(
        ADD_FAILURE_CODES.collision,
        `The template name ${name} is taken: ${path} exists, so nothing was written. Pass --share-template to use that template for this ${shape.flag} too, or --template <name> to create a template with another name.`,
      ),
    );
  if (!exists && request.shareTemplate === true)
    return yield* domainError(
      new AddScaffoldError(
        ADD_FAILURE_CODES.usage,
        `--share-template needs an existing template, and ${path} does not exist. Leave the flag out to create it.`,
      ),
    );
  // A shared template is named in the descriptor, so the check does not warn that it is shared by name.
  const named = request.shareTemplate === true || name !== artifact.name.fileStem;
  yield* builder.createEffect(artifact.path, shape.descriptor(artifact, named ? name : undefined));
  if (!exists) yield* builder.createEffect(path, shape.template(artifact));
  yield* builder.registerArtifactEffect(kind, {
    domain: target.domain.fileStem,
    path: artifact.path,
    binding: artifact.binding,
    id: artifact.id,
  });
  return artifact;
});
