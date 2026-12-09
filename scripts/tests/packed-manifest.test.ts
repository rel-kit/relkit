/**
 * Reads actual gzipped package bytes without a native tar child or unrelated extracted files, and
 * checks the docs packed into `relkit`.
 */
import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readPackedManifest } from "../pack-and-smoke-create-relkit-pack.js";
import {
  assertPackedDocLinks,
  assertPackedDocs,
  linkTargets,
  requiredDocs,
  unresolvedDocLinks,
} from "../release-check-docs.js";

test("reads the exact packed package manifest from a gzipped archive", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-manifest-reader-"));
  try {
    const manifest = {
      name: "@relkit/fixture",
      version: "9.8.7",
      dependencies: { effect: "4.0.1" },
    };
    const path = join(root, "fixture.tgz");
    await Bun.write(
      path,
      await new Bun.Archive(
        {
          "package/package.json": JSON.stringify(manifest),
          "package/large-unrelated-file.txt": "x".repeat(2_000_000),
        },
        { compress: "gzip" },
      ).bytes(),
    );
    expect(await readPackedManifest(path)).toEqual(manifest);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("rejects archives without a packed package manifest", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-manifest-missing-"));
  try {
    const path = join(root, "fixture.tgz");
    await Bun.write(
      path,
      await new Bun.Archive({ "unrelated.json": "{}" }, { compress: "gzip" }).bytes(),
    );
    await expect(readPackedManifest(path)).rejects.toThrow("Packed manifest is absent");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

/** Packs a fixture `relkit` archive holding the given docs files. */
async function packedDocs(root: string, docs: Record<string, string>): Promise<string> {
  const entries = Object.fromEntries(
    Object.entries(docs).map(([path, content]) => [`package/docs/${path}`, content]),
  );
  const file = "relkit-0.0.0.tgz";
  await Bun.write(
    join(root, file),
    await new Bun.Archive(
      { "package/package.json": '{"name":"relkit"}', ...entries },
      { compress: "gzip" },
    ).bytes(),
  );
  return file;
}

const bundledDocs = {
  "llms.txt": "# RelKit\n\n- [Quickstart](learn/create-an-app.md): Create an app.\n",
  "learn/create-an-app.md":
    "Documentation index: [llms.txt](../llms.txt)\n\nRead [Concepts](../concepts.md#graph) and " +
    "the [site](https://relkit.dev/docs/api).\n\n```md\n[not a link](/docs/x)\n```\n",
  "concepts.md": "Back to the [Quickstart](./learn/create-an-app.md).\n",
};

test("accepts packed relkit docs whose relative links resolve inside the archive", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-packed-docs-"));
  try {
    const file = await packedDocs(root, bundledDocs);
    expect(await assertPackedDocLinks([{ name: "relkit", file }], root)).toEqual({
      files: 3,
      links: 5,
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("rejects packed relkit docs without the index or the Quickstart", () => {
  expect(() => assertPackedDocs(["package/docs/llms.txt"])).toThrow(
    "package/docs/learn/create-an-app.md",
  );
  expect(() => assertPackedDocs(["package/docs/learn/create-an-app.md"])).toThrow(
    "package/docs/llms.txt",
  );
  expect(() => assertPackedDocs(requiredDocs)).not.toThrow();
});

test("rejects packed relkit docs with a broken relative or a site-absolute link", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-packed-docs-broken-"));
  try {
    const file = await packedDocs(root, {
      ...bundledDocs,
      "concepts.md": "See [jobs](jobs.md) and [errors](/docs/errors).\n",
    });
    const check = assertPackedDocLinks([{ name: "relkit", file }], root);
    await expect(check).rejects.toThrow("concepts.md -> jobs.md");
    await expect(check).rejects.toThrow("concepts.md -> /docs/errors");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("lists link targets outside fenced code and inline code spans", () => {
  const markdown =
    'A [b](c.md) `[d](e.md)`\n\n~~~\n[f](g.md)\n~~~\n\n[h]: i.md\n<img src="j.png">\n';
  expect(linkTargets(markdown)).toEqual(["c.md", "i.md", "j.png"]);
  const tree = new Map([
    ["a/b.md", "[x](../c.md#y) [z](d.md)"],
    ["c.md", ""],
  ]);
  expect(unresolvedDocLinks(tree)).toEqual(["a/b.md -> d.md"]);
});
