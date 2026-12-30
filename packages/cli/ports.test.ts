import { describe, expect, test } from "bun:test";
import { resolveApplicationPort, resolveInspectorPort } from "./src/commands/ports.ts";

describe("framework port precedence", () => {
  test("resolves application flag, environment, config, and default in order", () => {
    expect(resolveApplicationPort({ flag: 4001, source: { PORT: "4002" }, configured: 4003 })).toBe(
      4001,
    );
    expect(resolveApplicationPort({ source: { PORT: "4002" }, configured: 4003 })).toBe(4002);
    expect(resolveApplicationPort({ source: {}, configured: 4003 })).toBe(4003);
    expect(resolveApplicationPort({ source: {} })).toBe(3000);
  });

  test("resolves inspector precedence and rejects invalid environment values", () => {
    expect(
      resolveInspectorPort({
        flag: 4201,
        source: { RELKIT_INSPECTOR_PORT: "4202" },
        configured: 4203,
      }),
    ).toBe(4201);
    expect(
      resolveInspectorPort({ source: { RELKIT_INSPECTOR_PORT: "4202" }, configured: 4203 }),
    ).toBe(4202);
    expect(resolveInspectorPort({ source: {}, configured: 4203 })).toBe(4203);
    expect(resolveInspectorPort({ source: {} })).toBe(3210);
    for (const PORT of ["invalid", "70000", "-1"]) {
      expect(() => resolveApplicationPort({ source: { PORT } })).toThrow(
        expect.objectContaining({
          code: "RELKIT_PORT_INVALID",
          message: "PORT must be a whole number from 0 through 65535.",
          failure: expect.objectContaining({ found: PORT }),
        }),
      );
    }
    expect(() => resolveInspectorPort({ source: { RELKIT_INSPECTOR_PORT: "0" } })).toThrow(
      "RELKIT_INSPECTOR_PORT",
    );
  });
});
