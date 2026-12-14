/**
 * Rule `env-var`: `env` from `relkit/config` or `relkit` becomes `envVar`, an `env as binding` alias
 * is removed, and no other binding changes. Each case also checks that a second run changes nothing.
 */
import { describe, expect, test } from "bun:test";
import { envVarRule } from "../../../src/migration/code-rules/env-var.js";
import { testContext } from "./fixture.js";

/** Runs the rule on one file, checks a second run keeps it, and returns the result. */
function migrate(text: string, path = "src/platform/env.ts"): string {
  const out = envVarRule.apply({ path, text }, testContext()).text;
  expect(envVarRule.apply({ path, text: out }, testContext()).text).toBe(out);
  return out;
}

describe("env-var", () => {
  test("renames the import and every use", () => {
    expect(
      migrate(
        'import { defineEnv, env } from "relkit/config";\nexport const appEnv = defineEnv({ PORT_HINT: env.port(), KEY: env.secret() });\n',
      ),
    ).toBe(
      'import { defineEnv, envVar } from "relkit/config";\nexport const appEnv = defineEnv({ PORT_HINT: envVar.port(), KEY: envVar.secret() });\n',
    );
  });

  test("removes an env as binding alias and renames the binding", () => {
    const before = `import { defineEnv, env as envFactory } from "relkit/config";

const env = defineEnv({
  APP_ENV: envFactory.literal("development", "production").default("development"),
  DATABASE_PATH: envFactory.string().default(".relkit/app.sqlite"),
});

export default env;
`;
    expect(migrate(before)).toBe(`import { defineEnv, envVar } from "relkit/config";

const env = defineEnv({
  APP_ENV: envVar.literal("development", "production").default("development"),
  DATABASE_PATH: envVar.string().default(".relkit/app.sqlite"),
});

export default env;
`);
  });

  test("drops the alias named-exports writes", () => {
    expect(
      migrate(
        'import { defineEnv, env as envVar } from "relkit/config";\nexport const env = defineEnv({ PORT_HINT: envVar.port() });\n',
      ),
    ).toBe(
      'import { defineEnv, envVar } from "relkit/config";\nexport const env = defineEnv({ PORT_HINT: envVar.port() });\n',
    );
  });

  test("rewrites the root import too", () => {
    expect(
      migrate('import { defineApp, env } from "relkit";\nconst key = env.secret("KEY");\n'),
    ).toBe('import { defineApp, envVar } from "relkit";\nconst key = envVar.secret("KEY");\n');
  });

  test("keeps the local binding when envVar is taken or the name is declared again", () => {
    expect(
      migrate(
        'import { env } from "relkit/config";\nconst envVar = 1;\nexport const port = env.port();\n',
      ),
    ).toBe(
      'import { envVar as env } from "relkit/config";\nconst envVar = 1;\nexport const port = env.port();\n',
    );
    expect(
      migrate(
        'import { env } from "relkit/config";\nexport const port = env.port();\nexport const read = (env: string) => env;\n',
      ),
    ).toBe(
      'import { envVar as env } from "relkit/config";\nexport const port = env.port();\nexport const read = (env: string) => env;\n',
    );
  });

  test("leaves other modules, type imports and process.env alone", () => {
    const text =
      'import { env } from "./helpers.js";\nimport type { EnvRef } from "relkit/config";\nconst mode = process.env.MODE ?? env.mode;\n';
    expect(migrate(text)).toBe(text);
  });

  test("keeps the local binding a local export clause names", () => {
    expect(migrate('import { env } from "relkit/config";\nexport { env };\n')).toBe(
      'import { envVar as env } from "relkit/config";\nexport { env };\n',
    );
  });
});
