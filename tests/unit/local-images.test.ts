/** Checks that measurement pre-pulls exactly the pinned images of each template's compose.yaml. */
import { expect, test } from "bun:test";
import { composeImages } from "../../scripts/local-images.ts";

test("templates with stores pin their development services by digest", async () => {
  expect(await composeImages("tasks")).toEqual([
    expect.stringMatching(/^pgvector\/pgvector:pg16@sha256:[a-f0-9]{64}$/u),
  ]);
  for (const template of ["agent", "fullstack"] as const)
    expect(await composeImages(template)).toEqual([
      expect.stringMatching(/^redis:7\.4\.2-alpine@sha256:[a-f0-9]{64}$/u),
    ]);
  expect(await composeImages("minimal")).toEqual([]);
});
