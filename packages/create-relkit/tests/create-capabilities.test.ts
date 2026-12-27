import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CREATE_CAPABILITY_TABLE,
  CREATE_UNTESTED_DOCS,
  CreateUntestedError,
  assertCreateCapability,
  checkCreateCapability,
  currentCreateCapabilityIdentity,
  supportedCreateTemplates,
} from "../src/create-capabilities.js";
import { applies, runtimeName } from "../src/create-capabilities-match.js";

// Expectations read the table's data, never `applies()`: certification runs this file against the
// table it has just rendered, which may record any template on Bun and on Node. Versioning writes
// every Bun entry with the same release and Bun identity, so the first one stands for them all.
const identity = CREATE_CAPABILITY_TABLE.entries[0]!.identity;
const bunProject = { ...identity, packageManager: "bun" } as const;
/** The recorded Bun major.minor, which moves when a release is measured on a newer Bun. */
const recordedLine = identity.bun.split(".", 2).join(".");
/** Another patch of the recorded Bun, which its evidence covers. */
const otherPatch = { ...identity, bun: `${recordedLine}.99` } as const;
/** A Bun older than any release supports, so no evidence covers it. */
const unrecordedBun = { ...identity, bun: "1.2.0" } as const;
/**
 * True on a versioned commit, where the table describes the bytes being released. With changesets
 * pending, main has moved past the recorded release: an edited template or catalog no longer
 * matches it, and versioning measures again and rewrites the table, so no hand re-pin is needed.
 */
const versioned = readdirSync(join(import.meta.dirname, "../../../.changeset")).every(
  (name) => !name.endsWith(".md") || name === "README.md",
);
/** Templates the table records on Bun, with examples. */
const onBun = CREATE_CAPABILITY_TABLE.entries
  .filter((entry) => entry.examples)
  .map((entry) => entry.template);
/** No release records a template without its examples, so this stays untested. */
const untested = { template: "minimal", examples: false } as const;
const supported = {
  template: "minimal",
  examples: true,
} as const;

