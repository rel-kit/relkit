/**
 * The summary `relkit build` prints for a library (design D20, Labs): per exported service its
 * public members, requirements, variables, props, hooks, entities, owned middleware and suggested
 * mounts, then the route files the suggestions left out and why.
 */
import type { ExportContract } from "relkit/services";

/**
 * Formats the summary.
 * @param contracts - The contract of each export, by service name.
 * @param skipped - The route files left out of the suggested mounts, with their reason.
 * @returns One line each.
 */
export function librarySummary(
  contracts: Readonly<Record<string, ExportContract>>,
  skipped: readonly string[],
): readonly string[] {
  const lines: string[] = [];
  for (const [name, contract] of Object.entries(contracts).sort(([left], [right]) =>
    left.localeCompare(right),
  )) {
    lines.push(
      `Exported ${name}${contract.description === null ? "" : `: ${contract.description}`}`,
    );
    lines.push(row("Public", publicMembers(contract)));
    lines.push(row("Requires", contract.requirements.map(requirement)));
    if (contract.drivers.length > 0) lines.push(row("Drivers", contract.drivers));
    lines.push(
      row(
        "Env",
        contract.env.map((variable) => `${variable.name} (${variable.type})`),
      ),
    );
    lines.push(row("Props", propNames(contract.props)));
    lines.push(
      row(
        "Hooks",
        Object.entries(contract.hooks).map(
          ([word, hook]) => `${word}${hook.required ? " (required)" : ""}`,
        ),
      ),
    );
    lines.push(
      row(
        "Entities",
        contract.entities.map((entity) => `${entity.name} (${entity.table})`),
      ),
    );
    lines.push(row("Middleware", contract.middleware));
    lines.push(row("Mounts", contract.mounts.map(mount)));
  }
  for (const reason of skipped) lines.push(`Not suggested: ${reason}`);
  return lines;
}

/** One labelled row. */
function row(label: string, items: readonly string[]): string {
  return `  ${`${label}:`.padEnd(12)}${items.length === 0 ? "none" : items.join(", ")}`;
}

/** The public members of every kind. */
function publicMembers(contract: ExportContract): readonly string[] {
  return Object.values(contract.members).flatMap((members) =>
    members.filter((member) => member.exposure === "public").map((member) => member.name),
  );
}

/** A requirement and its labels. */
function requirement({ kind, labels }: ExportContract["requirements"][number]): string {
  return labels.length === 1 && labels[0] === "default" ? kind : `${kind} (${labels.join(", ")})`;
}

/** The top-level property names of the props' JSON Schema. */
function propNames(schema: unknown): readonly string[] {
  if (schema === null || typeof schema !== "object") return [];
  const properties = (schema as { readonly properties?: unknown }).properties;
  return properties !== null && typeof properties === "object"
    ? Object.keys(properties).sort()
    : [];
}

/** A suggested mount in one phrase. */
function mount(entry: ExportContract["mounts"][number]): string {
  return entry.kind === "middleware"
    ? `middleware ${entry.target} at ${entry.path}`
    : `${entry.method} ${entry.path} -> ${entry.target}`;
}
