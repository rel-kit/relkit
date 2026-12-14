import { defineEnv } from "relkit/config";

// The database service reads DATABASE_PATH through its `database` entry, not through `env`.
export const env = defineEnv({});
