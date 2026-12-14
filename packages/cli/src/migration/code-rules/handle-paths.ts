/**
 * Rule `handle-paths`: the handle nests caches, buckets, channels and agents by service and name
 * (design D13). A read by stored ID, such as `relkit.agents["orders.order-support"]`, becomes the
 * nested path `relkit.agents.orders.orderSupport`; both reach the same client. A key whose name is not
 * two identifiers has no nested path and stays. The reads are found as `relkit check` finds them:
 * only on the handle (a `getRelkit()` or `createRelkit()` call, `.as(...)` on it, or a variable
 * initialised from one). A read on another receiver is left and listed, since it may be a plain
 * object such as `lru.cache["config.json"]` or a handle passed in from elsewhere.
 */
import { handleKeyRead } from "../../compiler/check-probes/handle-key-deprecation.js";
import { handleReceivers } from "../../compiler/check-probes/handle-receivers.js";
import { parseCodeSource } from "../code-parser.js";
import { applyTextEdits, findingAt, walk, type TextEdit } from "../code-edits.js";
import type { CodeFinding, CodeRule } from "../code-migration.types.js";

const RULE = "handle-paths";

export const handlePathsRule: CodeRule = {
  id: RULE,
  summary: "Read caches, buckets, channels and agents on the handle by service and name",
  guide: RULE,
  appliesTo: (path) => /\.[cm]?[jt]sx?$/.test(path) && !/\.d\.[cm]?ts$/.test(path),
  apply: (file) => {
    if (!/\.(?:cache|buckets|channels|agents)\??\.?\[/.test(file.text))
      return { text: file.text, findings: [] };
    const source = parseCodeSource(file.path, file.text);
    const receivers = handleReceivers(source);
    const edits: TextEdit[] = [];
    const findings: CodeFinding[] = [];
    walk(source, (node) => {
      const read = handleKeyRead(node, receivers);
      if (read === undefined) return;
      if (!read.onHandle) {
        findings.push(findingAt(source, read.access, RULE, unknownMessage(read.kind, read.name)));
        return;
      }
      // Replaces `["orders.prices"]` (or `?.["orders.prices"]`) after the kind's property access.
      const optional = read.access.questionDotToken === undefined ? "" : "?";
      edits.push({
        start: read.access.expression.getEnd(),
        end: read.access.getEnd(),
        text: `${optional}.${read.name}`,
      });
    });
    return { text: applyTextEdits(file.text, edits), findings };
  },
};

function unknownMessage(kind: string, name: string): string {
  return `This read was left: its receiver is not known to be the RelKit handle. If it is, read it by service and name: .${kind}.${name}.`;
}
