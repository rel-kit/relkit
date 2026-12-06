/**
 * `@relkit/mysql/database`: the MikroORM MySQL driver that a database service on a `mysql()` entry
 * opens with. The generated server loads this module only when a database service selects a MySQL
 * entry, so an application without one never loads the driver.
 */
import { MySqlDriver } from "@mikro-orm/mysql";

/** The driver `activateDatabaseService` passes to MikroORM for a `mysql()` entry. */
export const driver: object = MySqlDriver;
