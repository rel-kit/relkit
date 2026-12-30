/**
 * The result of `relkit db migrate create | up | down | status`, which the worker writes and the
 * CLI decodes. It names the service, its dialect and its migration folder, and lists migration
 * names. A failure can quote a statement, as the driver does, and never a connection value.
 */
import { Schema } from "effect";
import { WorkerError } from "./worker-failure.js";

/** The subcommands. */
export const MigrateAction = Schema.Literals(["create", "up", "down", "status"]);
export type MigrateAction = typeof MigrateAction.Type;

/** An imported table and the existing table of its rows. */
const TableAdoption = Schema.Struct({ table: Schema.String, from: Schema.String });

/** A run that did what it was asked. */
export const MigrateSuccess = Schema.Struct({
  ok: Schema.Literal(true),
  command: Schema.Literals([
    "db migrate create",
    "db migrate up",
    "db migrate down",
    "db migrate status",
  ]),
  database: Schema.String,
  dialect: Schema.Literals(["sqlite", "postgres", "mysql", "mongo"]),
  /** The migration folder, relative to the application root. */
  migrationPath: Schema.String,
  /** `create`: the file written, absent when the entities match the last recorded schema. */
  file: Schema.optionalKey(Schema.String),
  /** `create --initial`: whether the existing tables made it recorded as applied. */
  recorded: Schema.optionalKey(Schema.Boolean),
  /** `create --initial`: the folder already held the first migration; nothing was written. */
  existing: Schema.optionalKey(Schema.Boolean),
  /** `create --adopt-tables`: the imported tables renamed from existing ones (Labs). */
  adopted: Schema.optionalKey(Schema.Array(TableAdoption)),
  /** `create`: the imported tables created beside an existing table of their rows (Labs). */
  beside: Schema.optionalKey(Schema.Array(TableAdoption)),
  /** `up` and `down`: the migrations this run applied or reverted. */
  applied: Schema.optionalKey(Schema.Array(Schema.String)),
  reverted: Schema.optionalKey(Schema.Array(Schema.String)),
  /** `status`: where the migrations stand. */
  executed: Schema.optionalKey(Schema.Array(Schema.String)),
  pending: Schema.optionalKey(Schema.Array(Schema.String)),
  unknown: Schema.optionalKey(Schema.Array(Schema.String)),
  drift: Schema.optionalKey(Schema.Boolean),
});
export type MigrateSuccess = typeof MigrateSuccess.Type;

export const MigrateResponse = Schema.Union([MigrateSuccess, WorkerError]);
export type MigrateResponse = typeof MigrateResponse.Type;
