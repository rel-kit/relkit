/**
 * Type fixtures of the typed filters, hooks and view kinds: a filter name the entity does not
 * declare, a filter param of another name and a hook that reads a field the entity does not have
 * fail to compile, in `database.withFilters`, in a read's `filters` and in `defineEntity`. Runs
 * through `bun run test:types`.
 */
import {
  defineDatabase,
  defineEntity,
  defineView,
  type Database,
  type FilterParams,
} from "relkit/database";

/** Mutual assignability. */
type Equal<Left, Right> = [Left] extends [Right] ? ([Right] extends [Left] ? true : false) : false;
const expectType = <T extends true>(): T => true as T;

const Project = defineEntity(
  "Project",
  (t) => ({
    id: t.id(),
    organizationId: t.string(),
    name: t.string(),
    total: t.float(),
    archived: t.boolean().default(false),
  }),
  {
    filters: {
      tenant: {
        where: (params: { organizationId: string }) => ({ organizationId: params.organizationId }),
        enabled: true,
      },
      live: { where: { archived: false }, enabled: true },
    },
    hooks: {
      beforeInsert: ({ data }) => {
        expectType<Equal<typeof data.name, string>>();
        // @ts-expect-error -- Project has no field `nam`.
        void data.nam;
      },
      afterInsert: ({ row }) => {
        expectType<Equal<typeof row.total, number>>();
        // @ts-expect-error -- a misspelled field of the row.
        void row.totl;
      },
      beforeUpdate: ({ where, data }) => {
        expectType<Equal<typeof where, { id: number }>>();
        expectType<Equal<typeof data.name, string | undefined>>();
        // @ts-expect-error -- the primary key is not part of an update.
        void data.id;
      },
      afterDelete: ({ row }) => {
        expectType<
          Equal<
            typeof row,
            Readonly<{
              id: number;
              organizationId: string;
              name: string;
              total: number;
              archived: boolean;
            }> | null
          >
        >();
      },
    },
  },
);

const Note = defineEntity("Note", (t) => ({ id: t.id(), text: t.string() }));

defineEntity("Bad", (t) => ({ id: t.id() }), {
  // @ts-expect-error -- a hook the entity does not have.
  hooks: { beforeInsrt: () => {} },
});
defineEntity("Wrong", (t) => ({ id: t.id(), archived: t.boolean() }), {
  // @ts-expect-error -- a filter's where names a field the entity does not have.
  filters: { live: { where: { archivd: false }, enabled: true } },
});

expectType<
  Equal<
    FilterParams<typeof Project>,
    { readonly tenant?: boolean | { organizationId: string }; readonly live?: boolean }
  >
>();

const service = defineDatabase({ entities: { projects: Project, notes: Note } });
declare const database: Database<typeof service>;

database.withFilters({ tenant: { organizationId: "acme" }, live: false });
database.withFilters({ tenant: false });
// @ts-expect-error -- a misspelled filter name.
database.withFilters({ tennant: { organizationId: "acme" } });
// @ts-expect-error -- a misspelled filter param.
database.withFilters({ tenant: { organisationId: "acme" } });
// @ts-expect-error -- a param of another type.
database.withFilters({ tenant: { organizationId: 1 } });
// @ts-expect-error -- a fixed filter takes no params.
database.withFilters({ live: { archived: true } });

void database.projects.findMany({ filters: { tenant: { organizationId: "acme" } } });
void database.projects.count({ filters: { live: false } });
// @ts-expect-error -- a misspelled filter name on a read.
void database.projects.findMany({ filters: { tennant: false } });
// @ts-expect-error -- a misspelled filter param on a read.
void database.projects.findOne({ where: { id: 1 }, filters: { tenant: { organisationId: "a" } } });
// @ts-expect-error -- Note declares no filter.
void database.notes.findMany({ filters: { tenant: false } });

const plain = defineDatabase({ entities: { notes: Note } });
declare const unfiltered: Database<typeof plain>;
// @ts-expect-error -- the service declares no filter.
unfiltered.withFilters({ tenant: false });

// The three kinds of a view are one option.
const fields = (t: Parameters<Parameters<typeof defineView>[1]>[0]) => ({
  id: t.integer().primary(),
  total: t.float(),
});
const Virtual = defineView("ProjectTotal", fields, { query: "select 1" });
const Stored = defineView("StoredTotal", fields, { query: "select 1", kind: "view" });
const Materialized = defineView("KeptTotal", fields, { query: "select 1", kind: "materialized" });
expectType<Equal<typeof Virtual.view, "virtual">>();
expectType<Equal<typeof Stored.view, "view">>();
expectType<Equal<typeof Materialized.view, "materialized">>();
// @ts-expect-error -- `view: true` was replaced by `kind: "view"`.
defineView("OldTotal", fields, { query: "select 1", view: true });
// @ts-expect-error -- not a kind.
defineView("OddTotal", fields, { query: "select 1", kind: "table" });
