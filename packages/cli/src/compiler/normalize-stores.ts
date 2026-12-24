/**
 * Which store each feature needs, and the `relkit check` error for a feature without it. An
 * application without an event entry still publishes events and runs their ephemeral functions in
 * process; only a durable event function needs a Postgres `database`.
 */
import { importProvenance } from "./imported-members.js";
import { providerMaps } from "./normalize-graph-app.js";
import { add } from "./normalize-pass-utils.js";
import type { NormalizedDescriptor, NormalizationWork } from "./normalize-types.js";
import { isRecord } from "./normalize-utils.js";

/** The code of a feature whose store the application does not declare. */
export const STORE_REQUIRED = "RELKIT_APP_STORE_REQUIRED";

const CACHE = "cache: { default: redis() }";
const POSTGRES = "database: { default: postgres() }";

/** The capabilities whose entry sends something to a person, which development does not. */
const SENT_IN_PRODUCTION: ReadonlySet<string> = new Set(["email", "push"]);

/**
 * Lists the entry names of the application that serve a capability.
 * @param application - Application descriptor metadata.
 * @param capability - Provider capability, or `database` for the database entries.
 * @returns The names, possibly none.
 */
export function entryNames(application: unknown, capability: string): readonly string[] {
  const value = isRecord(application) ? application : {};
  const profiles =
    capability === "database"
      ? isRecord(value.database)
        ? value.database.profiles
        : undefined
      : new Map(providerMaps(value)).get(capability);
  return isRecord(profiles) ? Object.keys(profiles).sort() : [];
}

/**
 * Tells whether a descriptor without a connection runs in process because no entry serves events:
 * an ephemeral event function, or an event that no durable function consumes.
 * @param work - Invocation-owned normalization state.
 * @param descriptor - Descriptor whose provider selection found no entry.
 * @returns True when the descriptor needs no event store.
 */
export function runsInProcess(work: NormalizationWork, descriptor: NormalizedDescriptor): boolean {
  if (descriptor.kind !== "event" && descriptor.kind !== "event-trigger") return false;
  if (entryNames(application(work), "event").length > 0) return false;
  if (descriptor.kind === "event-trigger") return !isDurableTrigger(descriptor);
  return !work.descriptors.some(
    (entry) =>
      entry.kind === "event-trigger" &&
      isDurableTrigger(entry) &&
      isRecord(entry.value) &&
      entry.value.eventId === descriptor.id,
  );
}

/**
 * Reports `RELKIT_APP_STORE_REQUIRED` when no entry of the application serves the capability a
 * feature needs. An event whose durable function needs the store is left to that function, and an
 * email or a push without an entry fails only the production check: development and tests send none.
 * @param work - Invocation-owned normalization state and diagnostics.
 * @param descriptor - Feature that names no connection.
 * @param capability - Capability the feature needs, or `database` for a database service.
 * @returns True when the application has no such entry, whether or not a diagnostic was added.
 */
export function checkStore(
  work: NormalizationWork,
  descriptor: NormalizedDescriptor,
  capability: string,
): boolean {
  if (entryNames(application(work), capability).length > 0) return false;
  if (SENT_IN_PRODUCTION.has(capability) && work.input.mode !== "production") return true;
  if (descriptor.kind !== "event")
    add(work, descriptor, STORE_REQUIRED, storeMessage(descriptor, capability));
  return true;
}

/**
 * Says what a feature needs and the entry to add.
 * @param descriptor - Feature without its store.
 * @param capability - Capability it needs.
 * @returns One line naming the feature and the `defineApp` key.
 */
function storeMessage(descriptor: NormalizedDescriptor, capability: string): string {
  const id = descriptor.id;
  if (descriptor.kind === "event-trigger") {
    const value = isRecord(descriptor.value) ? descriptor.value : {};
    const generated = isRecord(value.generated) ? value.generated : {};
    const name = typeof generated.functionId === "string" ? generated.functionId : id;
    return `event function "${name}" is durable and needs a Postgres database. Add ${POSTGRES} to defineApp, or set delivery: "ephemeral".`;
  }
  if (capability === "job")
    return `job "${id}" needs a job service in providers or a Postgres database. Add ${POSTGRES} to defineApp.`;
  if (capability === "model")
    return `agent "${id}" needs a model in providers. Add providers: { ai: { default: langchainModel({ model: "…" }) } } to defineApp, or give the agent its own model.`;
  if (capability === "agent-state")
    return `agent "${id}" keeps its threads in cache. Add ${CACHE} to defineApp.`;
  if (capability === "database")
    return `database service "${id}" needs database. Add ${POSTGRES} or database: { default: sqlite() } to defineApp, or give the service a client.`;
  if (capability === "email")
    return `email "${id}" needs an email service in providers to send outside development. Add providers: { email: { default: resend() } } to defineApp.`;
  if (capability === "push")
    return `notification "${id}" needs a push service in providers.push to send outside development. Add providers: { push: { default: fcm() } } to defineApp, or turn push off in its channels.`;
  if (capability === "bucket")
    return `bucket "${id}" needs storage. Add storage: { default: s3() } to defineApp.`;
  const message = `${descriptor.kind} "${id}" needs cache. Add ${CACHE} to defineApp`;
  // The live channel of the notifications service: its application chose the service, not a channel.
  const mount = isRecord(descriptor.value) ? importProvenance(descriptor.value).import : undefined;
  return mount?.builtIn === true
    ? `${message}, or turn the live inbox off with defineNotificationsService({ inbox: { live: false } }).`
    : `${message}.`;
}

/**
 * Reads the application descriptor of a compilation.
 * @param work - Invocation-owned normalization state.
 * @returns The application value, if any.
 */
function application(work: NormalizationWork): unknown {
  return work.descriptors.find((entry) => entry.kind === "app")?.value;
}

/**
 * Tells whether an event trigger keeps its deliveries.
 * @param descriptor - Generated event trigger.
 * @returns True unless its delivery is `ephemeral`.
 */
function isDurableTrigger(descriptor: NormalizedDescriptor): boolean {
  return !isRecord(descriptor.value) || descriptor.value.delivery !== "ephemeral";
}

/**
 * Lists the entry names that serve a capability, for a check error.
 * @param application - Application descriptor metadata.
 * @param capability - Required provider capability.
 * @returns The quoted names joined with commas, or `none`.
 */
export function entryList(application: unknown, capability: string): string {
  const names = entryNames(application, capability);
  return names.length === 0 ? "none" : names.map((name) => `"${name}"`).join(", ");
}

/**
 * Says which entries could serve a feature that names none (`RELKIT_CONNECTION_REQUIRED`).
 * @param descriptor - Feature without `connection`.
 * @param application - Application descriptor metadata.
 * @param capability - Capability the feature needs.
 * @returns One line listing the names.
 */
export function connectionRequired(
  descriptor: NormalizedDescriptor,
  application: unknown,
  capability: string,
): string {
  const kind = descriptor.kind === "service" ? "database service" : descriptor.kind;
  return `${kind} "${descriptor.id}" needs a connection: ${entryList(application, capability)} can serve it, and none is keyed "default". Name one with connection.`;
}
