/** The one list of calls that mount a service, and the readers of it that see source text alone. */
import { describe, expect, it } from "vitest";
import { importedPackageFiles } from "../../src/cache/check-imported-packages.js";
import { scanSource } from "../../src/compiler/discovery/ast-prefilter-utils.js";
import {
  isMountingCall,
  MOUNTING_CALLS,
  namesMountingCall,
} from "../../src/compiler/mounting-calls.js";
import { serviceMembers } from "../../src/scaffolding/project-discovery-members.js";

const PATH = "src/services/alerts/service.ts";

describe("mounting calls", () => {
  it("holds a package's import and RelKit's own service", () => {
    expect(MOUNTING_CALLS).toEqual(["importService", "defineNotificationsService"]);
  });

  it("leaves a service the application wrote alone", () => {
    expect(isMountingCall("defineService")).toBe(false);
    expect(namesMountingCall("export const orders = defineService({ functions: [] });")).toBe(
      false,
    );
  });

  it.each(MOUNTING_CALLS)("finds %s wherever a mounted service is looked for", (call) => {
    const text = `import { ${call} } from "relkit/services";\nexport const alerts = ${call}({});\n`;
    expect(isMountingCall(call)).toBe(true);
    expect(namesMountingCall(text)).toBe(true);

    const scanned = scanSource(PATH, text);
    expect(scanned.factories).toEqual([call]);
    expect(scanned.facts.factoryBindings).toMatchObject([
      { binding: "alerts", factory: call, kind: "service", idOptional: true },
    ]);
    expect(serviceMembers([], text, PATH, call)).toEqual([]);
  });

  it.each(MOUNTING_CALLS)("follows the modules a file with %s reads", (call) => {
    const read: string[] = [];
    const platform = "/missing/src/platform/alerts.ts";
    const texts: Readonly<Record<string, string>> = {
      "/missing/src/services/alerts/service.ts": `import { options } from "../../platform/alerts.js";\n${call}(options);`,
      [platform]: "export const options = {};",
    };
    importedPackageFiles(Object.keys(texts), (file) => {
      read.push(file);
      return texts[file] ?? "";
    });
    expect(read.filter((file) => file === platform)).toHaveLength(2);
  });
});
