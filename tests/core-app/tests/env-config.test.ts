/** Env and config: the server reads declared variables over their defaults. */
import { expect, test } from "vitest";
import { call } from "./support.js";

test("a declared variable overrides its default", async () => {
  expect((await call("POST", "/greetings", { name: "Ada" })).body).toEqual({
    message: "Welcome, Ada!",
  });
});
