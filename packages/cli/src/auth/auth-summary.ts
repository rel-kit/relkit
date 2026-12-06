/** The lines the auth commands print on success, built from the worker's result alone. */
import type { AuthSuccess } from "./auth.schemas.js";

/**
 * Describes a successful run, as design decision 10 shows it.
 * @param result - The worker's result.
 * @returns The terminal text.
 */
export function authSummary(result: AuthSuccess): string {
  if (result.command === "auth check") return `${result.entities} matches ${result.config}.`;
  const lines: string[] = [];
  if (result.configChanged)
    lines.push(
      `✓ ${result.command === "remove auth" ? "Removed" : "Added"} ${result.plugin}() ${result.command === "remove auth" ? "from" : "to"} ${result.config}`,
    );
  if (result.changes.length === 0) lines.push(`✓ ${result.entities} is up to date`);
  else {
    lines.push(`✓ Regenerated ${result.entities}`);
    for (const change of result.changes) {
      const mark = change.change === "added" ? "+" : change.change === "removed" ? "-" : "~";
      const detail =
        change.change === "changed"
          ? change.fields.join(", ")
          : `(${change.table}) ${change.fields.length} fields`;
      lines.push(`    ${mark} ${change.name}  ${detail}`);
    }
  }
  if (result.registered) lines.push("✓ Registered authEntities in the database service");
  if (result.migration === undefined) lines.push("  No migration: the schema did not change.");
  else {
    lines.push(`✓ Created migration ${result.migration}`);
    lines.push(
      result.destructive === true
        ? "  It drops tables or columns and is never applied for you. Review it, then: relkit db migrate up"
        : "Next: relkit db migrate up",
    );
  }
  return lines.join("\n");
}
