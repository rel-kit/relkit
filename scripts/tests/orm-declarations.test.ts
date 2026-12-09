/** The MikroORM declaration scan names the Core entry point and the type, and follows a name only. */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { scanOrmDeclarations } from "../orm-declarations.js";
import { dependencyOrder } from "../package-build-order.js";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "relkit-orm-declarations-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function write(path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

function sample(maturity: "core" | "labs", exports: Record<string, string>): void {
  write(
    "packages/sample/package.json",
    JSON.stringify({
      name: "@relkit/sample",
      relkit: { maturity },
      exports: Object.fromEntries(
        Object.entries(exports).map(([subpath, types]) => [subpath, { types }]),
      ),
    }),
  );
}

test("a Core entry point that names a MikroORM type fails with the entry and the type", () => {
  sample("core", { ".": "./dist/index.d.ts" });
  write("packages/sample/dist/index.d.ts", 'export { Migration } from "@mikro-orm/migrations";\n');
  expect(scanOrmDeclarations(root).leaks).toEqual([
    {
      entry: "@relkit/sample",
      file: "packages/sample/dist/index.d.ts",
      type: "@mikro-orm/migrations: Migration",
    },
  ]);
});

test("a type is followed through re-exports, inline imports and other packages", () => {
  sample("core", { ".": "./dist/index.d.ts", "./clean": "./dist/clean.d.ts" });
  write(
    "packages/sample/dist/index.d.ts",
    'export type { Rows } from "./rows.js";\nexport * from "./more.js";\n',
  );
  write(
    "packages/sample/dist/rows.d.ts",
    'export interface Rows { readonly em: import("@mikro-orm/sql").SqlEntityManager; }\n',
  );
  write(
    "packages/sample/dist/more.d.ts",
    'import type { EntitySchema as Schema } from "@mikro-orm/core";\nexport declare const schema: Schema;\n',
  );
  // The clean entry takes one name of a file whose other declaration names MikroORM's file.
  write("packages/sample/dist/clean.d.ts", 'export type { Plain } from "./barrel.js";\n');
  write(
    "packages/sample/dist/barrel.d.ts",
    'export type { Plain } from "./plain.js";\nexport type { Rows } from "./rows.js";\n',
  );
  write("packages/sample/dist/plain.d.ts", "export interface Plain { readonly id: string; }\n");
  const { leaks, entries } = scanOrmDeclarations(root);
  expect(entries).toBe(2);
  expect(leaks.map((leak) => `${leak.entry} ${leak.type}`)).toEqual([
    "@relkit/sample @mikro-orm/core: EntitySchema",
    "@relkit/sample @mikro-orm/sql: SqlEntityManager",
  ]);
});

test("a Labs package and an exempt entry point are not scanned", () => {
  sample("labs", { ".": "./dist/index.d.ts" });
  write("packages/sample/dist/index.d.ts", 'export { Migration } from "@mikro-orm/migrations";\n');
  expect(scanOrmDeclarations(root)).toEqual({ leaks: [], entries: 0 });
  sample("core", { ".": "./dist/index.d.ts" });
  expect(scanOrmDeclarations(root, new Set(["@relkit/sample"])).leaks).toEqual([]);
});

test("declarations are emitted after the packages they depend on, an optional peer aside", () => {
  const manifest = (directory: string, value: object) =>
    write(join(directory, "package.json"), JSON.stringify(value));
  manifest("packages/core", {
    name: "core",
    peerDependencies: { plugin: "1" },
    peerDependenciesMeta: { plugin: { optional: true } },
  });
  manifest("packages/client", { name: "client", dependencies: { core: "1" } });
  manifest("packages/auth", { name: "auth", dependencies: { client: "1", core: "1" } });
  manifest("packages/plugin", { name: "plugin", peerDependencies: { core: "1" } });
  expect(
    dependencyOrder(root, ["packages/auth", "packages/plugin", "packages/client", "packages/core"]),
  ).toEqual(["packages/core", "packages/client", "packages/auth", "packages/plugin"]);
});
