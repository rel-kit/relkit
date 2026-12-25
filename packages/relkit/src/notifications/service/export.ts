/**
 * The notifications service as an export (design D2), with its live channel or without it. `relkit
 * build` writes a package's contract and attaches its members; RelKit's own build has no such step,
 * so both are derived here from one list of modules, and cannot name a member the other lacks.
 */
import manifest from "../../../package.json" with { type: "json" };
import { describeEntity } from "../../database/entity-description.js";
import { isJsonSchemaAvailable, getJsonSchema } from "../../schema/json-schema.js";
import { defineService } from "../../services/define-service.js";
import { attachExportContract } from "../../services/export-contract.js";
import type { ExportedService } from "../../services/export-contract.types.js";
import { attachExportMembers, type ExportMemberEntry } from "../../services/export-members.js";
import { exportService } from "../../services/export-service.js";
import type { ExportedServiceAny } from "../../services/export-service.types.js";
import { notificationEntities } from "./entities.js";
import * as functions from "./functions.js";
import { inbox } from "./inbox.channel.js";
import { notificationsProps } from "./options.js";
import * as errors from "./errors.js";
import { withoutChannels } from "./without-channels.js";

const SERVICE = "notifications";
const DRIVERS = ["mysql", "postgres", "sqlite"];
const DESCRIPTION =
  "The inbox, the preferences, the devices and the groups of the application's notifications.";

/** Called by the client a handler sends with, and by nothing else. */
const PRIVATE: ReadonlySet<string> = new Set([`${SERVICE}.accept`, `${SERVICE}.cancel`]);

const membersOf = (live: boolean): readonly ExportMemberEntry[] => [
  ...Object.entries(functions).map(([word, module]) => ({
    name: `${SERVICE}.${word}`,
    kind: "function",
    module: live ? module : withoutChannels(module),
  })),
  ...(live ? [{ name: `${SERVICE}.inbox`, kind: "channel", module: { inbox } }] : []),
  ...Object.keys(errors).map((word) => ({
    name: `${SERVICE}.${word}`,
    kind: "error",
    module: errors,
  })),
  ...Object.entries(notificationEntities).map(([key, entity]) => ({
    name: `${SERVICE}.${key}`,
    kind: "entity",
    module: { [key]: entity },
  })),
];

const namesOf = (members: readonly ExportMemberEntry[], kind: string) =>
  members
    .filter((member) => member.kind === kind)
    .map((member) => member.name)
    .sort();

const propsSchema = getJsonSchema(notificationsProps, { direction: "input" });

type FunctionModules = typeof functions;
type Errors = typeof errors;

/** The member types by key, which the generated registry reads as it reads a package's. */
type Members = { readonly [Word in keyof Errors & string as `error:${Word}`]: Errors[Word] } & {
  readonly [
    Word in keyof FunctionModules & string as `function:${Word}`
  ]: FunctionModules[Word][Word & keyof FunctionModules[Word]];
} & { readonly "channel:inbox": typeof inbox };

/**
 * The export `defineNotificationsService` mounts, which the generated registry names.
 * @experimental Notifications are Labs and can change in any release.
 */
export type NotificationsExport = ExportedService<
  never,
  ExportedServiceAny,
  typeof notificationEntities
> & { readonly "~members"?: Members };

/** The export with its live channel. */
export const liveExport: NotificationsExport = exportWith(true);

/** The export for an application that turned the channel off, so that it needs no `cache` entry. */
export const quietExport: NotificationsExport = exportWith(false);

function exportWith(live: boolean): NotificationsExport {
  const members = membersOf(live);
  const functionNames = namesOf(members, "function");
  const listed = functionNames.filter((name) => !PRIVATE.has(name));
  const exported = exportService(defineService({ functions: listed } as {}), {
    description: DESCRIPTION,
    props: notificationsProps,
  });
  const contract = {
    formatVersion: 1,
    package: { name: manifest.name, version: manifest.version },
    relkit: manifest.version,
    service: SERVICE,
    description: DESCRIPTION,
    members: {
      ...(live ? { channel: namesOf(members, "channel").map((name) => ({ name })) } : {}),
      error: namesOf(members, "error").map((name) => ({ name })),
      function: functionNames.map((name) => ({
        name,
        exposure: PRIVATE.has(name) ? "internal" : "public",
      })),
    },
    // Not the channel's: `relkit check` reports the store of a channel, and names `live: false`.
    requirements: [{ kind: "database", labels: ["default"] }],
    drivers: DRIVERS,
    env: [],
    props: isJsonSchemaAvailable(propsSchema) ? propsSchema.schema : null,
    hooks: {},
    entities: Object.entries(notificationEntities).map(([key, entity]) => ({
      ...describeEntity(entity),
      key,
    })),
    middleware: [],
    mounts: [],
    siblings: [],
    messages: {},
  };
  // No URL: the export is a part of the relkit that mounts it, so there is no second copy to find.
  return attachExportMembers(attachExportContract(exported, contract), members);
}
