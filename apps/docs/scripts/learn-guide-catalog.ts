/** Orders tutorial pages in reading order, with the pages that surround it, and their source relations. */
import { group, relation } from "./guide-catalog-helpers.js";

export const learnGuideGroup = group("docs/learn", "Build the Orders API", "Rocket", [
  "index",
  "create-an-app",
  "installation",
  "project-structure",
  "coding-agents",
  "first-route",
  "save-orders",
  "protect-orders",
  "test-orders",
  "local-development",
  "build-and-run",
  "next-steps",
]);

export const learnGuideRelations = [
  relation("docs/learn/index", ["app"], ["templates/default/v1/minimal/README.md"]),
  relation("docs/learn/next-steps", ["app"], []),
  relation("docs/learn/coding-agents", ["app"], []),
  relation("docs/learn/installation", ["app"], ["templates/default/v1/minimal/README.md"]),
  relation(
    "docs/learn/project-structure",
    ["app", "services", "routes"],
    ["templates/default/v1/minimal/src/services/hello/service.ts"],
  ),
];
