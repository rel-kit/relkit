/**
 * Plans the notifications service that the first `relkit add notification` needs (Labs): the folder
 * with `defineNotificationsService()`, its routes, and the cache entry its live inbox takes when the
 * application has none. An application that has the service keeps it as it is.
 */

import { dirname } from "node:path";
import { Effect } from "effect";
import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";
import {
  domainError,
  domainTry,
  publicFailure,
  type GeneratorDomainError,
} from "create-relkit/generator-errors";
import { routePathToFilePath } from "../compiler/index.js";
import { normalizeArtifactName, type NormalizedArtifactName } from "./add-name.js";
import { CREATE_MIGRATION } from "./add-transaction-process.js";
import type { DomainTarget } from "./domain-planning.js";
import { PlanBuilder } from "./plan-builder.js";
import { ensureProviderProfileEffect } from "./provider-planning.js";
import {
  notificationRoutes,
  notificationsServiceSource,
  type NotificationRouteFile,
} from "./render-notification-sources.js";
import { scaffoldServiceBoundary } from "./scaffold-layout.js";

/** The call that mounts the service. */
const MOUNT = "defineNotificationsService";
/** The folder of the service when `--service-folder` is left out. */
const DEFAULT_FOLDER = "notifications";

/** The notifications service of the application, after the plan. */
export interface NotificationsServiceTarget {
  /** Its folder's name, which its routes begin with. */
  readonly folder: string;
  /** Its name, which its functions begin with. */
  readonly name: string;
}

/**
 * Finds the application's notifications service, or plans one.
 * @param builder - Per-request planning owner.
 * @param target - The service that owns the notification.
 * @param requested - The value of `--service-folder`, if any.
 * @returns The service's folder and name.
 * @example yield* ensureNotificationsServiceEffect(builder, target, undefined);
 * @experimental Notifications are Labs and can change in any release.
 */
export const ensureNotificationsServiceEffect = Effect.fn("Scaffold.notificationsService")(
  function* (builder: PlanBuilder, target: DomainTarget, requested: string | undefined) {
    const folder = yield* domainTry(() => normalizeArtifactName(requested ?? DEFAULT_FOLDER));
    const mounted = builder.discovery.artifacts.find(({ factory }) => factory === MOUNT);
    if (mounted?.domain !== undefined) {
      const existing = normalizeArtifactName(mounted.domain);
      if (requested === undefined || existing.fileStem === folder.fileStem)
        return { folder: existing.fileStem, name: existing.identifier };
      return yield* refuse(
        ADD_FAILURE_CODES.usage,
        `The application has its notifications service in ${dirname(mounted.path)}, and it has one. Leave --service-folder out.`,
      );
    }

    yield* assertRequirementsEffect(builder);
    yield* assertFolderFreeEffect(builder, target, folder);
    yield* createServiceEffect(builder, folder);

    return { folder: folder.fileStem, name: folder.identifier };
  },
);

/**
 * Plans one route file at the path its URL gives.
 * @param builder - Per-request planning owner.
 * @param route - The URL path and the source.
 * @returns Completion after the file is planned; a file that exists stops the command.
 * @example yield* createRouteEffect(builder, pushIdentityRoute("notifications", "notifications"));
 * @experimental Notifications are Labs and can change in any release.
 */
export const createRouteEffect = Effect.fn("Scaffold.notificationRoute")(
  (builder: PlanBuilder, { path, source }: NotificationRouteFile) =>
    builder.createEffect(routePathToFilePath(path), source),
);

/** Stops before a write when the service would have no database or no user to read. */
const assertRequirementsEffect = Effect.fn("Scaffold.notificationsRequirements")(function* (
  builder: PlanBuilder,
) {
  const { services } = builder.discovery;
  for (const [capability, needs] of [
    ["auth", "sign-in, to know whose inbox it reads"],
    ["database", "a database, to keep the inbox in"],
  ] as const) {
    if (services.some((service) => service.capability === capability)) continue;
    return yield* refuse(
      ADD_FAILURE_CODES.usage,
      `The notifications service needs ${needs}, and the application has none, so nothing was written. Run relkit add ${capability} first.`,
    );
  }
});

/** Stops when the folder belongs to another service, also to one this request creates. */
const assertFolderFreeEffect = Effect.fn("Scaffold.notificationsFolder")(function* (
  builder: PlanBuilder,
  target: DomainTarget,
  folder: NormalizedArtifactName,
) {
  const taken =
    target.domain.fileStem === folder.fileStem
      ? target.servicePath
      : builder.discovery.services.find(({ domain }) => domain === folder.fileStem)?.path;
  if (taken === undefined) return;
  return yield* refuse(
    ADD_FAILURE_CODES.collision,
    `${dirname(taken)} holds another service, so nothing was written. Name a free folder for the notifications service with --service-folder <name>. The folder also names its routes and tables.`,
  );
});

/** Plans the service, its routes, its cache entry and the commands that create its tables. */
const createServiceEffect = Effect.fn("Scaffold.createNotificationsService")(function* (
  builder: PlanBuilder,
  folder: NormalizedArtifactName,
) {
  const path = yield* domainTry(() => scaffoldServiceBoundary(builder.discovery, folder.fileStem));
  yield* builder.createEffect(path, notificationsServiceSource(folder.identifier));
  yield* Effect.forEach(
    notificationRoutes(folder.fileStem, folder.identifier),
    (route) => createRouteEffect(builder, route),
    { discard: true },
  ).pipe(Effect.mapError(namingTheFolderFlag));
  yield* ensureCacheEffect(builder);

  yield* builder.nextStepEffect(CREATE_MIGRATION);
  yield* builder.nextStepEffect("relkit db migrate up");
});

/** Plans the cache entry the live inbox of a service without options takes, and says so when it is new. */
const ensureCacheEffect = Effect.fn("Scaffold.notificationsCache")(function* (
  builder: PlanBuilder,
) {
  const isNew = !builder.profiles.some(({ capability }) => capability === "cache");
  const entry = yield* ensureProviderProfileEffect(builder, "cache");
  if (!isNew) return;
  yield* builder.noteEffect(
    `The live inbox uses the new entry cache.${entry} (redis); set REDIS_URL first. To run without Redis, remove the entry and write ${MOUNT}({ inbox: { live: false } }).`,
  );
});

/** Adds the way out to a route file that is in the way: the routes begin with the service's folder. */
function namingTheFolderFlag<Failure>(failure: Failure): Failure | GeneratorDomainError {
  const cause = publicFailure(failure);
  if (!(cause instanceof AddScaffoldError) || cause.code !== ADD_FAILURE_CODES.collision)
    return failure;
  return domainError(
    new AddScaffoldError(
      cause.code,
      `${cause.message} Nothing was written. Move that file, or give the notifications service and its routes another folder with --service-folder <name>.`,
    ),
  );
}

/** Fails with a public scaffold error. */
function refuse(code: "RELKIT_ADD_USAGE" | "RELKIT_ADD_COLLISION", message: string) {
  return Effect.fail(domainError(new AddScaffoldError(code, message)));
}
