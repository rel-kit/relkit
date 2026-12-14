import runtimeActivationFingerprint from "./runtime-activation.json" with { type: "json" };
import { bindDescriptorIdentity as __relkit_bindDescriptorIdentity } from "relkit/host";
import * as __relkit_module_0 from "../../relkit.config.ts";
import * as __relkit_module_1 from "../../src/routes/account/profile/route.ts";
import * as __relkit_module_2 from "../../src/routes/session/route.ts";
import * as __relkit_module_3 from "../../src/services/account/functions/session.function.ts";
import * as __relkit_module_4 from "../../src/services/account/service.ts";
import * as __relkit_module_5 from "../../src/services/auth/service.ts";
import * as __relkit_module_6 from "../../src/services/database/migrations/Migration20261206044751_auth.ts";
import * as __relkit_module_7 from "../../src/services/database/migrations/Migration20261206120000_drizzle_timestamps.ts";
import * as __relkit_module_8 from "../../src/services/database/service.ts";

__relkit_bindDescriptorIdentity(__relkit_module_0["default"], "relkit.example-auth");
__relkit_bindDescriptorIdentity(__relkit_module_1["routes"]["GET"], "route.get.account.profile");
__relkit_bindDescriptorIdentity(__relkit_module_2["routes"]["GET"], "route.get.session");
__relkit_bindDescriptorIdentity(__relkit_module_3["session"], "account.session");
__relkit_bindDescriptorIdentity(__relkit_module_4["account"], "account");
__relkit_bindDescriptorIdentity(__relkit_module_5["auth"], "auth");
__relkit_bindDescriptorIdentity(__relkit_module_8["database"], "database");

export const manifestContractVersion = 11 as const;
export const manifestGeneratorVersion = 7 as const;
export const manifestGraphHash = "sha256:a3f663e3bb0b101fd2eb414ecfff54a6a4f08d5fb2bce0e87e3cfaa0abaeace6" as const;
export const runtimeIntegrationsPlanReference = { version: 1, fileName: "runtime-integrations.plan.json", graphHash: manifestGraphHash } as const;
export const runtimeManifest = {
  contractVersion: manifestContractVersion,
  generatorVersion: manifestGeneratorVersion,
  graphHash: manifestGraphHash,
  activationFingerprint: runtimeActivationFingerprint,
  functions: { "account.session": __relkit_module_3["session"].handler },
  targets: { "account.session": __relkit_module_3["session"] },
  agents: {  },
  channels: {  },
  tools: {  },
  routes: { "route.get.account.profile": __relkit_module_1["routes"]["GET"], "route.get.session": __relkit_module_2["routes"]["GET"] },
  constants: {  },
  prompts: {  },
  services: { "account": __relkit_module_4["account"], "auth": __relkit_module_5["auth"], "database": __relkit_module_8["database"] },
  tasks: {  },
  jobs: {  },
  runtimeIntegrationsPlan: runtimeIntegrationsPlanReference,
  middleware: {  },
  hooks: {  },
  requestTransforms: {  },
  application: __relkit_module_0["default"],
  databaseMigrations: { "database": [{ name: "Migration20261206044751_auth", module: __relkit_module_6 }, { name: "Migration20261206120000_drizzle_timestamps", module: __relkit_module_7 }] },
} as const;
