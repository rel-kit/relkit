/**
 * The difference between two contracts of one exported service (design D28, Labs), for
 * `relkit service diff`. It sorts every difference into what the application acts on and the other
 * removals and additions. It classifies nothing as breaking and blocks nothing (design D22).
 */
import { canonicalJson } from "relkit/contracts";
import type { ExportContract } from "relkit/services";

/**
 * One difference between two contracts.
 * @experimental
 */
export interface ContractChange {
  /** What changed: `requirement`, `variable`, `prop`, `hook`, `entity`, `field`, a member kind, … */
  readonly kind: string;
  /** Its name, such as `MOYASAR_REGION` or `refund`. */
  readonly name: string;
  /** What about it changed, such as `required` or `schema changed`; absent for a plain add or remove. */
  readonly note?: string;
  /** The application's graph nodes that name it, for a removed member. */
  readonly usedBy?: readonly string[];
}

/**
 * The differences, grouped.
 * @experimental
 */
export interface ContractDiff {
  /** What the application must act on before it upgrades. */
  readonly actOn: readonly ContractChange[];
  /** Every other removal. */
  readonly removed: readonly ContractChange[];
  /** Every other addition. */
  readonly added: readonly ContractChange[];
}

/**
 * How the application uses the service.
 * @experimental
 */
export interface DiffUsage {
  /** The application's nodes that name a member, by its name in the package (`moyasar.refund`). */
  readonly usedBy: (packageName: string) => readonly string[];
  /** Whether a removed entity or field is something to act on: true in an application. */
  readonly entitiesInUse: boolean;
}

/** Collects changes into the three groups. */
class Groups {
  readonly actOn: ContractChange[] = [];
  readonly removed: ContractChange[] = [];
  readonly added: ContractChange[] = [];
  /** Freezes the groups, each sorted by kind and name. */
  result(): ContractDiff {
    const sorted = (list: ContractChange[]) =>
      Object.freeze(
        list.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name)),
      );
    return { actOn: sorted(this.actOn), removed: sorted(this.removed), added: sorted(this.added) };
  }
}

/**
 * Compares the contract of one service in two versions.
 * @param from - The installed or built contract; undefined when that version lacks the service.
 * @param to - The contract of the other version; undefined when it lacks the service.
 * @param usage - How the application uses the service.
 * @returns The differences, grouped and sorted.
 * @experimental
 */
export function diffContracts(
  from: ExportContract | undefined,
  to: ExportContract | undefined,
  usage: DiffUsage,
): ContractDiff {
  const groups = new Groups();
  if (from === undefined || to === undefined) {
    const service = (from ?? to)?.service ?? "";
    (from === undefined ? groups.added : groups.actOn).push({ kind: "service", name: service });
    return groups.result();
  }
  requirements(groups, from, to);
  named(groups, "driver", from.drivers, to.drivers);
  variables(groups, from, to);
  schemaProperties(groups, from.props, to.props);
  hooks(groups, from, to);
  members(groups, from, to, usage);
  entities(groups, from, to, usage.entitiesInUse);
  named(groups, "mount", from.mounts.map(mountName), to.mounts.map(mountName));
  const siblings = setDiff(from.siblings, to.siblings);
  for (const name of siblings.added) groups.actOn.push({ kind: "sibling", name, note: "new" });
  for (const name of siblings.removed) groups.removed.push({ kind: "sibling", name });
  return groups.result();
}

/** New requirements are acted on; removed ones are listed. */
function requirements(groups: Groups, from: ExportContract, to: ExportContract): void {
  const keys = (contract: ExportContract) =>
    contract.requirements.flatMap((entry) =>
      entry.labels.map((label) => (label === "default" ? entry.kind : `${entry.kind} ${label}`)),
    );
  const { added, removed } = setDiff(keys(from), keys(to));
  for (const name of added) groups.actOn.push({ kind: "requirement", name, note: "new" });
  for (const name of removed) groups.removed.push({ kind: "requirement", name });
}

/** Variables: a new required one, a newly required one and a changed kind are acted on. */
function variables(groups: Groups, from: ExportContract, to: ExportContract): void {
  const before = new Map(from.env.map((variable) => [variable.name, variable]));
  const after = new Map(to.env.map((variable) => [variable.name, variable]));
  for (const [name, variable] of after) {
    const old = before.get(name);
    if (old === undefined) {
      if (variable.required) groups.actOn.push({ kind: "variable", name, note: "new, required" });
      else groups.added.push({ kind: "variable", name });
    } else if (old.type !== variable.type)
      groups.actOn.push({ kind: "variable", name, note: `kind ${old.type} → ${variable.type}` });
    else if (!old.required && variable.required)
      groups.actOn.push({ kind: "variable", name, note: "now required" });
  }
  for (const name of before.keys())
    if (!after.has(name)) groups.removed.push({ kind: "variable", name });
}

