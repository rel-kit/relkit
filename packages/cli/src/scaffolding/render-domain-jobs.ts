/** Plans selected job and workflow artifacts with the existing execution profile and service boundary, retaining durable version and exposure choices. */

import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { GeneratorFileSystem } from "create-relkit/generator-filesystem";
import {
  scaffoldErrors,
  type GeneratorDomainError,
  type GeneratorIoError,
} from "create-relkit/generator-errors";
import { runGeneratorPromise } from "create-relkit/generator-runtime";
import type { AddRequest } from "create-relkit/add-types";

import {
  addPublicMemberEffect,
  assertAvailableId,
  domainArtifact,
  type DomainTarget,
} from "./domain-planning.js";
import { usage } from "./domain-artifact.js";
import { PlanBuilder } from "./plan-builder.js";
import { referenceName } from "./scaffold-names.js";
import { registerEffect } from "./render-domain-register.js";
import { ensureProviderProfileEffect } from "./provider-planning.js";
import { taskJobSource, taskSource } from "./render-domain-sources.js";

import type { RenderedArtifact } from "./render-domain.types.js";
/**
 * Plans job through the owning request and typed filesystem authority.
 * @param builder - Per-request planning owner.
 * @param target - Discovered domain or artifact target.
 * @param request - Normalized scaffold request.
 * @returns The planned job source path and binding after request-state registration.
 */
export const renderJobEffect = Effect.fn("Scaffold.renderJob")(
  function* (
    builder: PlanBuilder,
    target: DomainTarget,
    request: Extract<AddRequest, { kind: "job" }>,
  ): Effect.fn.Return<
    RenderedArtifact,
    GeneratorDomainError | GeneratorIoError,
    GeneratorFileSystem
  > {
    const taskTarget =
      taskJobTarget(builder, target, request.target) ??
      (yield* renderTaskEffect(builder, target, {
        ...request,
        kind: "task",
        name: request.target,
        version: "1",
        execution: "durable",
      }));
    const profile = yield* ensureProviderProfileEffect(builder, "job", {
      requested: request.profile,
    });
    // A job keeps its own ID in every service form and takes its `name` without one, so the
    // scaffold writes the full stored ID.
    const artifact = domainArtifact(target, request.name, "jobs", "job", "job", "dotted");
    assertAvailableId(builder, artifact);
    const sameName = builder.artifacts.find(
      (other) => other.kind === "job" && other.binding === artifact.binding,
    );
    if (sameName !== undefined)
      usage(
        `The job ${sameName.id ?? sameName.binding} already has the name ${artifact.binding}. A job's name is its word and unique across the application: choose another word.`,
      );
    yield* builder.createEffect(
      artifact.path,
      taskJobSource(artifact, referenceName(target.domain, taskTarget), profile),
    );
    yield* registerEffect(builder, target, "job", artifact);
    yield* addPublicMemberEffect(builder, target, "jobs", artifact, artifact.path);
    return artifact;
  },
  (effect) => observeExecution("generator", "planning.renderJob", scaffoldErrors(effect)),
);

/**
 * Plans task through the owning request and typed filesystem authority.
 * @param builder - Per-request planning owner.
 * @param target - Discovered domain or artifact target.
 * @param request - Normalized scaffold request.
 * @returns The planned task source path and binding after request-state registration.
 */
export const renderTaskEffect = Effect.fn("Scaffold.renderTask")(
  function* (
    builder: PlanBuilder,
    target: DomainTarget,
    request: Extract<AddRequest, { kind: "task" }>,
  ): Effect.fn.Return<
    RenderedArtifact,
    GeneratorDomainError | GeneratorIoError,
    GeneratorFileSystem
  > {
    const artifact = domainArtifact(target, request.name, "tasks", "task", "task");
    assertAvailableId(builder, artifact);
    yield* builder.createEffect(
      artifact.path,
      taskSource(artifact, request.version, request.execution),
    );
    yield* registerEffect(builder, target, "task", artifact);
    yield* addPublicMemberEffect(builder, target, "tasks", artifact, artifact.path);
    return artifact;
  },
  (effect) => observeExecution("generator", "planning.renderTask", scaffoldErrors(effect)),
);

/**
 * Preserves the renderJob Promise compatibility API.
 * @param builder - Per-request planning owner.
 * @param target - Discovered domain or artifact target.
 * @param request - Normalized scaffold request.
 * @returns The planned job source path and binding after typed planning settles.
 */
export function renderJob(
  builder: PlanBuilder,
  target: DomainTarget,
  request: Extract<AddRequest, { kind: "job" }>,
): Promise<RenderedArtifact> {
  return runGeneratorPromise(renderJobEffect(builder, target, request));
}

/**
 * Preserves the renderTask Promise compatibility API.
 * @param builder - Per-request planning owner.
 * @param target - Discovered domain or artifact target.
 * @param request - Normalized scaffold request.
 * @returns The planned task source path and binding after typed planning settles.
 */
export function renderTask(
  builder: PlanBuilder,
  target: DomainTarget,
  request: Extract<AddRequest, { kind: "task" }>,
): Promise<RenderedArtifact> {
  return runGeneratorPromise(renderTaskEffect(builder, target, request));
}

function taskJobTarget(builder: PlanBuilder, target: DomainTarget, requested: string) {
  // An ID-less task has no static ID, so `<service>.<word>` is matched by its word.
  const word = [target.domain.fileStem, target.domain.identifier]
    .map((service) => `${service}.`)
    .reduce(
      (value, prefix) => (value.startsWith(prefix) ? value.slice(prefix.length) : value),
      requested,
    );
  return builder.artifacts.find(
    (item) =>
      item.domain === target.domain.fileStem &&
      item.kind === "task" &&
      (item.id === requested ||
        [item.binding, item.path.split("/").at(-1)?.split(".")[0]].includes(word)),
  );
}
