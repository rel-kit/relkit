/**
 * Plans `relkit add notification` (Labs): the descriptor in the selected service and, when the
 * application has no notifications service, that service and its routes. With `--provider` it adds
 * the push entry when there is none, turns push on in the new descriptor and, for an adapter that
 * proves the user to the provider, writes the route of `getPushIdentity`. Every step is planned, so
 * one that cannot be done writes nothing. No migration is created here: the output names it.
 */

import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { ADD_FAILURE_CODES, AddScaffoldError, type AddRequest } from "create-relkit/add-types";
import { GeneratorFileSystem } from "create-relkit/generator-filesystem";
import { domainError, domainTry, scaffoldErrors } from "create-relkit/generator-errors";
import { assertAvailableId, domainArtifact, type DomainTarget } from "./domain-planning.js";
import { PlanBuilder } from "./plan-builder.js";
import { PUSH_PROVIDERS, pushProviderRow } from "./push-providers.js";
import {
  IDENTITY_FUNCTION,
  notificationDescriptorSource,
  pushIdentityRoute,
} from "./render-notification-sources.js";
import {
  createRouteEffect,
  ensureNotificationsServiceEffect,
  type NotificationsServiceTarget,
} from "./render-notifications-service.js";
import { planProviderEntryEffect, usedProviderEntry } from "./render-provider-entry.js";

/** The planned request of the command. */
type NotificationRequest = Extract<AddRequest, { kind: "notification" }>;

/**
 * Plans a notification.
 * @param builder - Per-request planning owner.
 * @param target - The service that owns the notification.
 * @param request - The normalized request.
 * @returns The descriptor.
 * @example yield* renderNotificationEffect(builder, target, request);
 * @experimental Notifications are Labs and can change in any release.
 */
export const renderNotificationEffect = Effect.fn("Scaffold.renderNotification")(
  function* (builder: PlanBuilder, target: DomainTarget, request: NotificationRequest) {
    if (target.service?.mounted === true)
      return yield* domainError(
        new AddScaffoldError(
          ADD_FAILURE_CODES.usage,
          `${target.servicePath} mounts a service the application did not write, so it holds no notification. Name one of your services with --service.`,
        ),
      );
    const artifact = yield* domainTry(() =>
      domainArtifact(target, request.name, "notifications", "notification", "notification"),
    );
    yield* domainTry(() => assertAvailableId(builder, artifact));

    const service = yield* ensureNotificationsServiceEffect(builder, target, request.serviceFolder);
    if (request.provider !== undefined) yield* planPushEffect(builder, service, request.provider);
    yield* builder.createEffect(
      artifact.path,
      notificationDescriptorSource(artifact, request.provider !== undefined),
    );
    yield* builder.registerArtifactEffect("notification", {
      domain: target.domain.fileStem,
      path: artifact.path,
      binding: artifact.binding,
      id: artifact.id,
    });

    return artifact;
  },
  (effect) => observeExecution("generator", "planning.renderNotification", scaffoldErrors(effect)),
);

/** Plans the push entry, or says which one is used, and the identity route the entry needs. */
const planPushEffect = Effect.fn("Scaffold.notificationPush")(function* (
  builder: PlanBuilder,
  service: NotificationsServiceTarget,
  provider: string,
) {
  const used = usedProviderEntry(builder, "push");
  // The parser refused a value outside the table.
  const row =
    used === undefined
      ? pushProviderRow(provider)
      : PUSH_PROVIDERS.find(({ factory }) => factory === used.adapter);
  if (used === undefined && row !== undefined) {
    const entry = yield* planProviderEntryEffect(builder, "push", row, "relkit add notification");
    yield* builder.noteEffect(
      `Pushes use the new entry ${entry} (${row.factory}) with relkit dev --send-push and relkit start; set ${row.variables.join(", ")} first. Without the flag, relkit dev stores them in the local outbox.`,
    );
    yield* builder.noteEffect(
      `If a notification's url is a path, write ${row.factory}({ appUrl: "https://your-app.example" }) in relkit.config.ts: without appUrl the push has no link.`,
    );
  }
  if (used !== undefined) {
    const adapter = used.adapter === undefined ? "" : ` (${used.adapter})`;
    yield* builder.noteEffect(
      `Pushes use the existing push entry ${used.name}${adapter}; the configuration is unchanged.`,
    );
  }

  if (row?.identity !== true || (yield* hasIdentityRouteEffect(builder, service))) return;
  yield* createRouteEffect(builder, pushIdentityRoute(service.folder, service.name));
});

/** Tells whether a route file names the identity function already, wherever the application put it. */
const hasIdentityRouteEffect = Effect.fn("Scaffold.hasIdentityRoute")(function* (
  builder: PlanBuilder,
  service: NotificationsServiceTarget,
) {
  const fs = yield* GeneratorFileSystem;
  const paths = yield* fs.glob(builder.discovery.projectRoot, "src/routes/**/*.ts");
  const sources = yield* Effect.forEach(paths, (path) => builder.readEffect(path));

  return sources.some((source) => source.includes(`"${service.name}.${IDENTITY_FUNCTION}"`));
});
