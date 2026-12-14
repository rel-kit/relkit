/** Adds one name to a list a factory call declares, such as a list service's `functions` (design D7). */

import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";
import ts from "../typescript-parser.js";
import { factoryObject, insertMember, parse, property } from "./source-factory-edit.js";

/**
 * Appends a name to a string list of a factory call's options, creating the list when absent.
 * @param source - Authored source text inspected or transformed without execution.
 * @param fileName - Source path used for declaration diagnostics.
 * @param factories - Supported final segments of factory call names.
 * @param key - The list's property name.
 * @param name - The name to add.
 * @returns Source with the name listed, or unchanged when it is listed already.
 */
export function addFactoryListName(
  source: string,
  fileName: string,
  factories: readonly string[],
  key: string,
  name: string,
): string {
  const object = factoryObject(parse(fileName, source), factories);
  const literal = JSON.stringify(name);
  const existing = property(object, key);
  if (existing === undefined) return insertMember(source, object, `${key}: [${literal}]`);
  if (!ts.isPropertyAssignment(existing) || !ts.isArrayLiteralExpression(existing.initializer))
    throw new AddScaffoldError(
      ADD_FAILURE_CODES.collision,
      `${fileName} declares ${key} as something other than a list of names.`,
    );
  const list = existing.initializer;
  if (list.elements.some((element) => ts.isStringLiteralLike(element) && element.text === name))
    return source;
  const last = list.elements.at(-1);
  if (last === undefined)
    return `${source.slice(0, list.getStart() + 1)}${literal}${source.slice(list.getEnd() - 1)}`;
  return `${source.slice(0, last.getEnd())}, ${literal}${source.slice(last.getEnd())}`;
}
