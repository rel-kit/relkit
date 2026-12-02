/** Buckets: a declared bucket stores, lists and removes objects and enforces its policy. */
import { expect, test } from "vitest";
import { call, unique } from "./support.js";

test("an object is stored with its metadata, listed and removed", async () => {
  const name = unique("note");
  const path = `/documents/${name}`;
  expect((await call("GET", path)).body).toMatchObject({ text: null, contentType: null });
  expect((await call("PUT", path, { text: "héllo" })).body).toEqual({ stored: true });
  const stored = (await call("GET", path)).body;
  expect(stored).toMatchObject({ text: "héllo", contentType: "text/plain" });
  expect(stored.names).toContain(`documents/${name}`);
  expect((await call("DELETE", path)).body).toEqual({ present: false });
});

test("an object outside the declared policy is refused", async () => {
  const path = `/documents/${unique("refused")}`;
  expect((await call("PUT", path, { text: "x".repeat(2_000) })).body).toEqual({ stored: false });
  expect((await call("PUT", path, { text: "x", contentType: "image/png" })).body).toEqual({
    stored: false,
  });
  expect((await call("GET", path)).body).toMatchObject({ text: null });
});
