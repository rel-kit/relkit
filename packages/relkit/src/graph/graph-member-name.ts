/** Names a node or an edge of the graph as its author knows it: by kind, ID and source file. */

import { isRecord } from "./graph-validation-primitives.js";

/** The two lists of a graph. */
export type GraphMemberList = "nodes" | "edges";

/** Where a validator found a problem. */
export interface GraphMemberPlace {
  readonly list: GraphMemberList;
  readonly index: number;
  /** The node or edge at that index. */
  readonly member: unknown;
  /** Every node, to find the file an edge starts in. */
  readonly nodes: readonly unknown[];
}

/**
 * Replaces the position a validator knows with the name of the thing the author wrote.
 * @param message - A validator's message, which may start with `Graph nodes[4].field`.
 * @param place - The node or edge the validator read.
 * @returns The message with its owner first; a message that names its owner itself is unchanged.
 * @example nameGraphMember("Graph nodes[4].profile is invalid.", place);
 * // 'Job "orders.sync" (src/orders/sync.job.ts): profile is invalid.'
 */
export function nameGraphMember(message: string, place: GraphMemberPlace): string {
  const position = `Graph ${place.list}[${place.index}]`;
  if (!message.startsWith(position)) {
    return message;
  }

  const rest = message.slice(position.length);
  const name = place.list === "nodes" ? nodeName(place.member) : edgeName(place);

  return rest.startsWith(".") ? `${name}: ${rest.slice(1)}` : `${name}${rest}`;
}

function nodeName(node: unknown): string {
  const { kind, id } = isRecord(node) ? node : {};
  const label = typeof kind === "string" ? `${kind[0]?.toUpperCase() ?? ""}${kind.slice(1)}` : "";
  const named = typeof id === "string" && id !== "" ? `${label || "Node"} "${id}"` : "";
  const place = fileOf(node);

  return `${named || (label === "" ? "A node" : `${label} without an ID`)}${place}`;
}

function edgeName({ member, nodes }: GraphMemberPlace): string {
  const { kind, from, to } = isRecord(member) ? member : {};
  const owner = nodes.find((node) => isRecord(node) && node.id === from);

  return `The "${String(kind)}" link from "${String(from)}" to "${String(to)}"${fileOf(owner)}`;
}

function fileOf(node: unknown): string {
  const file = isRecord(node) && isRecord(node.source) ? node.source.file : undefined;

  return typeof file === "string" && file !== "" ? ` (${file})` : "";
}
