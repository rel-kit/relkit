/** Defines auth navigation and native Better Auth example relations; catalog construction acquires no auth or database client. */
import { feature, type ApiPackage } from "./documentation-catalog.js";

export const authFeature = feature(
  "auth",
  "Authentication",
  "Configure authentication, read request sessions, and protect application entry points.",
  "docs/build/auth/index",
  "better-auth",
  [["packages/better-auth/src/index.ts", "defineBetterAuthService"]],
  ["examples/auth/src/services/auth/service.ts"],
);

export const authGuideGroup = {
  directory: "docs/build/auth",
  title: "Auth",
  icon: "ShieldCheck",
  pages: [
    "index",
    "better-auth",
    "sessions",
    "protect-routes",
    "clients",
    "customization",
    "testing",
  ],
} as const;

export const authGuideRelations = [
  {
    path: "docs/build/auth/index",
    api: ["better-auth", "services"],
    examples: ["examples/auth/src/services/auth/service.ts"],
  },
  {
    path: "docs/build/auth/better-auth",
    api: ["better-auth", "database", "config"],
    examples: [
      "examples/auth/src/services/auth/service.ts",
      "examples/auth/src/services/database/entities/auth.entities.ts",
    ],
  },
  {
    path: "docs/build/auth/sessions",
    api: ["better-auth", "functions"],
    examples: ["examples/auth/src/services/account/functions/session.function.ts"],
  },
  {
    path: "docs/build/auth/protect-routes",
    api: ["better-auth", "routes", "functions"],
    examples: [
      "examples/auth/src/routes/account/profile/route.ts",
      "apps/docs/examples/auth/refund-order.function.ts",
    ],
  },
  {
    path: "docs/build/auth/clients",
    api: ["better-auth", "client"],
    examples: ["examples/auth/src/platform/auth-client.ts", "examples/auth/public/index.html"],
  },
  {
    path: "docs/build/auth/customization",
    api: ["better-auth", "database"],
    examples: [
      "examples/auth/src/services/auth/service.ts",
      "examples/auth/src/services/database/entities/auth.entities.ts",
    ],
  },
  {
    path: "docs/build/auth/testing",
    api: ["testing", "better-auth"],
    examples: [
      "examples/auth/tests/auth.test.ts",
      "apps/docs/examples/auth/refund-order.function.test.ts",
    ],
  },
  {
    path: "guides/auth/email-password-sign-in",
    api: ["better-auth", "database", "routes"],
    examples: ["examples/auth/README.md"],
  },
] satisfies readonly { path: string; api: readonly ApiPackage[]; examples: readonly string[] }[];
