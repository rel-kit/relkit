/** Checks hello.function through the supported public RelKit APIs. */
import { expect, test } from "bun:test";
import { invokeFunction } from "@relkit/testing";
import { greet } from "@app/services/hello/functions/hello.function.js";

test("greet returns a greeting", async () => {
  await expect(invokeFunction(greet, { name: "Mustafa" })).resolves.toEqual({
    message: "Hello, Mustafa!",
  });
});
