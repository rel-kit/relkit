/**
 * `RELKIT_DEPRECATED_HANDLE_KEYS` (design D13, D17), read from syntax: a cache, bucket, channel or
 * agent read by its stored ID, such as `relkit.cache["orders.prices"]`, where the handle nests it by
 * service and name now. Only a receiver that is the handle counts (`handle-receivers.ts`): a call
 * of `getRelkit` or `createRelkit`, `.as(...)` on it, or a variable initialised from one. Reported
 * once per read by `relkit check`, at the level of `check.deprecated`; the running application
 * prints nothing.
 */
import type { Diagnostic } from "relkit/diagnostics";
import { nameOfStoredId } from "relkit/contracts";
import ts from "../../typescript-parser.js";
import { NORMALIZE_CODES } from "../normalize-codes.js";
import type { AuthoredSource } from "./authored-sources.js";
import { handleReceivers, isHandleExpression, type HandleReceivers } from "./handle-receivers.js";
import { syntaxWarning } from "./syntax-deprecation.js";

const GUIDE = "https://relkit.dev/guides/upgrade/relkit-1-3#handle-paths";
const SUGGESTION = `Run relkit migrate: rule handle-paths rewrites the read. See ${GUIDE}.`;

/** The handle's kinds that were keyed by stored ID. */
export const HANDLE_KEY_KINDS: ReadonlySet<string> = new Set([
  "cache",
  "buckets",
  "channels",
  "agents",
]);

/** A read of the handle by stored ID, and the nested path that replaces it. */
export interface HandleKeyRead {
  readonly access: ts.ElementAccessExpression;
  readonly kind: string;
  /** `<service>.<word>`, the stored ID's name; both parts are identifiers. */
  readonly name: string;
  /** True when the receiver is the handle; otherwise it may be any object with such a property. */
  readonly onHandle: boolean;
}

/**
 * The nested name of a read like `x.cache["orders.prices"]`, or undefined for any other node. Only a
 * stored ID of two segments whose name is two identifiers has a nested path.
 * @param node - Any node.
 * @param receivers - The file's handle receivers, from `handleReceivers`.
 * @returns The read, or undefined.
 */
export function handleKeyRead(
  node: ts.Node,
  receivers: HandleReceivers,
): HandleKeyRead | undefined {
  if (!ts.isElementAccessExpression(node)) return undefined;
  const owner = node.expression;
  if (!ts.isPropertyAccessExpression(owner) || !HANDLE_KEY_KINDS.has(owner.name.text))
    return undefined;
  const key = node.argumentExpression;
  if (!ts.isStringLiteral(key) && !ts.isNoSubstitutionTemplateLiteral(key)) return undefined;
  const name = handleKeyPath(key.text);
  if (name === undefined) return undefined;
  const onHandle = isHandleExpression(owner.expression, receivers);
  return { access: node, kind: owner.name.text, name, onHandle };
}

/**
 * The nested path of a stored ID on the handle: its name, when that is two identifiers.
 * @param id - A stored ID, such as `orders.order-support`.
 * @returns `orders.orderSupport`, or undefined when the ID has no nested path.
 */
export function handleKeyPath(id: string): string | undefined {
  const name = nameOfStoredId(id);
  const parts = name.split(".");
  return parts.length === 2 && parts.every((part) => /^[A-Za-z_$][\w$]*$/u.test(part))
    ? name
    : undefined;
}

/**
 * Finds the reads by stored ID of one file.
 * @param authored - File and its resolved imports.
 * @param projectRoot - Absolute project root for portable source paths.
 * @returns One warning per read.
 */
export function handleKeyFindings(
  authored: AuthoredSource,
  projectRoot: string,
): readonly Diagnostic[] {
  const { source } = authored;
  const found: Diagnostic[] = [];
  const receivers = handleReceivers(source);
  if (receivers.factories.size === 0) return found;
  const visit = (node: ts.Node): void => {
    const read = handleKeyRead(node, receivers);
    if (read?.onHandle === true) {
      const message = `This reads the ${read.kind} client by stored ID. Read it by service and name: .${read.kind}.${read.name}.`;
      const deprecation = { code: NORMALIZE_CODES.handleKeys, message, suggestion: SUGGESTION };
      found.push(syntaxWarning(source, read.access, deprecation, projectRoot));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}
