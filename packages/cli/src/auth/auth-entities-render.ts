/**
 * Renders `auth.entities.ts` from Better Auth's `getAuthTables` with the fixed mapping rules of
 * design decision 10: each field attribute maps to exactly one piece of entity code, so two runs
 * on any machine write the same bytes. A field type with no rule fails the whole run with
 * `RELKIT_AUTH_FIELD_UNSUPPORTED` before anything is written.
 */
import type {
  AuthEntitiesOptions,
  AuthEntitiesOutput,
  AuthEntitySummary,
  AuthField,
  AuthTable,
} from "./auth-entities.types.js";
import { authSchemaHash } from "./auth-entities-hash.js";

/** A field type the mapping rules do not cover. */
export class AuthFieldUnsupportedError extends Error {
  /** Always `RELKIT_AUTH_FIELD_UNSUPPORTED`. */
  readonly code = "RELKIT_AUTH_FIELD_UNSUPPORTED" as const;
}

/** The delete rules a relation can carry. */
const DELETE_RULES = new Set(["cascade", "no action", "restrict", "set null", "set default"]);

/**
 * The entity name of a Better Auth model key.
 * @param model - The model key, such as `twoFactor`.
 * @returns `AuthTwoFactor`.
 */
export function authEntityName(model: string): string {
  return `Auth${model.charAt(0).toUpperCase()}${model.slice(1)}`;
}

/**
 * The entity code of one scalar field.
 * @param table - The model key, for the error.
 * @param name - The field name, for the error.
 * @param field - The field.
 * @returns The `t.…()` call without modifiers.
 * @throws AuthFieldUnsupportedError for a type with no rule.
 */
function scalar(table: string, name: string, field: AuthField): string {
  const type = field.type;
  if (Array.isArray(type) && type.length > 0 && type.every((value) => typeof value === "string"))
    return `t.enum(${JSON.stringify(type)})`;
  switch (type) {
    case "string":
      return "t.string()";
    case "number":
      return field.bigint === true ? "t.bigint()" : "t.integer()";
    case "boolean":
      return "t.boolean()";
    case "date":
      return "t.datetime()";
    // Arrays are JSON arrays: the adapter declares supportsArrays, and no array column is portable.
    case "json":
    case "string[]":
    case "number[]":
      return "t.json()";
    default:
      throw new AuthFieldUnsupportedError(
        `RELKIT_AUTH_FIELD_UNSUPPORTED: ${table}.${name} has type ${JSON.stringify(type)}, which no auth mapping rule covers; nothing was written.`,
      );
  }
}

/** The property name of a field: its pinned column when it has one, which is the key the adapter writes. */
const propertyOf = (key: string, field: AuthField) => field.fieldName ?? key;

/**
 * One field line of an entity.
 * @param tables - Every table, to name a referenced entity.
 * @param table - The model key.
 * @param key - The field key.
 * @param field - The field.
 * @returns The line, without indentation.
 */
function fieldLine(
  tables: Readonly<Record<string, AuthTable>>,
  table: string,
  key: string,
  field: AuthField,
): string {
  const property = propertyOf(key, field);
  if (field.references !== undefined) {
    const target = field.references.model;
    if (tables[target] === undefined)
      throw new AuthFieldUnsupportedError(
        `RELKIT_AUTH_FIELD_UNSUPPORTED: ${table}.${key} references the unknown model "${target}"; nothing was written.`,
      );
    const onDelete = field.references.onDelete ?? "cascade";
    if (!DELETE_RULES.has(onDelete))
      throw new AuthFieldUnsupportedError(
        `RELKIT_AUTH_FIELD_UNSUPPORTED: ${table}.${key} has the delete rule "${onDelete}", which no auth mapping rule covers; nothing was written.`,
      );
    const options = [
      ...(field.required === false ? ["nullable: true"] : []),
      `column: ${JSON.stringify(property)}`,
      `onDelete: ${JSON.stringify(onDelete)}`,
    ];
    return `${property}: () => t.belongsTo(${authEntityName(target)}, { ${options.join(", ")} }),`;
  }
  const modifiers = [
    ...(field.unique === true ? [".unique()"] : []),
    ...(field.index === true ? [".index()"] : []),
    ...(field.required === false ? [".nullable()"] : []),
  ];
  return `${property}: ${scalar(table, key, field)}${modifiers.join("")},`;
}

