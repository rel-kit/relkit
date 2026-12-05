/**
 * Describes the Postgres database entry that stores the manual tutorial's durable events.
 * The app config imports this value as its `database` key; the `default` entry reads
 * DATABASE_URL, without enabling inspection.
 */
import { postgres } from "@relkit/postgres";

export const database = { default: postgres() };
