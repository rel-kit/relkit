/**
 * The variables each `defineApp` entry reads, so startup can print which one it used: a named
 * entry reads `<KEY>_<NAME>` and falls back to the plain name, and the line says so. Only names
 * are printed, never values.
 */

/** One binding and the variables its connection fields read. */
export interface EntryVariables {
  readonly binding: string;
  readonly variables: readonly { readonly name: string; readonly fallback?: string }[];
}

/** The graph fields this list reads. */
interface GraphNode {
  readonly kind?: string;
  readonly capability?: string;
  readonly profile?: string;
  readonly namedValues?: readonly { readonly name?: string; readonly fallback?: string }[];
}

/**
 * Lists the bindings whose connection reads variables.
 * @param graphText - Compiled application graph JSON.
 * @returns One entry per binding with named variables, in graph order.
 */
export function entryVariables(graphText: string): readonly EntryVariables[] {
  let nodes: readonly GraphNode[];
  try {
    nodes = (JSON.parse(graphText) as { readonly nodes?: readonly GraphNode[] }).nodes ?? [];
  } catch {
    return [];
  }
  return nodes.flatMap((node) =>
    node.kind === "provider" && (node.namedValues ?? []).length > 0
      ? [
          {
            binding: `${node.capability}.${node.profile}`,
            variables: (node.namedValues ?? []).flatMap((value) =>
              typeof value.name === "string"
                ? [
                    {
                      name: value.name,
                      ...(value.fallback === undefined ? {} : { fallback: value.fallback }),
                    },
                  ]
                : [],
            ),
          },
        ]
      : [],
  );
}

/**
 * Emits the startup report of the variable each entry used.
 * @param entries - The bindings and their variables.
 * @returns Source of `reportEntryVariables()`, which logs one info line per binding.
 */
export function entryVariablesSource(entries: readonly EntryVariables[]): string {
  return `const entryVariables = ${JSON.stringify(entries)};
function reportEntryVariables() {
  for (const entry of entryVariables) {
    const used = entry.variables.map((variable) => sourceValues[variable.name] !== undefined || variable.fallback === undefined ? variable.name : sourceValues[variable.fallback] !== undefined ? variable.fallback + " (" + variable.name + " is unset)" : variable.name);
    writeRuntimeLog(telemetry.collect({ version: 2, signal: "log", timestamp: new Date().toISOString(), level: "info", component: "runtime.provider", message: entry.binding + " reads " + used.join(", "), fields: { binding: entry.binding }, generationId, graphHash, source: "provider" }));
  }
}
`;
}