/** Props: a new required prop, a newly required one and a changed schema are acted on. */
function schemaProperties(groups: Groups, from: unknown, to: unknown): void {
  const before = propertiesOf(from);
  const after = propertiesOf(to);
  for (const [name, schema] of after.properties) {
    const old = before.properties.get(name);
    const required = after.required.has(name) && !hasDefault(schema);
    if (old === undefined) {
      if (required) groups.actOn.push({ kind: "prop", name, note: "new, required" });
      else groups.added.push({ kind: "prop", name });
    } else if (canonicalJson(old) !== canonicalJson(schema))
      groups.actOn.push({ kind: "prop", name, note: "schema changed" });
    else if (required && !before.required.has(name))
      groups.actOn.push({ kind: "prop", name, note: "now required" });
  }
  for (const name of before.properties.keys())
    if (!after.properties.has(name)) groups.removed.push({ kind: "prop", name });
}

/** Hooks: a new required hook, a newly required one and a changed schema are acted on. */
function hooks(groups: Groups, from: ExportContract, to: ExportContract): void {
  for (const [name, hook] of Object.entries(to.hooks)) {
    const old = from.hooks[name];
    if (old === undefined) {
      if (hook.required) groups.actOn.push({ kind: "hook", name, note: "new, required" });
      else groups.added.push({ kind: "hook", name });
    } else if (canonicalJson([old.input, old.output]) !== canonicalJson([hook.input, hook.output]))
      groups.actOn.push({ kind: "hook", name, note: "schema changed" });
    else if (!old.required && hook.required)
      groups.actOn.push({ kind: "hook", name, note: "now required" });
  }
  for (const name of Object.keys(from.hooks))
    if (to.hooks[name] === undefined) groups.removed.push({ kind: "hook", name });
}

/** Members and middleware: a removed one the application names is acted on. */
function members(groups: Groups, from: ExportContract, to: ExportContract, usage: DiffUsage): void {
  const all = (contract: ExportContract) => [
    ...Object.entries(contract.members).flatMap(([kind, list]) =>
      list.map((member) => `${kind}\u0000${member.name}`),
    ),
    ...contract.middleware.map((name) => `middleware\u0000${name}`),
  ];
  const { added, removed } = setDiff(all(from), all(to));
  for (const key of added) groups.added.push(memberChange(key));
  for (const key of removed) {
    const usedBy = usage.usedBy(key.split("\u0000")[1] ?? "");
    if (usedBy.length > 0) groups.actOn.push({ ...memberChange(key), note: "removed", usedBy });
    else groups.removed.push(memberChange(key));
  }
}

/** A member's change, named by its word in the package. */
function memberChange(key: string): ContractChange {
  const [kind = "", name = ""] = key.split("\u0000");
  return { kind, name: name.slice(name.indexOf(".") + 1) };
}

/** Entities and their fields; in an application a removed one is acted on. */
function entities(groups: Groups, from: ExportContract, to: ExportContract, inUse: boolean) {
  const removedTo = inUse ? groups.actOn : groups.removed;
  const after = new Map(to.entities.map((entity) => [entity.name, entity]));
  const before = new Map(from.entities.map((entity) => [entity.name, entity]));
  for (const name of after.keys())
    if (!before.has(name)) groups.added.push({ kind: "entity", name });
  for (const [name, entity] of before) {
    const next = after.get(name);
    if (next === undefined) {
      removedTo.push({ kind: "entity", name, ...(inUse ? { note: "removed" } : {}) });
      continue;
    }
    const fields = setDiff(
      entity.fields.map((field) => field.name),
      next.fields.map((field) => field.name),
    );
    for (const field of fields.added)
      groups.added.push({ kind: "field", name: `${name}.${field}` });
    for (const field of fields.removed)
      removedTo.push({
        kind: "field",
        name: `${name}.${field}`,
        ...(inUse ? { note: "removed" } : {}),
      });
  }
}

/** Adds and removes plain names. */
function named(groups: Groups, kind: string, from: readonly string[], to: readonly string[]) {
  const { added, removed } = setDiff(from, to);
  for (const name of added) groups.added.push({ kind, name });
  for (const name of removed) groups.removed.push({ kind, name });
}

/** The names only in `to` and only in `from`. */
function setDiff(from: readonly string[], to: readonly string[]) {
  const before = new Set(from);
  const after = new Set(to);
  return {
    added: [...after].filter((name) => !before.has(name)),
    removed: [...before].filter((name) => !after.has(name)),
  };
}

/** A suggested mount as one line. */
function mountName(mount: ExportContract["mounts"][number]): string {
  return mount.kind === "route"
    ? `${mount.method} ${mount.path} → ${mount.target}`
    : `middleware ${mount.path} → ${mount.target}`;
}

/** The properties and required names of an object schema; none for null. */
function propertiesOf(schema: unknown) {
  const value = (schema ?? {}) as {
    readonly properties?: Readonly<Record<string, unknown>>;
    readonly required?: readonly string[];
  };
  return {
    properties: new Map(Object.entries(value.properties ?? {})),
    required: new Set(value.required ?? []),
  };
}

/** Whether a property schema has a default, so the application need not give it. */
function hasDefault(schema: unknown): boolean {
  return typeof schema === "object" && schema !== null && "default" in schema;
}
