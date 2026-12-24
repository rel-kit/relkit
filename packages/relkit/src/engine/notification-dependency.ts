/**
 * Builds `context.notifications.<service>.<word>`: the client of a notification a handler declared
 * (Labs). What it sends is stored by the private function of the application's notifications
 * service. A function reaches that as a nested call, which joins its transaction; middleware and a
 * raw route as the application itself. A task can call no function, so its host gives it a source.
 */
import { descriptorsOfKind } from "../invocation/descriptor-names.js";
import { getDescriptorIdentity } from "../invocation/identity-resolve.js";
import {
  createNotificationClient,
  type NotificationClientAny,
  type NotificationTarget,
} from "../notifications/client.js";
import type { NotificationDescriptorAny } from "../notifications/define-notification.types.js";
import { builtInMemberOf } from "../services/import-env.js";
import type { DependencyClientBuildOptions, DependencyRefLike } from "./dependencies.types.js";
import { DependencyNotConfiguredError } from "./dependency-errors.js";

const ACCEPT = "notifications.accept";

/** Calls a function of the application by its stored ID, outside every running invocation. */
type SystemCall = (functionId: string, input: unknown) => Promise<unknown>;

/** What a host gives a task in place of a function to call. */
interface NotificationSource {
  readonly invoke: SystemCall;
}

/**
 * Creates the client of one declared notification.
 * @param name - The name the handler declared it under.
 * @param source - What a task's host gave, or a test's own client.
 * @param options - The invocation's declarations and how it calls a function.
 * @returns The client; where the application has no notifications service, `send` fails as not
 *   configured.
 */
export function createNotificationDependencyClient(
  name: string,
  source: unknown,
  options: DependencyClientBuildOptions,
): NotificationClientAny {
  if (isClient(source)) return source;
  const declaration = options.dependencies?.notifications?.[name];
  const target = declaration === undefined ? undefined : targetOf(name, source, options);
  if (target === undefined)
    return Object.freeze({
      send: () => Promise.reject(new DependencyNotConfiguredError("notifications", name)),
    });
  return createNotificationClient(
    name,
    declaration as unknown as NotificationDescriptorAny,
    target,
  );
}

/**
 * The sources of a task's notification clients: each send is a call of its own, in a transaction of
 * its own.
 * @param invoke - Calls a function of the application as `system`.
 * @returns A source for every notification of the application, by stored ID.
 * @example taskNotificationSources((functionId, input) => invoke({ functionId, input, source: "system" }));
 * @experimental Notifications are Labs and can change in any release.
 */
export function taskNotificationSources(
  invoke: SystemCall,
): Readonly<Record<string, NotificationSource>> {
  return Object.fromEntries(
    descriptorsOfKind("notification").map(([, descriptor]) => [
      getDescriptorIdentity(descriptor as never),
      { invoke },
    ]),
  );
}

/** The service's private function, and the way this handler calls it. */
function targetOf(
  name: string,
  source: unknown,
  options: DependencyClientBuildOptions,
): NotificationTarget | undefined {
  const accept = builtInMemberOf(
    ACCEPT,
    descriptorsOfKind("function").map(([, descriptor]) => descriptor),
  );
  const call = isSource(source) ? source.invoke : nestedCall(name, accept?.descriptor, options);
  if (accept === undefined || call === undefined) return undefined;
  const functionId = getDescriptorIdentity(accept.descriptor as never);
  return {
    defaultLocale: accept.props["defaultLocale"] as string,
    accept: (input) => call(functionId, input) as ReturnType<NotificationTarget["accept"]>,
  };
}

function nestedCall(
  name: string,
  descriptor: object | undefined,
  { invokeFunction, signal }: DependencyClientBuildOptions,
): SystemCall | undefined {
  if (invokeFunction === undefined || descriptor === undefined) return undefined;
  return async (functionId, input) =>
    invokeFunction({
      functionId,
      name,
      declaration: descriptor as DependencyRefLike,
      source: descriptor,
      input,
      ...(signal === undefined ? {} : { signal: signal() }),
    });
}

function isClient(value: unknown): value is NotificationClientAny {
  return isRecord(value) && typeof value["send"] === "function";
}

function isSource(value: unknown): value is NotificationSource {
  return isRecord(value) && typeof value["invoke"] === "function";
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object";
}
