/**
 * `envVar` is the configuration's variable builder (design D14); `env`, its earlier name, is the same
 * builder and keeps working. These tests check that a definition written with either resolves, projects
 * and names binding variables the same way, including one that mixes both.
 */
import { describe, expect, test } from "vitest";
import { defineEnv, env, envVar, projectEnv, resolveEnv } from "../../src/config/index.js";
import * as root from "../../src/index.js";

describe("envVar", () => {
  test("is the builder env names, from relkit/config and the root", () => {
    expect(envVar).toBe(env);
    expect(root.envVar).toBe(envVar);
  });

  test("a definition mixing both builders resolves as one written with either", () => {
    const mixed = defineEnv({
      DATABASE_URL: envVar.string(),
      REDIS_URL: env.string().default("redis://localhost:6379"),
      PORT_HINT: envVar.port().default(3000),
    });
    const earlier = defineEnv({
      DATABASE_URL: env.string(),
      REDIS_URL: env.string().default("redis://localhost:6379"),
      PORT_HINT: env.port().default(3000),
    });
    const options = { environment: "development", source: { DATABASE_URL: "file:app.db" } };
    expect(resolveEnv(mixed, options)).toEqual(resolveEnv(earlier, options));
    expect(resolveEnv(mixed, options)).toEqual({
      DATABASE_URL: "file:app.db",
      REDIS_URL: "redis://localhost:6379",
      PORT_HINT: 3000,
    });
    expect(projectEnv(mixed)).toEqual(projectEnv(earlier));
  });

  test("names a binding variable as env does", () => {
    expect(envVar.secret("NEWSLETTER_KEY")).toEqual(env.secret("NEWSLETTER_KEY"));
  });
});
