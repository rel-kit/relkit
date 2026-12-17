/**
 * The terminal text of `relkit service diff` and `relkit service info` (design D28 and D29, Labs).
 * Pure: the command reads the contracts and passes them here.
 */
import type { ExportContract } from "relkit/services";
import type { ContractChange, ContractDiff } from "../imports/contract-diff.js";
import type { ImportBinding } from "../imports/import-graph.js";

/**
 * Formats a diff in its three groups.
 * @param title - The first line, naming the service and both versions.
 * @param diff - The grouped differences.
 * @param note - A line to add, such as when the application has no graph yet.
 * @returns The lines to print.
 * @experimental
 */
export function formatDiff(title: string, diff: ContractDiff, note?: string): string {
  const empty = diff.actOn.length + diff.removed.length + diff.added.length === 0;
  const lines = [title];
  if (empty) lines.push("", "Nothing changed.");
  else
    for (const [heading, list] of [
      ["Act on", diff.actOn],
      ["Removed", diff.removed],
      ["Added", diff.added],
    ] as const)
      lines.push("", heading, ...(list.length === 0 ? ["  nothing"] : list.map(changeLine)));
  if (note !== undefined) lines.push("", note);
  return lines.join("\n");
}

/** One change as a line. */
function changeLine(change: ContractChange): string {
  const note = change.note === undefined ? "" : ` (${change.note})`;
  const users = change.usedBy?.length ? `, used by ${change.usedBy.join(", ")}` : "";
  return `  ${change.kind} ${change.name}${note}${users}`;
}

/**
 * Formats the contracts of a package version.
 * @param heading - The first line, naming the package and version.
 * @param contracts - Each export's contract, by service name.
 * @param bindings - The import's bindings, when the target is an import.
 * @returns The lines to print.
 * @experimental
 */
export function formatInfo(
  heading: string,
  contracts: Readonly<Record<string, ExportContract>>,
  bindings?: readonly ImportBinding[],
): string {
  const lines = [heading];
  for (const name of Object.keys(contracts).sort())
    lines.push("", ...contractLines(contracts[name]!));
  if (bindings !== undefined) {
    lines.push("", "Bound to");
    if (bindings.length === 0) lines.push("  nothing yet: run relkit check");
    for (const binding of bindings)
      lines.push(`  ${binding.kind} ${binding.label} → ${binding.entry}`);
  }
  return lines.join("\n");
}

/** One export's sections. */
function contractLines(contract: ExportContract): readonly string[] {
  const members = Object.entries(contract.members).filter(([kind]) => kind !== "event");
  const events = contract.members["event"] ?? [];
  return [
    contract.description === null
      ? contract.service
      : `${contract.service}: ${contract.description}`,
    ...section("Props", propLines(contract.props)),
    ...section(
      "Hooks",
      Object.entries(contract.hooks).map(
        ([name, hook]) =>
          `${name}, ${hook.required ? "required" : "optional"}${hook.description ? `: ${hook.description}` : ""}`,
      ),
    ),
    ...section(
      "Requirements",
      contract.requirements.map((entry) => `${entry.kind}: ${entry.labels.join(", ")}`),
    ),
    ...section("Drivers", contract.drivers.length ? [contract.drivers.join(", ")] : []),
    ...section(
      "Variables",
      contract.env.map(
        (variable) =>
          `${variable.name}, ${variable.type}${variable.required ? ", required" : ""}${"default" in variable ? `, default ${JSON.stringify(variable.default)}` : ""}`,
      ),
    ),
    ...section(
      "Entities",
      contract.entities.map(
        (entity) =>
          `${entity.name} (${entity.table}): ${entity.fields.map((field) => field.name).join(", ")}`,
      ),
    ),
    ...section(
      "Members",
      members.flatMap(([kind, list]) =>
        list.map(
          (member) =>
            `${kind} ${word(member.name)}${member.exposure ? `, ${member.exposure}` : ""}`,
        ),
      ),
    ),
    ...section(
      "Events",
      events.map((event) => word(event.name)),
    ),
    ...section("Middleware", contract.middleware.map(word)),
    ...section(
      "Suggested mounts",
      contract.mounts.map((mount) =>
        mount.kind === "route"
          ? `${mount.method} /${contract.service}${mount.path === "/" ? "" : mount.path} → ${word(mount.target)}`
          : `middleware ${mount.path} → ${word(mount.target)}`,
      ),
    ),
  ];
}

/** Props with their kind, default or required, and description. */
function propLines(schema: unknown): readonly string[] {
  const value = (schema ?? {}) as {
    readonly properties?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
    readonly required?: readonly string[];
  };
  return Object.entries(value.properties ?? {}).map(([name, prop]) => {
    const kind = typeof prop["type"] === "string" ? prop["type"] : "value";
    const fallback = fallbackOf(prop, value.required?.includes(name) === true);
    const description = typeof prop["description"] === "string" ? `: ${prop["description"]}` : "";
    return `${name}, ${kind}${fallback}${description}`;
  });
}

/** A prop's default, or that it is required. */
function fallbackOf(prop: Readonly<Record<string, unknown>>, required: boolean): string {
  if ("default" in prop) return `, default ${JSON.stringify(prop["default"])}`;
  return required ? ", required" : "";
}

/** A heading and its indented lines; nothing when empty. */
function section(heading: string, lines: readonly string[]): readonly string[] {
  return lines.length === 0 ? [] : [`  ${heading}`, ...lines.map((line) => `    ${line}`)];
}

/** A member's word, without its service. */
function word(name: string): string {
  return name.slice(name.indexOf(".") + 1);
}
