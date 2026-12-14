/** Plans HTTP routes, middleware and transforms through typed scaffold filesystem authority. */

import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { GeneratorFileSystem } from "create-relkit/generator-filesystem";
import {
  scaffoldErrors,
  type GeneratorDomainError,
  type GeneratorIoError,
} from "create-relkit/generator-errors";
import { runGeneratorPromise } from "create-relkit/generator-runtime";
import { routePathToFilePath } from "../compiler/index.js";
import {
  ADD_FAILURE_CODES,
  AddScaffoldError,
  type AddRequest,
  type RouteMethod,
} from "create-relkit/add-types";
import { camelCaseSegment, nameOfStoredId } from "relkit/contracts";
import { normalizeArtifactName } from "./add-name.js";
import type { DomainTarget } from "./domain-planning.js";
import { resolveArtifact, wordOf } from "./domain-artifact.js";
import { referenceName } from "./scaffold-names.js";
import { PlanBuilder } from "./plan-builder.js";
import {
  middlewareSource,
  routeSource,
  serviceRouteSource,
  transformSource,
} from "./render-route-sources.js";

/**
 * Plans route through the owning request and typed filesystem authority.
 * @param builder - Per-request planning owner.
 * @param request - Normalized scaffold request.
 * @param target - Discovered domain or artifact target.
 * @returns Completion after the route source and required service mappings are planned.
 */
export const renderRouteEffect = Effect.fn("Scaffold.renderRoute")(
  function* (
    builder: PlanBuilder,
    request: Extract<AddRequest, { kind: "route" }>,
    target?: DomainTarget,
  ): Effect.fn.Return<void, GeneratorDomainError | GeneratorIoError, GeneratorFileSystem> {
    const path = routePathToFilePath(request.path);
    if (request.mode === "route") {
      yield* builder.createEffect(path, routeSource());
      return;
    }
    if (!target) usage("A service route requires a service.");
    // A route names the function each method calls (design D8): a member of a service with member
    // maps by its key, a function of a service in the name form by its word or name.
    const members = target.service && new Set(target.service.members.map((member) => member.name));
    const maps: Partial<Record<RouteMethod, string>> = {};
    for (const [method, member] of Object.entries(request.maps) as [RouteMethod, string][]) {
      if (target.nameForm) {
        maps[method] = referenceName(
          target.domain,
          resolveArtifact(builder, target, "function", member),
        );
        continue;
      }
      if (members && !members.has(member))
        usage(`Service ${target.domain.fileStem} has no public member ${member}.`);
      // A function with its own ID is named by it; an ID-less one by its member key (design D7).
      const binding = target.service?.members.find((item) => item.name === member)?.targetBinding;
      const id = builder.artifacts.find(
        (item) =>
          item.domain === target.domain.fileStem &&
          item.kind === "function" &&
          item.binding === binding,
      )?.id;
      maps[method] = id?.includes(".")
        ? nameOfStoredId(id)
        : `${target.domain.identifier}.${camelCaseSegment(member)}`;
    }
    yield* builder.createEffect(path, serviceRouteSource(maps));
  },
  (effect) => observeExecution("generator", "planning.renderRoute", scaffoldErrors(effect)),
);

/**
 * Plans middleware through the owning request and typed filesystem authority.
 * @param builder - Per-request planning owner.
 * @param request - Normalized scaffold request.
 * @returns Completion after validated middleware source is added to the request plan.
 */
export const renderMiddlewareEffect = Effect.fn("Scaffold.renderMiddleware")(
  function* (
    builder: PlanBuilder,
    request: Extract<AddRequest, { kind: "middleware" }>,
  ): Effect.fn.Return<void, GeneratorDomainError | GeneratorIoError, GeneratorFileSystem> {
    if (!middlewarePath(request.path)) usage(`Invalid middleware path: ${request.path}`);
    const name = wordOf(normalizeArtifactName(request.name), "middleware");
    yield* builder.createEffect(
      `src/routes/middleware/${name.fileStem}.middleware.ts`,
      middlewareSource(request.path, name.identifier),
    );
  },
  (effect) => observeExecution("generator", "planning.renderMiddleware", scaffoldErrors(effect)),
);

/**
 * Plans transform through the owning request and typed filesystem authority.
 * @param builder - Per-request planning owner.
 * @param request - Normalized scaffold request.
 * @returns Completion after transform source is added to the request plan.
 */
export const renderTransformEffect = Effect.fn("Scaffold.renderTransform")(
  function* (
    builder: PlanBuilder,
    request: Extract<AddRequest, { kind: "transform" }>,
  ): Effect.fn.Return<void, GeneratorDomainError | GeneratorIoError, GeneratorFileSystem> {
    const name = wordOf(normalizeArtifactName(request.name), "transform");
    yield* builder.createEffect(
      `src/routes/transforms/${name.fileStem}.transform.ts`,
      transformSource(name.identifier),
    );
  },
  (effect) => observeExecution("generator", "planning.renderTransform", scaffoldErrors(effect)),
);

/**
 * Checks middleware path syntax with an optional final wildcard.
 * @param value - Requested middleware match path.
 * @returns Whether static/parameter segments and a final wildcard form a supported path.
 */
function middlewarePath(value: string): boolean {
  if (value === "*" || value === "/") return true;
  if (!value.startsWith("/") || value.endsWith("/")) return false;
  return value
    .slice(1)
    .split("/")
    .every((segment, index, values) => {
      if (segment === "*") return index === values.length - 1;
      return /^:[A-Za-z_][A-Za-z0-9_]*$/.test(segment) || !/[*:?{}]/.test(segment);
    });
}

/**
 * Rejects unsupported or incomplete scaffold arguments.
 * @param message - Diagnostic explaining the unsupported arguments.
 * @returns No value; throws AddScaffoldError with RELKIT_ADD_USAGE.
 */
function usage(message: string): never {
  throw new AddScaffoldError(ADD_FAILURE_CODES.usage, message);
}

/**
 * Preserves the renderRoute Promise compatibility API.
 * @param builder - Per-request planning owner.
 * @param request - Normalized scaffold request.
 * @param target - Discovered domain or artifact target.
 * @returns Completion after the existing contract has been applied.
 */
export function renderRoute(
  builder: PlanBuilder,
  request: Extract<AddRequest, { kind: "route" }>,
  target?: DomainTarget,
): Promise<void> {
  return runGeneratorPromise(renderRouteEffect(builder, request, target));
}

/**
 * Preserves the renderMiddleware Promise compatibility API.
 * @param builder - Per-request planning owner.
 * @param request - Normalized scaffold request.
 * @returns Completion after the existing contract has been applied.
 */
export function renderMiddleware(
  builder: PlanBuilder,
  request: Extract<AddRequest, { kind: "middleware" }>,
): Promise<void> {
  return runGeneratorPromise(renderMiddlewareEffect(builder, request));
}

/**
 * Preserves the renderTransform Promise compatibility API.
 * @param builder - Per-request planning owner.
 * @param request - Normalized scaffold request.
 * @returns Completion after the existing contract has been applied.
 */
export function renderTransform(
  builder: PlanBuilder,
  request: Extract<AddRequest, { kind: "transform" }>,
): Promise<void> {
  return runGeneratorPromise(renderTransformEffect(builder, request));
}
