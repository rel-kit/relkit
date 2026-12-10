/** Original forbidden dependency/import cases remain pure strings checked by the actual native boundary scanner. */
import { areaFiles, packageFiles } from "./phase0-contracts.js";
import type { BoundaryCase } from "./phase0-harness.types.js";

export const boundaryCases: readonly BoundaryCase[] = [
  {
    name: "undeclared dependencies",
    files: areaFiles("app", 'import "zod";'),
    expected: {
      path: "packages/relkit/src/app/index.ts",
      owner: "relkit",
      rule: "undeclared-dependency",
    },
  },
  {
    name: "cross-package relative imports",
    files: {
      ...areaFiles("app", 'import "../../../client/src/index";'),
      ...packageFiles([{ path: "packages/client", name: "@relkit/client", source: "" }]),
    },
    expected: {
      path: "packages/relkit/src/app/index.ts",
      owner: "relkit",
      rule: "cross-package-relative-import",
    },
  },
  {
    name: "descriptor runtime imports",
    files: areaFiles("app", 'import "relkit/runtime-effect";'),
    expected: {
      path: "packages/relkit/src/app/index.ts",
      owner: "relkit",
      rule: "descriptor-runtime-import",
    },
  },
  {
    name: "core dependencies on standalone integrations",
    files: packageFiles([
      {
        path: "packages/relkit",
        name: "relkit",
        source: 'import "@relkit/redis";',
        dependencies: { "@relkit/redis": "workspace:*" },
      },
      { path: "integrations/packages/redis", name: "@relkit/redis", source: "" },
    ]),
    expected: {
      path: "packages/relkit/package.json",
      owner: "relkit",
      rule: "core-integration-dependency",
    },
  },
  {
    name: "engine dependencies on local provider implementations",
    files: areaFiles("engine", 'import "relkit/providers-local";'),
    expected: {
      path: "packages/relkit/src/engine/index.ts",
      owner: "relkit/engine",
      rule: "engine-local-provider-import",
    },
  },
  {
    name: "integration imports of non-protocol core areas",
    files: {
      ...packageFiles([
        {
          path: "integrations/packages/redis",
          name: "@relkit/redis",
          source: 'import "relkit/engine";',
          dependencies: { relkit: "workspace:*" },
        },
      ]),
      ...areaFiles("engine", ""),
    },
    expected: {
      path: "integrations/packages/redis/src/index.ts",
      owner: "@relkit/redis",
      rule: "integration-non-protocol-import",
    },
  },
  ...["hono", "@hono/node-server"].map((dependency) => ({
    name: `graph imports ${dependency}`,
    files: areaFiles("graph", `import "${dependency}";`, { [dependency]: "test" }),
    expected: {
      path: "packages/relkit/src/graph/index.ts",
      owner: "relkit/graph",
      rule: "graph-hono-import",
    },
  })),
  ...["relkit", "relkit/engine"].map((dependency) => ({
    name: `inspector imports ${dependency}`,
    files: packageFiles([
      {
        path: "apps/inspector",
        name: "inspector",
        source: `import "${dependency}";`,
        dependencies: { [dependency]: "workspace:*" },
      },
    ]),
    expected: {
      path: "apps/inspector/src/index.ts",
      owner: "apps/inspector",
      rule: "inspector-runtime-application-import",
    },
  })),
  ...["effect", "hono", "next", "@pulumi/pulumi", "@aws-sdk/client-s3", "@relkit/cli/compiler"].map(
    (dependency) => ({
      name: `fixture imports ${dependency}`,
      files: packageFiles([
        {
          path: "examples/commerce",
          name: "commerce-example",
          source: `import "${dependency}";`,
          dependencies: { [dependency]: "test" },
        },
      ]),
      expected: {
        path: "examples/commerce/src/index.ts",
        owner: "examples/commerce",
        rule: "fixture-template-internal-import",
      },
    }),
  ),
  {
    name: "template imports an internal package",
    files: {
      "templates/default/src/index.ts": 'import "@relkit/cli/compiler";\nexport {};\n',
    },
    expected: {
      path: "templates/default/src/index.ts",
      owner: "templates/default",
      rule: "fixture-template-internal-import",
    },
  },
];
