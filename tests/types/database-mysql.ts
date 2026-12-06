/**
 * Type fixtures of the `mysql()` entry: it is a `database` entry beside Postgres, its key is a
 * `connection` name of the `database` kind and never of jobs or events, and a wrong option or URL
 * type is a type error.
 */
import {
  defineApp,
  defineEnv,
  env as bindings,
  type ApplicationConnectionsOf,
} from "relkit/config";
import { defineDatabase, defineEntity } from "relkit/database";
import { mysql } from "@relkit/mysql";
import { postgres } from "@relkit/postgres";

const env = defineEnv({});
const app = defineApp({
  env,
  database: { default: postgres(), analytics: mysql({ pool: { max: 4 } }) },
});
type Names = ApplicationConnectionsOf<typeof app>;
const databaseNames: Names["database"][] = ["default", "analytics"];
// @ts-expect-error a mysql() entry runs no jobs
const wrongJob: Names["job"] = "analytics";
// @ts-expect-error a mysql() entry delivers no events
const wrongEvent: Names["event"] = "analytics";
void [databaseNames, wrongJob, wrongEvent];

const Visit = defineEntity("Visit", (t) => ({ id: t.id(), path: t.string() }));
defineDatabase({ entities: { visits: Visit }, connection: "analytics" });

defineApp({ env, database: { default: mysql({ url: bindings.secret("MYSQL_URL") }) } });
// @ts-expect-error a wrong option of an entry function is a type error
mysql({ schema: "app" });
// @ts-expect-error the URL is a string or a binding, not a number
mysql({ url: 3306 });
// @ts-expect-error the pool size is a number
mysql({ pool: { max: "4" } });
