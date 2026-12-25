/** Canonical published package descriptions used by release metadata synchronization. */
import { POSITIONING } from "./positioning.js";

export const descriptions: Record<string, string> = {
  "@relkit/better-auth": "Better Auth integration for RelKit routes.",
  "@relkit/cli":
    "The RelKit CLI: compiler, development server, client generator, build and inspection.",
  "@relkit/client": "Typed RelKit client helpers, including TanStack Query integration.",
  "@relkit/inspector":
    "Standalone RelKit development inspector, collector, and local diagnostic history.",
  "@relkit/langchain": "Explicit native LangChain agent execution for RelKit.",
  "@relkit/ai-sdk": "Optional Vercel AI SDK agent adapter for RelKit.",
  "@relkit/testing": "Testing utilities and local providers for RelKit applications.",
  "@relkit/otlp": "OTLP telemetry integration for RelKit.",
  "@relkit/redis": "Redis integration for RelKit.",
  "@relkit/s3": "S3-compatible storage integration for RelKit.",
  "@relkit/resend": "Resend email integration for RelKit.",
  "@relkit/usesend": "useSend email integration for RelKit.",
  "@relkit/ses": "Amazon SES email integration for RelKit.",
  "@relkit/fcm": "Firebase Cloud Messaging push integration for RelKit.",
  "@relkit/onesignal": "OneSignal push integration for RelKit.",
  "@relkit/sentry": "Sentry telemetry integration for RelKit.",
  "@relkit/inngest": "Inngest durable-jobs integration for RelKit.",
  "@relkit/trigger": "Trigger.dev jobs integration for RelKit.",
  "@relkit/postgres": "Durable Postgres jobs, events and schedules for RelKit.",
  "@relkit/mysql":
    "The MySQL database entry of RelKit and MikroORM's MySQL driver for relkit/database.",
  "@relkit/mongodb":
    "The MongoDB database entry of RelKit and MikroORM's MongoDB driver for relkit/database.",
  "create-relkit": POSITIONING,
  relkit: POSITIONING,
};
