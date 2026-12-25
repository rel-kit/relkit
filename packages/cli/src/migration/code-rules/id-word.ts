/**
 * Rule `id-word`: in a service written in the name form, an `id` becomes one camelCase word, as the
 * table of design D1 says. An `id` the file's word already gives is removed. A word is written where
 * the stored ID stays the same, and for functions, constants, prompts, emails and PDFs, whose stored
 * ID nothing durable is keyed by. A dotted `id` of any other kind is kept and listed, unless
 * `--accept-identity-change` is given; then the word is written and the rule says what is no longer
 * reached. Services with member maps and jobs, whose `name` is their word, are left alone.
 */
import { camelCaseSegment, descriptorWord } from "relkit/contracts";
import { codeSyntax as ts, parseCodeSource } from "../code-parser.js";
import {
  applied,
  applyTextEdits,
  findingAt,
  literalText,
  objectProperty,
  removeProperty,
  replaceNode,
  type TextEdit,
} from "../code-edits.js";
import type { CodeFinding, CodeRule } from "../code-migration.types.js";
import { nameFormOrListedServiceFor } from "./service-name-lists-plan.js";
import { defineCalls, relkitLocalsOf } from "./rule-support.js";

/** Kinds whose stored ID moves to the name: nothing durable is keyed by it (design D1). */
const MOVES: Readonly<Record<string, string>> = {
  defineFunction: "function",
  defineConstants: "constants",
  definePrompt: "prompt",
  defineEmail: "email",
  definePdf: "PDF",
};

/** Kinds that keep their stored ID, with what is keyed by it. */
const KEEPS: Readonly<Record<string, readonly [string, string]>> = {
  defineTask: ["task", "its runs and schedules"],
  defineEvent: ["event", "its recorded events and the event functions that run on it"],
  defineEventFunction: ["event function", "its stored deliveries"],
  defineCache: ["cache", "its entries"],
  defineBucket: ["bucket", "its objects"],
  defineChannel: ["channel", "its stored messages"],
  defineError: ["error", "its public error codes"],
  defineAgent: ["agent", "its threads"],
  defineNotification: ["notification", "its inbox items and the users' choices"],
  defineTool: ["tool", "its recorded calls"],
};

export const idWordRule: CodeRule = {
  id: "id-word",
  summary: "Write each id of a name-form service as one camelCase word",
  guide: "id-word",
  appliesTo: (path) => /\.[cm]?[jt]sx?$/.test(path) && !/\.d\.[cm]?ts$/.test(path),
  apply: (file, context) => {
    const service = nameFormOrListedServiceFor(file.path, context);
    if (service === undefined || !/\bid\s*:/.test(file.text))
      return { text: file.text, findings: [] };
    const source = parseCodeSource(file.path, file.text);
    const locals = relkitLocalsOf(source, [...Object.keys(MOVES), ...Object.keys(KEEPS)]);
    const edits: TextEdit[] = [];
    const findings: CodeFinding[] = [];
    const fileWord = descriptorWord({ file: file.path });
    for (const { options, callee } of defineCalls(source, locals)) {
      const property = objectProperty(options, "id");
      const declared =
        property !== undefined && ts.isPropertyAssignment(property)
          ? literalText(property.initializer)
          : undefined;
      if (property === undefined || !ts.isPropertyAssignment(property) || declared === undefined)
        continue;
      const word = camelCaseSegment(declared.split(".").at(-1) ?? declared);
      const current = declared.includes(".") ? declared : `${service}.${declared}`;
      const target = `${service}.${word}`;
      const write = () =>
        edits.push(
          word === fileWord
            ? removeProperty(source, property)
            : replaceNode(source, property.initializer, JSON.stringify(word)),
        );
      const report = (message: string) =>
        findings.push(findingAt(source, property, "id-word", message));
      if (!/[-_.]/.test(declared)) {
        if (word === fileWord) write();
        continue;
      }
      if (target === current) {
        write();
        continue;
      }
      const moves = MOVES[callee];
      if (moves !== undefined) {
        write();
        findings.push(
          applied(
            findingAt(
              source,
              property,
              "id-word",
              `The ${moves} ${current} is stored as ${target}.`,
            ),
          ),
        );
        continue;
      }
      const [kind, keyed] = KEEPS[callee] ?? ["descriptor", "what is stored under it"];
      if (context.acceptIdentityChange === true) {
        write();
        report(
          `The ${kind} ${current} is stored as ${target}; ${keyed} under ${current} are no longer reached.`,
        );
      } else
        report(
          `Kept id "${declared}": ${keyed} are keyed by it. relkit migrate --accept-identity-change moves it to ${target}.`,
        );
    }
    return { text: applyTextEdits(file.text, edits), findings };
  },
};
