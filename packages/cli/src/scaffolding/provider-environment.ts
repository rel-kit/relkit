/** Plans environment schema and example declarations without activating native providers. */

import { Effect } from "effect";

import { observeExecution } from "relkit/contracts/operation";

import { GeneratorFileSystem } from "create-relkit/generator-filesystem";

import {
  scaffoldErrors,
  type GeneratorDomainError,
  type GeneratorIoError,
} from "create-relkit/generator-errors";

import { PlanBuilder } from "./plan-builder.js";

import { addFactoryObjectMember, addSourceImport } from "./source-edit.js";

/**
 * Plans ensure environment through the owning request and typed filesystem authority.
 * @param builder - Per-request planning owner.
 * @param name - Authored name or declaration key.
 * @param definition - Rendered environment schema expression; `envVar.…` adds its import.
 * @param example - Example value included only when adding a declaration.
 * @returns Completion after the environment schema and missing example value are planned.
 */
export const ensureEnvironmentEffect = Effect.fn("Scaffold.ensureEnvironment")(
  function* (
    builder: PlanBuilder,
    name: string,
    definition: string,
    example = "",
  ): Effect.fn.Return<void, GeneratorDomainError | GeneratorIoError, GeneratorFileSystem> {
    const path = builder.discovery.envPath
      ? builder.relative(builder.discovery.envPath)
      : "relkit.config.ts";
    yield* builder.updateEffect(path, (source) => {
      // `envVar` is the builder's name from 1.3 on; `env` is the environment the file exports.
      const imported = definition.startsWith("envVar.")
        ? addSourceImport(source, path, 'import { envVar } from "relkit/config";')
        : source;
      return addFactoryObjectMember(
        imported,
        path,
        ["defineEnv"],
        [],
        name,
        `${name}: ${definition}`,
      );
    });
    yield* builder.envExampleEffect(name, example);
  },
  (effect) => observeExecution("generator", "planning.ensureEnvironment", scaffoldErrors(effect)),
);
