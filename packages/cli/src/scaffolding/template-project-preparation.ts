/**
 * Prepares a project for its first email, PDF or PDF block, inside the add transaction: stops when
 * a service holds `src/templates` or the project's `react` is outside the range the engines
 * accept, records the engine packages the project lacks, and makes the three `tsconfig.json` edits.
 * Every step is planned, so a failure writes nothing and a later one is rolled back.
 */

import { join } from "node:path";
import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { createFailure } from "relkit/diagnostics/failure";
import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";
import { GeneratorFileSystem } from "create-relkit/generator-filesystem";
import { domainError, domainTry, scaffoldErrors } from "create-relkit/generator-errors";
import { PlanBuilder } from "./plan-builder.js";
import { resolveProjectDependenciesEffect } from "./project-catalog.js";
import { scaffoldManifestDependencies } from "./plan-manifest.js";
import {
  caretRangeAccepts,
  enginePackages,
  REACT_RANGE,
  specificationFloor,
} from "./template-engines.js";
import { addTemplateTsconfigEdits } from "./tsconfig-template-edits.js";

/**
 * Plans the preparation.
 * @param builder - Per-request planning owner.
 * @param kind - The engine the command needs: `email` or `pdf`.
 * @returns Completion after the checks pass and the edits are planned.
 */
export const prepareTemplateProjectEffect = Effect.fn("Scaffold.prepareTemplateProject")(
  function* (builder: PlanBuilder, kind: "email" | "pdf") {
    yield* assertTemplatesFolderFreeEffect(builder);
    yield* assertReactAcceptedEffect(builder, kind);
    for (const engine of enginePackages(kind)) yield* builder.engineEffect(engine);
    yield* builder.updateEffect("tsconfig.json", addTemplateTsconfigEdits);
  },
  (effect) => observeExecution("generator", "planning.prepareTemplates", scaffoldErrors(effect)),
);

/**
 * Stops when `src/templates/service.ts` exists: in the flat layout that folder is a service.
 * @param builder - Per-request planning owner.
 * @returns Completion when the folder is free.
 */
const assertTemplatesFolderFreeEffect = Effect.fn("Scaffold.templatesFolderFree")(function* (
  builder: PlanBuilder,
) {
  const fs = yield* GeneratorFileSystem;
  const service = join(builder.discovery.projectRoot, "src", "templates", "service.ts");
  if ((yield* fs.metadata(service)) === undefined) return;
  const code = ADD_FAILURE_CODES.templatesFolderTaken;
  const message = "The service at src/templates uses the folder email and PDF templates need.";
  const where = { file: "src/templates/service.ts", owner: "project" } as const;

  return yield* domainError(
    new AddScaffoldError(code, message, createFailure({ code, message, where })),
  );
});

/**
 * Stops when the project's `react` is outside the range the engines accept. The installed version
 * decides; without an installation, the lowest version `package.json` allows.
 * @param builder - Per-request planning owner.
 * @param kind - The engine, named in the message.
 * @returns Completion when the project has no `react` or one the engines accept.
 */
const assertReactAcceptedEffect = Effect.fn("Scaffold.reactAccepted")(function* (
  builder: PlanBuilder,
  kind: "email" | "pdf",
) {
  const declared = scaffoldManifestDependencies(yield* builder.readEffect("package.json")).react;
  if (declared === undefined) return;
  const resolved = yield* resolveProjectDependenciesEffect(builder.discovery.projectRoot, {
    react: declared,
  });
  const installed = yield* installedVersionEffect(builder.discovery.projectRoot, "react");
  const version = installed ?? specificationFloor(resolved.react ?? declared);
  if (version === undefined || caretRangeAccepts(version, REACT_RANGE)) return;
  const engine = kind === "email" ? "react-email" : "takumi-pdf";
  return yield* domainError(
    new AddScaffoldError(
      ADD_FAILURE_CODES.collision,
      `The project has react ${version}, and ${engine} accepts react ${REACT_RANGE}, so nothing was written or installed. Move react into that range, then run the command again.`,
    ),
  );
});

/**
 * Reads the version of an installed package.
 * @param root - Project root.
 * @param name - Package name.
 * @returns Its version, or undefined when it is not installed.
 */
const installedVersionEffect = Effect.fn("Scaffold.installedVersion")(function* (
  root: string,
  name: string,
) {
  const fs = yield* GeneratorFileSystem;
  const text = yield* fs
    .readText(join(root, "node_modules", name, "package.json"))
    .pipe(Effect.catch(() => Effect.succeed(undefined)));
  if (text === undefined) return undefined;
  const manifest = yield* domainTry(() => JSON.parse(text) as { version?: unknown });
  return typeof manifest.version === "string" ? manifest.version : undefined;
});
