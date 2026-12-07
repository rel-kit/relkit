/**
 * Type fixtures of `defineEntity`: two entities that reference each other, a self-reference, a
 * three-entity cycle, and the row, insert, update and key types read from them. Runs on
 * TypeScript 7 through `bun run test:types` and on TypeScript 5.9 through the same tsconfig.
 */
import { defineEntity, type Insert, type KeyWhere, type Row, type Update } from "relkit/database";

/** Mutual assignability. */
type Equal<Left, Right> = [Left] extends [Right] ? ([Right] extends [Left] ? true : false) : false;
const expectType = <T extends true>(): T => true as T;

export const User = defineEntity("User", (t) => ({
  id: t.id(),
  email: t.string().unique(),
  active: t.boolean().default(true),
  memberships: () => t.hasMany(Membership, "user"),
  ...t.timestamps(),
}));

export const Membership = defineEntity(
  "Membership",
  (t) => ({
    id: t.id(),
    organizationId: t.string().index(),
    role: t.enum(["member", "admin"]).default("member"),
    user: () => t.belongsTo(User),
  }),
  { uniques: [["organizationId", "user"]] },
);

expectType<
  Equal<
    Row<typeof User>,
    { id: number; email: string; active: boolean; createdAt: Date; updatedAt: Date }
  >
>();
expectType<
  Equal<
    Row<typeof Membership>,
    { id: number; organizationId: string; role: "member" | "admin"; user: number }
  >
>();
expectType<
  Equal<
    Insert<typeof User>,
    { email: string; id?: number; active?: boolean; createdAt?: Date; updatedAt?: Date }
  >
>();
expectType<
  Equal<
    Insert<typeof Membership>,
    { organizationId: string; user: number; id?: number; role?: "member" | "admin" }
  >
>();
expectType<
  Equal<
    Update<typeof User>,
    { email?: string; active?: boolean; createdAt?: Date; updatedAt?: Date }
  >
>();
expectType<
  Equal<KeyWhere<typeof Membership>, { id: number } | { organizationId: string; user: number }>
>();
expectType<Equal<KeyWhere<typeof User>, { id: number } | { email: string }>>();

// A self-reference.
export const Category = defineEntity("Category", (t) => ({
  id: t.id("uuid"),
  name: t.string(),
  parent: () => t.belongsTo(Category, { nullable: true }),
  children: () => t.hasMany(Category, "parent"),
}));
expectType<Equal<Row<typeof Category>, { id: string; name: string; parent: string | null }>>();

// A three-entity cycle.
export const A = defineEntity("A", (t) => ({ id: t.id(), b: () => t.belongsTo(B) }));
export const B = defineEntity("B", (t) => ({ id: t.id("uuid"), c: () => t.belongsTo(C) }));
export const C = defineEntity("C", (t) => ({
  id: t.id(),
  a: () => t.belongsTo(A, { nullable: true }),
}));
expectType<Equal<Row<typeof A>, { id: number; b: string }>>();
expectType<Equal<Row<typeof C>, { id: number; a: number | null }>>();

// Without the arrow, two entities that reference each other do not type-check.
// @ts-expect-error -- Left is referenced in its own initializer through Right.
export const Left = defineEntity("Left", (t) => ({ id: t.id(), right: t.belongsTo(Right) }));
// @ts-expect-error -- Right is referenced in its own initializer through Left.
export const Right = defineEntity("Right", (t) => ({ id: t.id(), left: t.belongsTo(Left) }));

// A unique key must name fields.
// @ts-expect-error -- "missing" is not a field.
defineEntity("Bad", (t) => ({ id: t.id() }), { uniques: [["missing"]] });
// The removed override option.
// @ts-expect-error -- override is not an option; replace a method in extend.
defineEntity("Old", (t) => ({ id: t.id() }), { override: {} });
// columns: "preserve" and a pinned table.
defineEntity("Kept", (t) => ({ id: t.id(), userId: t.integer().column("user_id") }), {
  table: "kept",
  columns: "preserve",
});
