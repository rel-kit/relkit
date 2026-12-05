/**
 * `@relkit/postgres/database`: the MikroORM Postgres driver that a database service on a
 * `postgres()` entry opens with. The generated server loads this module only when a database
 * service selects a Postgres entry, so an application without one never loads the driver.
 */
import { PostgreSqlDriver } from "@mikro-orm/postgresql";

/** The driver `activateDatabaseService` passes to MikroORM for a `postgres()` entry. */
export const driver: object = PostgreSqlDriver;
