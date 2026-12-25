/** Pure guide metadata joins maintained source examples with the documented learning sequence. */
import { group, relation, nextGuide } from "./guide-catalog-helpers.js";
export { startJourney } from "../lib/start-journey.js";
import { eventGuideGroup, eventGuideRelations } from "./event-guide-catalog.js";
import {
  storageGuideGroup,
  storageGuideRelations,
  uploadGuideRelation,
} from "./storage-guide-catalog.js";
import { emailsGuideGroup, emailsGuideRelations } from "./emails-guide-catalog.js";
import { pdfsGuideGroup, pdfsGuideRelations } from "./pdfs-guide-catalog.js";
import {
  notificationsGuideGroup,
  notificationsGuideRelations,
} from "./notifications-guide-catalog.js";
import { cachingGuideGroup, cachingGuideRelations } from "./caching-guide-catalog.js";
import { aiGuideGroup, aiGuideRelations } from "./ai-guide-catalog.js";
import { serviceGuideGroup, serviceGuideRelations } from "./service-guide-catalog.js";
import { httpGuideGroup, httpGuideRelations } from "./http-guide-catalog.js";
import { jobsGuideGroup, jobsGuideRelations } from "./jobs-guide-catalog.js";
import { databaseGuideGroup, databaseGuideRelations } from "./database-guide-catalog.js";
import { authGuideGroup, authGuideRelations } from "./auth-guide-catalog.js";
import {
  clientGuideGroup,
  clientGuideRelations,
  frontendGuideGroup,
  frontendGuideRelation,
} from "./client-guide-catalog.js";
import { realtimeGuideGroup, realtimeGuideRelations } from "./realtime-guide-catalog.js";
import {
  integrationsGuideGroup,
  integrationsGuideRelations,
} from "./integrations-guide-catalog.js";
import { operationsGuideRelations } from "./operations-guide-catalog.js";
import { projectPageRelations, projectPages } from "./project-pages-catalog.js";
import { learnGuideGroup, learnGuideRelations } from "./learn-guide-catalog.js";
import { upgradeGuideGroup, upgradeGuideRelations } from "./upgrade-guide-catalog.js";
import { conceptsGuideGroup, conceptsGuideRelations } from "./concepts-guide-catalog.js";
import {
  operateCliGroup,
  operateGuideGroup,
  operateGuideRelations,
} from "./operate-guide-catalog.js";
/** Authored pages outside every guide group: the section overviews and the root Docs pages. */
export const overviewPages = [
  "docs/index",
  "docs/why-relkit",
  "docs/faq",
  "docs/glossary",
  ...projectPages,
  "docs/build/index",
  "guides/index",
] as const;
export const guideGroups = [
  learnGuideGroup,
  conceptsGuideGroup,
  serviceGuideGroup,
  httpGuideGroup,
  eventGuideGroup,
  jobsGuideGroup,
  databaseGuideGroup,
  authGuideGroup,
  storageGuideGroup,
  cachingGuideGroup,
  aiGuideGroup,
  clientGuideGroup,
  realtimeGuideGroup,
  emailsGuideGroup,
  pdfsGuideGroup,
  notificationsGuideGroup,
  integrationsGuideGroup,
  operateGuideGroup,
  operateCliGroup,
  group("guides/migrate", "Migrate", ["from-express-or-hono"]),
  upgradeGuideGroup,
  frontendGuideGroup,
  group("guides/storage", "Buckets", ["upload-product-images"]),
  group("guides/caching", "Cache", ["cache-product-prices"]),
  group("guides/events", "Events", ["react-to-order-events"]),
  group("guides/jobs", "Jobs", ["export-orders-in-the-background"]),
  group("guides/realtime", "Realtime", ["show-live-order-status"]),
  group("guides/testing", "Testing", ["test-orders-api-end-to-end"]),
  group("guides/deployment", "Deployment", ["deploy-orders-api-with-docker"]),
  group("guides/database", "Database", ["register-users-in-a-transaction"]),
  group("guides/auth", "Auth", ["email-password-sign-in"]),
  group("guides/ai", "Agents and tools", ["build-an-offline-agent"]),
] as const;
const relations = [
  relation("docs/index", ["app", "routes", "testing"], ["templates/default/v1/api/README.md"]),
  relation("docs/build/index", ["app"], []),
  ...learnGuideRelations,
  relation("docs/why-relkit", ["app"], []),
  ...projectPageRelations,
  relation("docs/glossary", ["app"], ["apps/docs/data/vocabulary.json"]),
  relation(
    "docs/faq",
    ["app", "functions"],
    ["apps/docs/examples/migrate/src/services/orders/functions/create-order.function.ts"],
  ),
  relation(
    "guides/migrate/from-express-or-hono",
    ["functions", "routes", "testing"],
    [
      "apps/docs/examples/migrate/src/routes/legacy/[[...path]]/route.ts",
      "apps/docs/examples/migrate/src/services/orders/functions/get-order.function.ts",
      "apps/docs/examples/migrate/tests/orders.route.test.ts",
    ],
  ),
  relation("guides/index", ["app"], []),
  uploadGuideRelation,
  frontendGuideRelation,
  relation(
    "guides/caching/cache-product-prices",
    ["cache", "functions", "testing", "integrations/redis"],
    ["examples/commerce/tests/fixtures/get-price.function.ts"],
  ),
  relation(
    "guides/ai/build-an-offline-agent",
    ["agents", "tools", "testing"],
    ["templates/default/v1/agent/src/services/hello/agents/assistant.agent.ts"],
  ),
  relation(
    "guides/realtime/show-live-order-status",
    ["realtime", "functions", "routes", "testing", "integrations/redis"],
    ["apps/docs/examples/order-status/tests/unit/update-status.function.test.ts"],
  ),
  relation(
    "guides/testing/test-orders-api-end-to-end",
    ["testing", "routes"],
    ["apps/docs/examples/orders-e2e/tests/integration/orders.e2e.test.ts"],
  ),
  relation(
    "guides/deployment/deploy-orders-api-with-docker",
    ["app", "testing"],
    ["apps/docs/examples/orders-e2e/tests/integration/orders.e2e.test.ts"],
  ),
  relation("docs/learn/create-an-app", ["app", "config"], ["templates/default/v1/api/README.md"]),
  relation(
    "docs/learn/first-route",
    ["functions", "routes"],
    ["templates/default/v1/api/src/routes/orders/route.ts"],
  ),
  relation(
    "docs/learn/save-orders",
    ["database", "functions"],
    ["examples/data-model/src/services/database/service.ts"],
  ),
  relation(
    "docs/learn/protect-orders",
    ["better-auth", "database"],
    ["examples/auth/src/services/auth/service.ts"],
  ),
  relation(
    "docs/learn/test-orders",
    ["testing", "routes"],
    ["templates/default/v1/api/tests/integration/orders.route.test.ts"],
  ),
  relation(
    "docs/learn/local-development",
    ["app", "routes"],
    ["templates/default/v1/api/relkit.config.ts"],
  ),
  relation(
    "docs/learn/build-and-run",
    ["app", "routes"],
    ["templates/default/v1/api/package.json"],
  ),
  ...conceptsGuideRelations,
  ...serviceGuideRelations,
  ...httpGuideRelations,
  ...eventGuideRelations,
  ...jobsGuideRelations,
  ...databaseGuideRelations,
  ...authGuideRelations,
  ...storageGuideRelations,
  ...cachingGuideRelations,
  ...aiGuideRelations,
  ...clientGuideRelations,
  ...realtimeGuideRelations,
  ...emailsGuideRelations,
  ...pdfsGuideRelations,
  ...notificationsGuideRelations,
  ...integrationsGuideRelations,
  ...operationsGuideRelations,
  ...operateGuideRelations,
  ...upgradeGuideRelations,
] as const;
export const guideRelations = relations.map((item) => ({ ...item, next: nextGuide(item.path) }));
