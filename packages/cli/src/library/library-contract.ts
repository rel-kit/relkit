/**
 * Assembles the contract of each exported service (design D3, D10, D16, Labs) from the checked graph,
 * the variables the check found it reads and what the evaluated export declares, with every key
 * sorted so that two builds of the same sources write the same bytes.
 */
import { nameOfStoredId } from "relkit/contracts";
import type { ExportContract, ExportEntity } from "relkit/services";
import {
  membersOf,
  requirementsOf,
  siblingsOf,
  variablesOf,
  type LibraryGraph,
} from "./library-graph.js";
import { suggestedMounts } from "./library-mounts.js";
import type { ProbedExport } from "./library-probe.js";

/** The contract's format; it changes only with a breaking change to the contract's shape. */
export const CONTRACT_FORMAT_VERSION = 1;

/** What the contract of one export is built from. */
export interface ContractInput {
  readonly graph: LibraryGraph;
  /** Stored ID of the service. */
  readonly service: string;
  /** Stored IDs of every exported service of the package. */
  readonly exported: ReadonlySet<string>;
  readonly probed: ProbedExport;
  readonly variables: ReadonlySet<string>;
  /** The entities of the service's `entities/` folder. */
  readonly entities: readonly ExportEntity[];
  readonly packageName: string;
  readonly packageVersion: string;
  readonly relkitVersion: string;
}

/**
 * Builds the contract of one exported service.
 * @param input - The facts it is built from.
 * @returns The contract, and the route files its suggested mounts left out.
 */
export function exportContract(input: ContractInput): {
  readonly contract: ExportContract;
  readonly skipped: readonly string[];
} {
  const { graph, service } = input;
  const required = requirementsOf(graph, service);
  const siblings = siblingsOf(graph, service, input.exported);
  const allowed = new Set([
    service,
    ...[...input.exported].filter((id) => siblings.includes(nameOfStoredId(id))),
  ]);
  const mounts = suggestedMounts(graph, service, allowed);
  const middleware = graph.nodes
    .filter(
      (node) =>
        node.kind === "middleware" && node["path"] === "" && node.id.startsWith(`${service}.`),
    )
    .map((node) => nameOfStoredId(node.id))
    .sort();
  const contract: ExportContract = {
    formatVersion: CONTRACT_FORMAT_VERSION,
    package: { name: input.packageName, version: input.packageVersion },
    relkit: input.relkitVersion,
    service: nameOfStoredId(service),
    description: input.probed.description,
    members: membersOf(graph, service),
    requirements: required.requirements.map(({ kind, labels }) => ({ kind, labels: [...labels] })),
    drivers: [...required.drivers],
    env: variablesOf(graph, input.variables, input.probed.env),
    props: input.probed.props,
    hooks: input.probed.hooks,
    entities: input.entities,
    middleware,
    mounts: mounts.mounts,
    siblings,
    messages: requirementMessages(nameOfStoredId(service), required),
  };
  return { contract: sortKeys(contract) as ExportContract, skipped: mounts.skipped };
}

/**
 * The message an importer sees for each requirement its application cannot serve (design D10):
 * one per kind, and one for the drivers.
 * @param name - The service's name.
 * @param required - Its requirements and drivers.
 * @returns Messages by requirement kind, with `database` naming the drivers.
 */
function requirementMessages(
  name: string,
  required: ReturnType<typeof requirementsOf>,
): Record<string, string> {
  const messages: Record<string, string> = {};
  for (const { kind } of required.requirements)
    messages[kind] = `${name} needs a ${kind} provider. Add one to relkit.config.ts.`;
  if (required.drivers.length > 0 && messages["database"] !== undefined)
    messages["database"] =
      `${name} needs a database with one of these drivers: ${required.drivers.join(", ")}.`;
  return messages;
}

/**
 * Copies a JSON value with every object's keys sorted; arrays keep their order.
 * @param value - A JSON value.
 * @returns The sorted copy.
 */
export function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .flatMap((key) => {
        const item = (value as Record<string, unknown>)[key];
        return item === undefined ? [] : [[key, sortKeys(item)]];
      }),
  );
}
