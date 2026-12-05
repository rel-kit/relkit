/** Exercises the repositories of the example: extend methods, the replaced findOne, keys, upsert, update and delete. */
import { expect } from "bun:test";
import { Effect } from "effect";
import type { DataModelContext, DataModelUser } from "./data-model.types.js";

/**
 * Checks extend methods, the replaced findOne and the key rules.
 * @param context - Caller-owned database context.
 * @returns First user retained for composite key assertions.
 */
export const verifyDataModelCrud = Effect.fn("test.dataModel.crud")(function* (
  context: DataModelContext,
) {
  const user = yield* Effect.tryPromise(() =>
    context.users.insert({ data: { email: "one@example.com" } }),
  );
  expect(user).toEqual({ id: user.id, email: "one@example.com", active: true });
  expect(yield* Effect.tryPromise(() => context.users.byEmailDomain("example.com"))).toEqual([
    user,
  ]);
  expect(
    yield* Effect.tryPromise(() =>
      context.users.findOneAndUpdate({ where: { id: user.id }, data: { active: false } }),
    ),
  ).toMatchObject({ active: false });
  expect(
    yield* Effect.tryPromise(() => context.users.findOne({ where: { id: user.id } })),
  ).toBeNull();
  expect(
    yield* Effect.tryPromise(() => context.users.findMany({ where: { active: false }, limit: 10 })),
  ).toHaveLength(1);
  yield* verifyUserMutation(context);
  return user;
});

/**
 * Verifies atomic upsert, ordering and deletion.
 * @param context - Caller-owned database context.
 * @returns Completion after the second user's lifecycle has been checked.
 */
const verifyUserMutation = Effect.fn("test.dataModel.mutation")(function* (
  context: DataModelContext,
) {
  const upsert = (active: boolean) =>
    context.users.upsert({
      where: { email: "two@example.com" },
      create: { email: "two@example.com" },
      update: { active },
    });
  const second = yield* Effect.tryPromise(() => upsert(true));
  expect(yield* Effect.tryPromise(() => upsert(false))).toMatchObject({
    id: second.id,
    active: false,
  });
  expect(
    yield* Effect.tryPromise(() =>
      context.users.update({ where: { id: second.id }, data: { active: true } }),
    ),
  ).toMatchObject({ active: true });
  expect(
    yield* Effect.tryPromise(() =>
      context.users.findMany({
        where: { active: true },
        orderBy: { id: "asc" },
        limit: 10,
        offset: 0,
      }),
    ),
  ).toHaveLength(1);
  expect(
    yield* Effect.tryPromise(() => context.users.delete({ where: { id: second.id } })),
  ).toMatchObject({ id: second.id });
  expect(
    yield* Effect.tryPromise(() => context.users.findOne({ where: { id: second.id } })),
  ).toBeNull();
});

/**
 * Checks composite keys, the write-key rule and invalid read arguments.
 * @param context - Caller-owned database context.
 * @param user - Row whose membership is created by this assertion.
 * @returns Completion after valid and rejected key assertions.
 */
export const verifyCompositeSelectors = Effect.fn("test.dataModel.selectors")(function* (
  context: DataModelContext,
  user: DataModelUser,
) {
  yield* Effect.tryPromise(() =>
    context.memberships.insert({ data: { organizationId: "org", userId: user.id, role: "owner" } }),
  );
  expect(
    yield* Effect.tryPromise(() =>
      context.memberships.update({
        where: { organizationId: "org", userId: user.id },
        data: { role: "admin" },
      }),
    ),
  ).toMatchObject({ role: "admin" });
  yield* Effect.tryPromise(async () =>
    expect(
      // @ts-expect-error -- organizationId alone is not a unique key.
      context.memberships.update({ where: { organizationId: "org" }, data: { role: "x" } }),
    ).rejects.toThrow("RELKIT_DB_WRITE_KEY"),
  );
  expect(
    yield* Effect.tryPromise(() => context.memberships.findMany({ where: { role: "x" } })),
  ).toEqual([]);
  yield* Effect.tryPromise(async () =>
    expect(context.users.findMany({ limit: 1_001 })).rejects.toThrow("RELKIT_DB_PAGE"),
  );
});
