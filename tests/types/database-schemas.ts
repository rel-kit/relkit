/**
 * Type fixtures of `Entity.schema`: payload schemas as a function's input and output, `with` on two
 * entities that reference each other, `page` uncalled and called, `update` without the primary
 * key, and `zodSchemas` as a type error that names its replacement.
 */
import { defineDatabase, defineEntity, type Database, type Row } from "relkit/database";
import { defineFunction } from "relkit/functions";
import { s, type InferOutput } from "relkit/schema";

type Equal<Left, Right> = [Left] extends [Right] ? ([Right] extends [Left] ? true : false) : false;
const expectType = <T extends true>(): T => true as T;

export const User = defineEntity("User", (t) => ({
  id: t.id(),
  email: t.string().unique(),
  memberships: () => t.hasMany(Membership, "user"),
  ...t.timestamps(),
}));
export const Membership = defineEntity("Membership", (t) => ({
  id: t.id(),
  organizationId: t.string(),
  user: () => t.belongsTo(User),
}));
const service = defineDatabase({
  entities: { users: User, memberships: Membership },
  default: true,
});
declare const database: Database<typeof service>;

type WithMemberships = InferOutput<ReturnType<typeof User.schema.row.with<"memberships">>>;
expectType<Equal<WithMemberships["memberships"], Row<typeof Membership>[]>>();
type WithUser = InferOutput<ReturnType<typeof Membership.schema.row.with<"user">>>;
expectType<Equal<WithUser["user"], Row<typeof User>>>();
expectType<
  Equal<keyof InferOutput<typeof User.schema.update>, "email" | "createdAt" | "updatedAt">
>();
type InsertInput = Parameters<(typeof User.schema.insert)["~standard"]["validate"]>[0];
void (null as unknown as InsertInput);

export const register = defineFunction({
  input: User.schema.insert.pick("email").extend({ organizationId: s.string() }),
  output: User.schema.row.with("memberships"),
  handler: async ({ email, organizationId }) => {
    const user = await database.users.insert({ data: { email } });
    await database.memberships.insert({ data: { organizationId, user: user.id } });
    return database.users.findOneOrFail({ where: { id: user.id }, populate: ["memberships"] });
  },
});

export const list = defineFunction({
  input: s.object({ page: s.number() }),
  output: User.schema.page,
  handler: ({ page }) => database.users.findMany({ page, perPage: 20 }),
});

export const narrow = defineFunction({
  input: s.object({ page: s.number() }),
  output: User.schema.page(User.schema.row.pick("id", "email")),
  handler: async ({ page }) => {
    const result = await database.users.findMany({ page });
    return { ...result, rows: result.rows.map(({ id, email }) => ({ id, email })) };
  },
});

// @ts-expect-error -- zodSchemas is removed: use Entity.schema.insert.
void database.zodSchemas.users;

// An optional page without a default gives a page or rows, which the page output does not accept.
export const optionalPage = defineFunction({
  input: s.object({ page: s.number().optional() }),
  output: User.schema.page,
  // @ts-expect-error -- the result may be rows.
  handler: ({ page }) => database.users.findMany({ page }),
});
