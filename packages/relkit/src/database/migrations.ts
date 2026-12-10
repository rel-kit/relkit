/**
 * `relkit/database/migrations`: the base class of RelKit's migration files. A migration file
 * imports `Migration` from here, so an application needs no ORM package of its own, and the class
 * is declared by RelKit, so the file stays valid when the ORM beneath changes. `relkit db migrate`,
 * the migrate entry of a build and the server open a service's migrations through
 * `relkit/database/server`.
 */
export { Migration } from "./migration.js";
export type { SqlParameter, SqlStatement } from "./sql.types.js";
