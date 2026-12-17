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
      release: "1.4.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/minimal",
      snapshotProtocol: 1,
    }),
    templateDigest: "bab281adb31c24bd65533bfa79870f69ee73c1a3828e7369523d8e57db0e1d55",
    freshEvidence: "create-capabilities/1.4.0/fresh.json",
    restartEvidence: "create-capabilities/1.4.0/restart.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.4.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/api",
      snapshotProtocol: 1,
    }),
    templateDigest: "f199c8c399497e356a3ec32680a8fcaa745f989d1cfd8ccd5ca05ba1daaf8034",
    freshEvidence: "create-capabilities/1.4.0/api/fresh.json",
    restartEvidence: "create-capabilities/1.4.0/api/restart.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.4.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/agent",
      snapshotProtocol: 1,
    }),
    templateDigest: "5775f8d2101d8cd15eaca7b5aa9cab0441b1a3a29702c0771afac758324f688a",
    freshEvidence: "create-capabilities/1.4.0/agent/fresh.json",
    restartEvidence: "create-capabilities/1.4.0/agent/restart.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.4.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/fullstack",
      snapshotProtocol: 1,
    }),
    templateDigest: "fe3e48356d84ce28aa977c3914500464b2759c909a57dabfb23898ea15970d28",
    freshEvidence: "create-capabilities/1.4.0/fullstack/fresh.json",
    restartEvidence: "create-capabilities/1.4.0/fullstack/restart.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.4.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/tasks",
      snapshotProtocol: 1,
    }),
    templateDigest: "4ebff7e01872afbd1792adfc66b3d28058f07c96134f3227c8fc21212846ccff",
    freshEvidence: "create-capabilities/1.4.0/tasks/fresh.json",
    restartEvidence: "create-capabilities/1.4.0/tasks/restart.json",
  }),
]);

/** Combinations a functional smoke created and ran on Node with no Bun. */
export const nodeEntries: readonly CreateNodeCapabilityEvidence[] = Object.freeze([
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.4.0",
      node: "22.23.5",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "bab281adb31c24bd65533bfa79870f69ee73c1a3828e7369523d8e57db0e1d55",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.0/node-22/minimal.json",
  }),
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.4.0",
      node: "24.22.3",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "bab281adb31c24bd65533bfa79870f69ee73c1a3828e7369523d8e57db0e1d55",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.0/node-24/minimal.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.4.0",
      node: "22.23.5",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "f199c8c399497e356a3ec32680a8fcaa745f989d1cfd8ccd5ca05ba1daaf8034",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.0/node-22/api.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.4.0",
      node: "24.22.3",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "f199c8c399497e356a3ec32680a8fcaa745f989d1cfd8ccd5ca05ba1daaf8034",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.0/node-24/api.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.4.0",
      node: "22.23.5",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "5775f8d2101d8cd15eaca7b5aa9cab0441b1a3a29702c0771afac758324f688a",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.0/node-22/agent.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.4.0",
      node: "24.22.3",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "5775f8d2101d8cd15eaca7b5aa9cab0441b1a3a29702c0771afac758324f688a",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.0/node-24/agent.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.4.0",
      node: "22.23.5",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "fe3e48356d84ce28aa977c3914500464b2759c909a57dabfb23898ea15970d28",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.0/node-22/fullstack.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.4.0",
      node: "24.22.3",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "fe3e48356d84ce28aa977c3914500464b2759c909a57dabfb23898ea15970d28",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.0/node-24/fullstack.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.4.0",
      node: "22.23.5",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "4ebff7e01872afbd1792adfc66b3d28058f07c96134f3227c8fc21212846ccff",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.0/node-22/tasks.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.4.0",
      node: "24.22.3",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "4ebff7e01872afbd1792adfc66b3d28058f07c96134f3227c8fc21212846ccff",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.0/node-24/tasks.json",
  }),
]);
