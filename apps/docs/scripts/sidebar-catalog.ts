/** The Docs sidebar the owner accepted on 2026-12-10: sections and groups in learning order. */
import { aiGuideGroup } from "./ai-guide-catalog.js";
import { authGuideGroup } from "./auth-guide-catalog.js";
import { cachingGuideGroup } from "./caching-guide-catalog.js";
import { clientGuideGroup } from "./client-guide-catalog.js";
import { conceptsGuideGroup } from "./concepts-guide-catalog.js";
import { databaseGuideGroup } from "./database-guide-catalog.js";
import { eventGuideGroup } from "./event-guide-catalog.js";
import { guideGroups } from "./guide-catalog.js";
import { httpGuideGroup } from "./http-guide-catalog.js";
import { jobsGuideGroup } from "./jobs-guide-catalog.js";
import { learnGuideGroup } from "./learn-guide-catalog.js";
import { operateCliGroup } from "./operate-guide-catalog.js";
import { realtimeGuideGroup } from "./realtime-guide-catalog.js";
import { serviceGuideGroup } from "./service-guide-catalog.js";
import { storageGuideGroup } from "./storage-guide-catalog.js";
import { emailsGuideGroup } from "./emails-guide-catalog.js";
import { pdfsGuideGroup } from "./pdfs-guide-catalog.js";
import { notificationsGuideGroup } from "./notifications-guide-catalog.js";
import { upgradeGuideGroup } from "./upgrade-guide-catalog.js";

/** A collapsible group: a page row is a route; `root` links the group's label to its page. */
export interface SidebarGroupSpec {
  readonly label: string;
  readonly root?: string;
  readonly open?: true;
  readonly items: readonly (string | SidebarGroupSpec)[];
}

/** A plain heading over groups; the first section has no heading. */
export interface SidebarSectionSpec {
  readonly label?: string;
  readonly root?: string;
  readonly groups: readonly SidebarGroupSpec[];
}

interface CatalogGroup {
  readonly directory: string;
  readonly pages: readonly string[];
}

/** Getting started pages, in order; every other Learn page is a tutorial chapter. */
const startPages = ["create-an-app", "installation", "project-structure", "coding-agents"];

/** Routes of a catalog group's pages, in catalog order, without its index and testing page.
 * @param group - Catalog group. @returns Page routes. */
function pages({ directory, pages }: CatalogGroup): string[] {
  return pages
    .filter((page) => page !== "index" && page !== "testing")
    .map((page) => `/${directory}/${page}`);
}

/** A capability group linked to its overview, its pages, then its integrations.
 * @param label - Group label, equal to the overview's sidebar label.
 * @param group - Catalog group. @param integrations - Integration slugs, in order.
 * @returns The group. */
function capability(label: string, group: CatalogGroup, integrations: string[] = []) {
  return {
    label,
    root: `/${group.directory}`,
    items: [...pages(group), ...integration(integrations)],
  };
}

/** Rows of a group that shows several capabilities: each overview, then its pages.
 * @param groups - Catalog groups, in order. @returns Page routes. */
function overviews(...groups: CatalogGroup[]): string[] {
  return groups.flatMap((group) => [`/${group.directory}`, ...pages(group)]);
}

/** @param slugs - Integration page slugs. @returns Their routes. */
function integration(slugs: string[]): string[] {
  return slugs.map((slug) => `/docs/integrations/${slug}`);
}

const operate = (...slugs: string[]) => slugs.map((slug) => `/docs/operate/${slug}`);

/** Every capability's testing page, in sidebar order, after the general testing page. */
const testingPages = [
  serviceGuideGroup,
  httpGuideGroup,
  databaseGuideGroup,
  authGuideGroup,
  clientGuideGroup,
  storageGuideGroup,
  cachingGuideGroup,
  eventGuideGroup,
  jobsGuideGroup,
  realtimeGuideGroup,
  emailsGuideGroup,
  notificationsGuideGroup,
  aiGuideGroup,
]
  .filter(({ pages }) => (pages as readonly string[]).includes("testing"))
  .map(({ directory }) => `/${directory}/testing`);

/** The guides, one flat list in catalog order; the upgrade guides have their own group. */
const guidePages = guideGroups
  .filter(({ directory }) => directory.startsWith("guides/") && directory !== "guides/upgrade")
  .flatMap(({ directory, pages }) => pages.map((page) => `/${directory}/${page}`));

export const sidebarSections: readonly SidebarSectionSpec[] = [
  {
    groups: [
      {
        label: "Getting started",
        open: true,
        items: [
          "/docs",
          ...startPages.map((page) => `/docs/learn/${page}`),
          {
            label: "Tutorial: Orders API",
            root: "/docs/learn",
            items: learnGuideGroup.pages
              .filter((page) => page !== "index" && !startPages.includes(page))
              .map((page) => `/docs/learn/${page}`),
          },
        ],
      },
    ],
  },
  {
    label: "The basics",
    root: "/docs/build",
    groups: [
      {
        label: "Core concepts",
        root: "/docs/concepts",
        items: [...pages(conceptsGuideGroup), "/docs/glossary"],
      },
      capability("Services", serviceGuideGroup),
      capability("Routes", httpGuideGroup),
      capability("Database", databaseGuideGroup, ["postgres", "mysql", "mongodb"]),
      capability("Auth", authGuideGroup),
      capability("Client", clientGuideGroup),
    ],
  },
  {
    label: "Digging deeper",
    groups: [
      {
        label: "Storage and cache",
        items: [
          ...overviews(storageGuideGroup, cachingGuideGroup),
          ...integration(["s3", "redis"]),
        ],
      },
      {
        label: "Events and jobs",
        items: [
          ...overviews(eventGuideGroup, jobsGuideGroup),
          ...integration(["inngest", "trigger"]),
        ],
      },
      capability("Realtime", realtimeGuideGroup),
      capability("Emails", emailsGuideGroup, ["resend", "usesend", "ses"]),
      capability("PDFs", pdfsGuideGroup),
      capability("Notifications", notificationsGuideGroup, ["fcm", "onesignal"]),
      capability("AI", aiGuideGroup, ["ai-sdk", "langchain"]),
    ],
  },
  {
    label: "Develop and ship",
    root: "/docs/operate",
    groups: [
      {
        label: "Development",
        items: [
          ...operate("local-development", "local-services"),
          ...overviews(operateCliGroup),
          ...operate("inspector", "mcp", "verify-config-change"),
          "/docs/integrations",
          ...integration([
            "author-a-provider",
            "author-an-agent-adapter",
            "author-an-email-adapter",
            "author-a-push-adapter",
          ]),
          ...operate("troubleshooting"),
        ],
      },
      { label: "Testing", items: [...operate("testing"), ...testingPages] },
      {
        label: "Deployment",
        items: [
          ...operate("deploy-docker", "node", "runtimes", "observability"),
          ...integration(["otlp", "sentry"]),
        ],
      },
    ],
  },
  {
    label: "More",
    groups: [
      { label: "Guides", root: "/guides", items: guidePages },
      { label: "Upgrading", root: "/guides/upgrade", items: pages(upgradeGuideGroup) },
      {
        label: "About",
        items: [
          "why-relkit",
          "maturity",
          "versioning",
          "roadmap",
          "benchmarks",
          "metrics",
          "faq",
        ].map((page) => `/docs/${page}`),
      },
    ],
  },
];
