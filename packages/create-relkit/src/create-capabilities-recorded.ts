/**
 * The combinations CI recorded for this release, as versioning writes them: complete fresh and
 * restart measurements on Bun, and functional smokes on Node. Versioning rewrites only this file,
 * so the public declarations in `create-capabilities.ts` keep their lines whatever it records.
 */

import type {
  CreateCapabilityEvidence,
  CreateNodeCapabilityEvidence,
} from "./create-capabilities.types.js";

/** Combinations measured on Bun: 20 fresh and 20 restart starts each. */
export const entries: readonly CreateCapabilityEvidence[] = Object.freeze([
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.10.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "f26af0bfab5d24bc64a580247479a80ece4307dd293b60825608b1c1227bc998",
      template: "default/v1/minimal",
      snapshotProtocol: 1,
    }),
    templateDigest: "525419b876405ed3990d403e226aaa65decec9a1df41f4fe436020894eca9e98",
    freshEvidence: "create-capabilities/1.10.0/fresh.json",
    restartEvidence: "create-capabilities/1.10.0/restart.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.10.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "f26af0bfab5d24bc64a580247479a80ece4307dd293b60825608b1c1227bc998",
      template: "default/v1/api",
      snapshotProtocol: 1,
    }),
    templateDigest: "1aa295508528b5c43c000609d4ef4ee2a0796c98eb46ff8fb03ff329666a3781",
    freshEvidence: "create-capabilities/1.10.0/api/fresh.json",
    restartEvidence: "create-capabilities/1.10.0/api/restart.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.10.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "f26af0bfab5d24bc64a580247479a80ece4307dd293b60825608b1c1227bc998",
      template: "default/v1/agent",
      snapshotProtocol: 1,
    }),
    templateDigest: "5f725a076acfa9c94dd11021d3a42b3f97e410ea46c7fdf1190db1b65b942e32",
    freshEvidence: "create-capabilities/1.10.0/agent/fresh.json",
    restartEvidence: "create-capabilities/1.10.0/agent/restart.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.10.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "f26af0bfab5d24bc64a580247479a80ece4307dd293b60825608b1c1227bc998",
      template: "default/v1/fullstack",
      snapshotProtocol: 1,
    }),
    templateDigest: "cd69d3ba77e5314d81414f0fb67ad60827854918fe3a8ac4b48219918198da83",
    freshEvidence: "create-capabilities/1.10.0/fullstack/fresh.json",
    restartEvidence: "create-capabilities/1.10.0/fullstack/restart.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.10.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "f26af0bfab5d24bc64a580247479a80ece4307dd293b60825608b1c1227bc998",
      template: "default/v1/tasks",
      snapshotProtocol: 1,
    }),
    templateDigest: "89814f8dd450fc1c464247eb19d3711f7708f27e58340ac80cc14f752eff7702",
    freshEvidence: "create-capabilities/1.10.0/tasks/fresh.json",
    restartEvidence: "create-capabilities/1.10.0/tasks/restart.json",
  }),
]);

/** Combinations a functional smoke created and ran on Node with no Bun. */
export const nodeEntries: readonly CreateNodeCapabilityEvidence[] = Object.freeze([
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.10.0",
      node: "22.23.5",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "525419b876405ed3990d403e226aaa65decec9a1df41f4fe436020894eca9e98",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.10.0/node-22/minimal.json",
  }),
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.10.0",
      node: "24.22.3",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "525419b876405ed3990d403e226aaa65decec9a1df41f4fe436020894eca9e98",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.10.0/node-24/minimal.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.10.0",
      node: "22.23.5",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "1aa295508528b5c43c000609d4ef4ee2a0796c98eb46ff8fb03ff329666a3781",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.10.0/node-22/api.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.10.0",
      node: "24.22.3",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "1aa295508528b5c43c000609d4ef4ee2a0796c98eb46ff8fb03ff329666a3781",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.10.0/node-24/api.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.10.0",
      node: "22.23.5",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "5f725a076acfa9c94dd11021d3a42b3f97e410ea46c7fdf1190db1b65b942e32",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.10.0/node-22/agent.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.10.0",
      node: "24.22.3",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "5f725a076acfa9c94dd11021d3a42b3f97e410ea46c7fdf1190db1b65b942e32",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.10.0/node-24/agent.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.10.0",
      node: "22.23.5",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "cd69d3ba77e5314d81414f0fb67ad60827854918fe3a8ac4b48219918198da83",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.10.0/node-22/fullstack.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.10.0",
      node: "24.22.3",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "cd69d3ba77e5314d81414f0fb67ad60827854918fe3a8ac4b48219918198da83",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.10.0/node-24/fullstack.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.10.0",
      node: "22.23.5",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "89814f8dd450fc1c464247eb19d3711f7708f27e58340ac80cc14f752eff7702",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.10.0/node-22/tasks.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.10.0",
      node: "24.22.3",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "89814f8dd450fc1c464247eb19d3711f7708f27e58340ac80cc14f752eff7702",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.10.0/node-24/tasks.json",
  }),
]);
