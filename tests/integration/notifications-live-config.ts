/** The configuration of a notifications application whose inbox is live, over Redis. */
import { PUSH_CONFIG } from "./notifications-push-adapters.ts";

/** Files that turn the live channel on, which the fixture application has off. */
export const LIVE_CONFIG: Readonly<Record<string, string>> = {
  "relkit.config.ts": PUSH_CONFIG.replace(
    "\n\nexport",
    '\nimport { redis } from "@relkit/redis";\n\nexport',
  ).replace("  providers:", "  cache: { default: redis() },\n  providers:"),
  "src/services/alerts/service.ts": `import { defineNotificationsService } from "relkit/notifications";

export const alerts = defineNotificationsService();
`,
};
