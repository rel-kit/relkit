/**
 * `relkit check` for the functions of the built-in notifications service that take a user from their
 * input (design D7, Labs). A route or a tool that calls one lets whoever reaches it act for any user,
 * so only a function of the application may, which decides first.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { importProvenance } from "../imported-members.js";
import { NORMALIZE_CODES, type NormalizedDescriptor } from "../normalize-types.js";
import { isRecord, refId } from "../normalize-utils.js";

/** The words of the public functions that are for handlers. */
const FOR_HANDLERS: ReadonlySet<string> = new Set(["addToGroup", "removeFromGroup", "removeUser"]);

/**
 * The diagnostics of routes, tools and service lists that name a function they must not. A function
 * that lists a private one is refused with every other private member, by the dependency lists.
 * @param descriptors - Normalized descriptors.
 * @returns One error for each name, at its file.
 * @experimental Notifications are Labs and can change in any release.
 */
export function notificationCallerDiagnostics(
  descriptors: readonly NormalizedDescriptor[],
): readonly Diagnostic[] {
  const own = descriptors.filter(isOwnFunction);
  const kept = new Set(own.filter(({ exposure }) => exposure === "internal").map(({ id }) => id));
  const forHandlers = new Set(
    own.map(({ id }) => id).filter((id) => FOR_HANDLERS.has(id.slice(id.lastIndexOf(".") + 1))),
  );
  return descriptors.flatMap((entry) =>
    calledBy(entry).flatMap((target) => {
      if (forHandlers.has(target)) return [serverOnly(entry, target)];
      return kept.has(target) ? [keptPrivate(entry, target)] : [];
    }),
  );
}

/** What a descriptor lets its own caller reach: nobody decides in between. */
function calledBy({ kind, value }: NormalizedDescriptor): readonly string[] {
  if (!isRecord(value)) return [];
  if (kind === "service")
    return importProvenance(value).import?.builtIn === true ? [] : refsOf(value["functions"]);
  if (kind !== "route" && kind !== "tool") return [];
  const target = refId(value["target"]);
  const { dependencies } = value;
  return [
    ...(target === undefined ? [] : [target]),
    ...(isRecord(dependencies) ? refsOf(dependencies["functions"]) : []),
  ];
}

function refsOf(list: unknown): readonly string[] {
  const values = isRecord(list) ? Object.values(list) : list;
  if (!Array.isArray(values)) return [];
  return values
    .map((entry: unknown) => (typeof entry === "string" ? entry : refId(entry)))
    .filter((id) => id !== undefined);
}

function serverOnly({ kind, id, source }: NormalizedDescriptor, target: string): Diagnostic {
  return createDiagnostic({
    code: "RELKIT_NOTIFICATION_SERVER_ONLY",
    severity: "error",
    message: `The ${kind} ${id} names ${target}, which takes the user from its input, so its caller could act for any user.`,
    suggestion: `Call ${target} from a function of the application that decides who may, and name that function here.`,
    location: source,
  });
}

function keptPrivate({ kind, id, source }: NormalizedDescriptor, target: string): Diagnostic {
  return createDiagnostic({
    code: NORMALIZE_CODES.dependencyPrivate,
    severity: "error",
    message: `The ${kind} ${id} calls ${target}, which the notifications service keeps to itself.`,
    suggestion: "Call one of your functions, and send the notification there.",
    location: source,
  });
}

function isOwnFunction({ kind, value }: NormalizedDescriptor): boolean {
  return kind === "function" && isRecord(value) && importProvenance(value).import?.builtIn === true;
}
