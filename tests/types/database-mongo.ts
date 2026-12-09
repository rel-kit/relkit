/**
 * Type fixtures of the `mongo()` entry: it is a `database` entry beside Postgres, its key is a
 * `connection` name of the `database` kind and never of jobs or events, a wrong option or URL type
 * is a type error, `t.id("objectId")` is a string key, and `findNearest` on an entity with an
 * ObjectId key returns rows with `score`, where a SQL entity's carry `distance`. A view beside an
 * entity with an ObjectId key is a type error: a `mongo()` entry runs no SQL.
 */
import {
  defineApp,
  defineEnv,
  env as bindings,
  type ApplicationConnectionsOf,
} from "relkit/config";
import {
  defineDatabase,
  defineEntity,
  defineView,
  type Database,
  type Row,
} from "relkit/database";
import { mongo } from "@relkit/mongodb";
import { postgres } from "@relkit/postgres";

const env = defineEnv({});
const app = defineApp({
  env,
  database: { default: postgres(), documents: mongo({ pool: { max: 4 } }) },
});
type Names = ApplicationConnectionsOf<typeof app>;
const databaseNames: Names["database"][] = ["default", "documents"];
// @ts-expect-error a mongo() entry runs no jobs
const wrongJob: Names["job"] = "documents";
// @ts-expect-error a mongo() entry delivers no events
const wrongEvent: Names["event"] = "documents";
void [databaseNames, wrongJob, wrongEvent];

const Article = defineEntity(
  "Article",
  (t) => ({ id: t.id("objectId"), team: t.string(), embedding: t.vector(3).nullable() }),
  { indexes: [{ on: "embedding", type: "vector", distance: "cosine", filterBy: ["team"] }] },
);
const articles = defineDatabase({ entities: { articles: Article }, connection: "documents" });
const id: Row<typeof Article>["id"] = "6b15ed0ea54cb78d4d66a9a9";
// @ts-expect-error an ObjectId key is a string
const numeric: Row<typeof Article>["id"] = 1;
void [id, numeric];

declare const db: Database<typeof articles>;
const nearest = await db.articles.findNearest({ field: "embedding", to: [1, 0, 0] });
const score: number = nearest[0]!.score;
// @ts-expect-error a MongoDB row carries score, not distance
void nearest[0]!.distance;
void score;

const Chunk = defineEntity("Chunk", (t) => ({ id: t.id(), embedding: t.vector(3) }), {
  indexes: [{ on: "embedding", type: "vector", distance: "l2" }],
});
declare const sqlDb: Database<ReturnType<typeof defineDatabase<{ chunks: typeof Chunk }, {}>>>;
const chunks = await sqlDb.chunks.findNearest({ field: "embedding", to: [1, 0, 0] });
const distance: number = chunks[0]!.distance;
// @ts-expect-error a SQL row carries distance, not score
void chunks[0]!.score;
void distance;

defineApp({ env, database: { default: mongo({ url: bindings.secret("MONGO_URL") }) } });
// @ts-expect-error a wrong option of an entry function is a type error
mongo({ replicaSet: "rs0" });
// @ts-expect-error the URL is a string or a binding, not a number
mongo({ url: 27017 });

const Summary = defineView("Summary", (t) => ({ team: t.string(), total: t.integer() }), {
  query: "select team, count(*) as total from articles group by team",
});
// @ts-expect-error a service of a mongo() entry holds no view
defineDatabase({ entities: { articles: Article, summaries: Summary }, connection: "documents" });
const sqlViews = defineDatabase({ entities: { chunks: Chunk, summaries: Summary } });
declare const viewDb: Database<typeof sqlViews>;
const total: number = (await viewDb.summaries.findMany())[0]!.total;
void total;