describe("creation capability evidence", () => {
  it("reports the default combination as tested for the packaged release identity", () => {
    expect(() => assertCreateCapability(supported, bunProject)).not.toThrow();
    expect(onBun).toContain("minimal");
    expect([...supportedCreateTemplates({ examples: true }, bunProject)].sort()).toEqual(
      [...onBun].sort(),
    );
    // On Node, an npm project counts the templates the table records for that Node major.
    for (const major of ["22", "24"]) {
      const npmOnNode = { ...identity, bun: `node-${major}.1.0`, packageManager: "npm" } as const;
      const onNode = CREATE_CAPABILITY_TABLE.node
        .filter((entry) => entry.examples && entry.identity.node.split(".", 1)[0] === major)
        .map((entry) => entry.template);
      expect([...supportedCreateTemplates({ examples: true }, npmOnNode)].sort()).toEqual(
        [...new Set(onNode)].sort(),
      );
    }
  });

  it("matches evidence by release, template and runtime major.minor", () => {
    expect(checkCreateCapability(supported, { identity })).toBeUndefined();
    expect(checkCreateCapability(supported, { identity: otherPatch })).toBeUndefined();
    expect(
      checkCreateCapability(supported, {
        identity: { ...identity, typescript: "5.9.4", packageCatalogDigest: "other" },
      }),
    ).toBeUndefined();
    expect(checkCreateCapability(supported, { identity: unrecordedBun })).toEqual({
      code: "RELKIT_CREATE_UNTESTED",
      message: expect.stringContaining("for a Bun project created on Bun 1.2"),
      docs: CREATE_UNTESTED_DOCS,
    });
    expect(
      checkCreateCapability(supported, { identity: { ...identity, release: "0.7.2" } }),
    ).toMatchObject({ code: "RELKIT_CREATE_UNTESTED" });
    expect(
      checkCreateCapability(supported, {
        identity: { ...identity, template: "default/v2/minimal" },
      }),
    ).toMatchObject({ code: "RELKIT_CREATE_UNTESTED" });
  });

  it("warns about untested combinations instead of refusing them", () => {
    const warning = checkCreateCapability(untested);
    expect(warning).toEqual({
      code: "RELKIT_CREATE_UNTESTED",
      message: expect.stringContaining("template=minimal/examples=off"),
      docs: CREATE_UNTESTED_DOCS,
    });
    expect(warning?.message).toContain("pass --strict");
    expect(checkCreateCapability(supported, { identity: otherPatch })).toBeUndefined();
  });

  it("refuses untested combinations in strict mode and lists the tested ones", () => {
    expect(() => checkCreateCapability(untested, { strict: true, identity })).toThrow(
      CreateUntestedError,
    );
    expect(() => checkCreateCapability(untested, { strict: true, identity })).toThrow(
      "Tested: template=minimal/examples=on",
    );
    expect(() => assertCreateCapability(supported, unrecordedBun)).toThrow(
      `Tested: none for RelKit ${identity.release} for a Bun project created on Bun 1.2.`,
    );
    // On Node the refusal names the project and Node; no release records Node 21.
    expect(() => assertCreateCapability(supported, { ...identity, bun: "node-21.7.0" })).toThrow(
      `Tested: none for RelKit ${identity.release} for an npm project created on Node 21.`,
    );
    expect(() => assertCreateCapability(supported, otherPatch)).not.toThrow();
  });

  it("matches Node evidence by release, template and Node major version only", () => {
    const node = {
      template: "api",
      examples: true,
      identity: { release: identity.release, node: "24.22.2", template: "default/v1/api" },
      templateDigest: "0".repeat(64),
      steps: ["create", "tests", "build", "start", "health"],
      smokeEvidence: `create-capabilities/${identity.release}/node-24/api.json`,
    } as const;
    const running = { ...identity, template: "default/v1/api" };
    expect(applies(node, { ...running, bun: "node-24.11.0" })).toBe(true);
    expect(applies(node, { ...running, bun: "node-v24.0.1" })).toBe(true);
    expect(applies(node, { ...running, bun: "node-22.17.0" })).toBe(false);
    expect(applies(node, { ...running, bun: "1.3.10" })).toBe(false);
    expect(applies(node, { ...running, bun: "node-24.11.0", release: "0.0.1" })).toBe(false);
    expect(applies(node, { ...identity, bun: "node-24.11.0" })).toBe(false);
    // Bun evidence never covers creation on Node, and the warning names the Node line.
    expect(applies(CREATE_CAPABILITY_TABLE.entries[0]!, { ...identity, bun: "node-24.11.0" })).toBe(
      false,
    );
    expect(runtimeName({ ...identity, bun: "node-24.11.0" })).toBe(
      "an npm project created on Node 24",
    );
    expect(
      checkCreateCapability(supported, { identity: { ...identity, bun: "node-21.7.0" } })?.message,
    ).toContain(
      `has not been tested with RelKit ${identity.release} for an npm project created on Node 21`,
    );
    for (const entry of CREATE_CAPABILITY_TABLE.node) {
      const major = entry.identity.node.split(".", 1)[0];
      expect(entry.identity.template).toBe(`default/v1/${entry.template}`);
      expect(entry.smokeEvidence).toBe(
        `create-capabilities/${entry.identity.release}/node-${major}/${entry.template}.json`,
      );
      expect(entry.steps).toContain("create");
    }
  });

  it("applies evidence only to the kind of project it measured", () => {
    const release = "9.9.9";
    const bunEntry = {
      template: "minimal",
      examples: true,
      identity: { ...identity, release, bun: "1.3.10", template: "default/v1/minimal" },
      templateDigest: "0".repeat(64),
      freshEvidence: "fresh.json",
      restartEvidence: "restart.json",
    } as const;
    const nodeEntry = (packageManager?: "npm" | "pnpm") =>
      ({
        template: "minimal",
        examples: true,
        identity: {
          release,
          node: "24.22.2",
          template: "default/v1/minimal",
          ...(packageManager === undefined ? {} : { packageManager }),
        },
        templateDigest: "0".repeat(64),
        steps: ["create"],
        smokeEvidence: "node.json",
      }) as const;
    // creator runtime, project package manager (undefined: the runtime's default), then whether
    // Bun evidence, npm Node evidence, Node evidence recorded before the manager was, and pnpm
    // Node evidence apply, and how a warning names the project.
    const cases = [
      ["1.3.11", undefined, true, false, false, false, "a Bun project created on Bun 1.3"],
      ["1.3.11", "bun", true, false, false, false, "a Bun project created on Bun 1.3"],
      ["1.3.11", "npm", false, false, false, false, "an npm project created on Bun 1.3"],
      ["1.3.11", "pnpm", false, false, false, false, "a pnpm project created on Bun 1.3"],
      ["1.4.0", "bun", false, false, false, false, "a Bun project created on Bun 1.4"],
      ["node-24.11.0", undefined, false, true, true, false, "an npm project created on Node 24"],
      ["node-24.11.0", "npm", false, true, true, false, "an npm project created on Node 24"],
      ["node-24.11.0", "pnpm", false, false, false, true, "a pnpm project created on Node 24"],
      ["node-24.11.0", "bun", false, false, false, false, "a Bun project created on Node 24"],
      ["node-22.17.0", "npm", false, false, false, false, "an npm project created on Node 22"],
    ] as const;
    for (const [bun, packageManager, onBunEntry, npm, legacy, pnpm, name] of cases) {
      const running = {
        ...identity,
        release,
        bun,
        template: "default/v1/minimal",
        ...(packageManager === undefined ? {} : { packageManager }),
      };
      const label = `${bun} ${packageManager ?? "default"}`;
      expect(applies(bunEntry, running), label).toBe(onBunEntry);
      expect(applies(nodeEntry("npm"), running), label).toBe(npm);
      expect(applies(nodeEntry(), running), label).toBe(legacy);
      expect(applies(nodeEntry("pnpm"), running), label).toBe(pnpm);
      expect(runtimeName(running), label).toBe(name);
    }
  });

  it("checks the package manager given on the command line", () => {
    // No release records an npm project created on Bun, so `bunx create-relkit
    // --package-manager npm` is untested and the warning says which project.
    expect(
      checkCreateCapability({ ...supported, packageManager: "npm" }, { identity })?.message,
    ).toBe(
      `template=minimal/examples=on has not been tested with RelKit ${identity.release} for an npm project created on Bun ${recordedLine}. Creation continues; pass --strict to refuse untested combinations.`,
    );
    expect(checkCreateCapability({ ...supported, packageManager: "bun" }, { identity })).toBe(
      undefined,
    );
    // An identity that names its manager keeps it.
    expect(
      checkCreateCapability(
        { ...supported, packageManager: "npm" },
        { identity: { ...identity, packageManager: "bun" } },
      ),
    ).toBeUndefined();
    expect(supportedCreateTemplates({ examples: true, packageManager: "pnpm" }, identity)).toEqual(
      [],
    );
  });

  it("filters partial interactive choices with the same table", () => {
    // An explicit identity is compared for each entry's own template, as the strict list is.
    expect([...supportedCreateTemplates({ examples: true }, identity)].sort()).toEqual(
      [...onBun].sort(),
    );
    expect(supportedCreateTemplates({ template: "agent", examples: true }, identity)).toEqual(
      onBun.includes("agent") ? ["agent"] : [],
    );
    expect(supportedCreateTemplates({ examples: false }, identity)).toEqual([]);
  });

  it.skipIf(!versioned)("records the packaged release identity on a versioned commit", () => {
    expect(identity).toEqual(currentCreateCapabilityIdentity());
  });

  it.skipIf(!versioned)("pins the measured source template bytes on a versioned commit", () => {
    for (const entry of [...CREATE_CAPABILITY_TABLE.entries, ...CREATE_CAPABILITY_TABLE.node]) {
      const root = join(import.meta.dirname, "../../../templates/default/v1", entry.template);
      expect(templateDigest(root), entry.template).toBe(entry.templateDigest);
    }
  });

  it("gates every table entry on a committed passing evidence summary", () => {
    const root = join(import.meta.dirname, "../../..");
    for (const entry of CREATE_CAPABILITY_TABLE.entries) {
      const release = entry.identity.release;
      // Versioning measures minimal itself; other templates keep their reports in their own folder.
      const folder = entry.template === "minimal" ? release : `${release}/${entry.template}`;
      expect(entry.freshEvidence).toBe(`create-capabilities/${folder}/fresh.json`);
      expect(entry.restartEvidence).toBe(`create-capabilities/${folder}/restart.json`);
      const summary = readFileSync(
        join(root, "docs/evidence/create-capabilities", `${release}.md`),
        "utf8",
      );
      expect(summary).toContain(`# create-relkit ${release} creation evidence`);
      expect(summary).toContain(`Bun ${entry.identity.bun}`);
      // Rows of other templates also name the template and the host that measured them.
      const before = entry.template === "minimal" ? "" : `${entry.template}\\s*\\|\\s*`;
      const host = entry.template === "minimal" ? "" : "[^|\\n]*\\|";
      for (const set of ["fresh", "restart"])
        expect(summary).toMatch(
          new RegExp(`^\\|\\s*${before}${set}\\s*\\|${host}\\s*20\\s*\\|\\s*passed\\s*\\|`, "mu"),
        );
    }
    // Each Node entry has its row, with the steps it claims, in its release's summary.
    for (const entry of CREATE_CAPABILITY_TABLE.node) {
      const summary = readFileSync(
        join(root, "docs/evidence/create-capabilities", `${entry.identity.release}.md`),
        "utf8",
      );
      // The committed summary is formatted, so cells may be padded.
      const cells = [`\`${entry.template}\``, entry.identity.node, entry.steps.join(", ")];
      const escaped = cells.map((cell) => cell.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"));
      expect(summary).toMatch(new RegExp(`^\\|\\s*${escaped.join("\\s*\\|\\s*")}\\s*\\|`, "mu"));
    }
  });
});

function templateDigest(root: string): string {
  const hash = createHash("sha256");
  for (const path of paths(root)) {
    hash.update(relative(root, path).replaceAll("\\", "/"));
    hash.update("\0");
    hash.update(readFileSync(path));
    hash.update("\0");
  }
  return hash.digest("hex");
}

function paths(root: string): readonly string[] {
  return readdirSync(root, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(root, entry.name);
      return entry.isDirectory() ? paths(path) : [path];
    })
    .sort();
}
