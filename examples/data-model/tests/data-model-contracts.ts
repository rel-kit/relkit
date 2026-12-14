/** Exercises transaction rollback, nested savepoints and the validated business functions. */
import { expect } from "vitest";
import { Effect } from "effect";
import { invokeFunction } from "@relkit/testing";
import { registerMember } from "@app/services/users/functions/register-member.function.js";
import { updateUserEmail } from "@app/services/users/functions/update-user-email.function.js";
import type { DataModelContext } from "./data-model.types.js";

/**
 * Checks rollback and a nested transaction that runs in a savepoint.
 * @param context - Caller-owned database context.
 * @returns Completion after the transaction assertions.
 */
export const verifyDataModelContracts = Effect.fn("test.dataModel.contracts")(function* (
  context: DataModelContext,
) {
  yield* Effect.tryPromise(async () =>
    expect(
      context.transaction(async (tx) => {
        await tx.users.insert({ data: { email: "rollback@example.com" } });
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback"),
  );
  expect(
    yield* Effect.tryPromise(() =>
      context.users.findMany({ where: { email: "rollback@example.com" } }),
    ),
  ).toEqual([]);
  // A nested transaction joins the outer one in a savepoint: its failure undoes only its writes.
  yield* Effect.tryPromise(() =>
    context.transaction(async (tx) => {
      await tx.users.insert({ data: { email: "outer@example.com" } });
      await expect(
        tx.transaction(async (inner) => {
          await inner.users.insert({ data: { email: "inner@example.com" } });
          throw new Error("inner");
        }),
      ).rejects.toThrow("inner");
    }),
  );
  expect(
    (yield* Effect.tryPromise(() => context.users.byEmailDomain("example.com"))).map(
      (row) => row.email,
    ),
  ).toContain("outer@example.com");
  expect(
    yield* Effect.tryPromise(() =>
      context.users.findMany({ where: { email: "inner@example.com" } }),
    ),
  ).toEqual([]);
});

/**
 * Runs domain operations using their database context and rejects invalid input.
 * @param context - Caller-owned database context.
 * @returns Completion after real registration/update and failure assertions.
 */
export const verifyDataModelFunctions = Effect.fn("test.dataModel.functions")(function* (
  context: DataModelContext,
) {
  const options = {
    context: ({ signal }: { readonly signal: AbortSignal }) => ({ signal, database: context }),
  };
  const member = yield* Effect.tryPromise(() =>
    invokeFunction(registerMember, { email: "member@example.com", organizationId: "org" }, options),
  );
  expect(
    yield* Effect.tryPromise(() =>
      context.memberships.findOne({ where: { organizationId: "org", userId: member.userId } }),
    ),
  ).toMatchObject({ id: member.membershipId, role: "member" });
  expect(
    yield* Effect.tryPromise(() =>
      invokeFunction(
        updateUserEmail,
        { userId: member.userId, email: "changed@example.com" },
        options,
      ),
    ),
  ).toEqual({ userId: member.userId, email: "changed@example.com" });
  expect(
    yield* Effect.tryPromise(() =>
      invokeFunction(updateUserEmail, { userId: 999_999, email: "missing@example.com" }, options),
    ),
  ).toBeNull();
  yield* Effect.tryPromise(async () =>
    expect(
      invokeFunction(registerMember, { email: "not-an-email", organizationId: "org" }, options),
    ).rejects.toThrow(),
  );
});