/**
 * The `hasMany` lines an entity gets, one per reference to it.
 * @param tables - Every table.
 * @param target - The referenced model key.
 * @returns The lines and their names.
 */
function inverseLines(tables: Readonly<Record<string, AuthTable>>, target: string) {
  const lines: { name: string; line: string }[] = [];
  for (const [model, table] of Object.entries(tables)) {
    const references = Object.entries(table.fields).filter(
      ([, field]) => field.references?.model === target,
    );
    for (const [key, field] of references) {
      const property = propertyOf(key, field);
      // Two references from one model to the same target get the field in the name.
      const name =
        references.length === 1
          ? `${model}s`
          : `${model}${property.charAt(0).toUpperCase()}${property.slice(1)}s`;
      lines.push({
        name,
        line: `${name}: () => t.hasMany(${authEntityName(model)}, ${JSON.stringify(property)}),`,
      });
    }
  }
  return lines;
}

/**
 * The options object of one entity: table, preserved column names, composite keys and indexes.
 * @param table - The table.
 * @returns The object literal.
 */
function entityOptions(table: AuthTable): string {
  const fieldName = (name: string) => {
    const field = table.fields[name];
    return field === undefined ? name : propertyOf(name, field);
  };
  const list = (unique: boolean) => [
    ...(table.indexes ?? [])
      .filter((index) => (index.unique === true) === unique)
      .map((index) => index.fields.map(fieldName)),
    // A unique reference is a one-column unique key: a relation has no `.unique()`.
    ...(unique
      ? Object.entries(table.fields)
          .filter(([, field]) => field.references !== undefined && field.unique === true)
          .map(([key, field]) => [propertyOf(key, field)])
      : []),
  ];
  const uniques = list(true);
  const indexes = list(false);
  return [
    `table: ${JSON.stringify(table.modelName)}`,
    `columns: "preserve"`,
    ...(uniques.length === 0 ? [] : [`uniques: ${JSON.stringify(uniques)}`]),
    ...(indexes.length === 0 ? [] : [`indexes: ${JSON.stringify(indexes)}`]),
  ].join(", ");
}

/**
 * Renders the generated file.
 * @param tables - `getAuthTables(options)`.
 * @param options - The id rule and the config file name.
 * @returns The source, its hash and a summary of each entity.
 * @throws AuthFieldUnsupportedError for a field with no rule; nothing is returned.
 */
export function renderAuthEntities(
  tables: Readonly<Record<string, AuthTable>>,
  options: AuthEntitiesOptions,
): AuthEntitiesOutput {
  const hash = authSchemaHash(tables, options);
  const entities: AuthEntitySummary[] = [];
  const blocks: string[] = [];
  for (const [model, table] of Object.entries(tables)) {
    const name = authEntityName(model);
    const fields = Object.entries(table.fields).map(([key, field]) => ({
      name: propertyOf(key, field),
      line: fieldLine(tables, model, key, field),
    }));
    const inverses = inverseLines(tables, model);
    const id = options.numericIds ? "id: t.id()," : "id: t.string().primary(),";
    const lines = [id, ...fields.map((field) => field.line), ...inverses.map((item) => item.line)];
    entities.push({
      name,
      table: table.modelName,
      fields: [...fields.map((field) => field.name), ...inverses.map((item) => item.name)],
    });
    blocks.push(
      [
        `export const ${name} = defineEntity(`,
        `  ${JSON.stringify(name)},`,
        "  (t) => ({",
        ...lines.map((line) => `    ${line}`),
        "  }),",
        `  { ${entityOptions(table)} },`,
        ");",
      ].join("\n"),
    );
  }
  // `database.authUsers`: the entity name with a lower-case first letter, plural.
  const map = entities
    .map(
      (entity) =>
        `  ${entity.name.charAt(0).toLowerCase()}${entity.name.slice(1)}s: ${entity.name},`,
    )
    .join("\n");
  const source = [
    `// Generated by \`relkit auth generate\` from ${options.configFile}. Do not edit.`,
    `// relkit-auth-schema: ${hash}`,
    'import { defineEntity } from "relkit/database";',
    "",
    blocks.join("\n\n"),
    "",
    "/** Every auth entity by repository name, for `defineDatabase({ entities: { ...authEntities } })`. */",
    `export const authEntities = {\n${map}\n} as const;`,
    "",
  ].join("\n");
  return { source, hash, entities };
}
