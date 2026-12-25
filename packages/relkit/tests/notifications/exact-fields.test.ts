/** The input of `getPushIdentity` has no field for a user, and refuses one in place of ignoring it. */
import { expect, test } from "vitest";
import { getPushIdentity } from "../../src/notifications/service/get-push-identity.function.js";
import { getJsonSchema, isJsonSchemaAvailable } from "../../src/schema/json-schema.js";
import { validate, type StandardSchemaV1 } from "../../src/schema/index.js";

const input = getPushIdentity.input as StandardSchemaV1;
const check = (value: unknown) => Promise.resolve(validate(input, value as never));

test("the fields it names are accepted", async () => {
  const given = { adapter: "herald", connection: "users" };
  expect(await check(given)).toEqual({ value: given });
});

test.each(["userId", "user", "externalId"])("%s is refused without its value", async (field) => {
  const { issues } = await check({ adapter: "herald", [field]: "someone-else" });
  expect(issues).toMatchObject([{ path: [field] }]);
  expect(JSON.stringify(issues)).not.toContain("someone-else");
});

test("a route maps the body by its fields", () => {
  const schema = getJsonSchema(input, { direction: "input" });
  expect(isJsonSchemaAvailable(schema) && Object.keys(schema.schema["properties"] ?? {})).toEqual([
    "adapter",
    "connection",
  ]);
});
