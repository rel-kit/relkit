/** The database context and user row of the example, as handlers receive them. */
import type { Database, Row } from "relkit/database";
import type { database } from "@app/services/database/service.js";
import type { User } from "@app/services/database/entities/user.entity.js";
export type DataModelContext = Database<typeof database>;
export type DataModelUser = Row<typeof User>;
