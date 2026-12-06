/**
 * `@relkit/mongodb/database`: the MikroORM MongoDB driver that a database service on a `mongo()`
 * entry opens with, and its migrations. The generated server loads this module only when a database
 * service selects a MongoDB entry, so an application without one never loads the driver.
 */
import { MongoDriver } from "@mikro-orm/mongodb";

/** The driver `activateDatabaseService` passes to MikroORM for a `mongo()` entry. */
export const driver: object = MongoDriver;

export { migrations } from "./migrations.js";
