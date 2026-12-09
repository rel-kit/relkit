/** Capability groups moved to Build while some of their pages still sit under Modules. */
import { authGuideGroup } from "./auth-guide-catalog.js";
import { databaseGuideGroup, databaseInterimGroup } from "./database-guide-catalog.js";
import { clientGuideGroup } from "./client-guide-catalog.js";
import { httpGuideGroup } from "./http-guide-catalog.js";
import { jobsGuideGroup, jobsInterimGroup } from "./jobs-guide-catalog.js";
import { serviceGuideGroup, serviceInterimGroup } from "./service-guide-catalog.js";

/** A group's pages that have not moved yet, in the Modules directory that still holds them. */
export interface InterimGroup {
  readonly directory: string;
  readonly pages: readonly string[];
}

/** Groups moved to Build, keyed by the Modules directory that still lists them. */
export const movedGroups: Readonly<Record<string, string>> = {
  [databaseInterimGroup.directory]: databaseGuideGroup.directory,
  [jobsInterimGroup.directory]: jobsGuideGroup.directory,
  [serviceInterimGroup.directory]: serviceGuideGroup.directory,
  "docs/modules/auth": authGuideGroup.directory,
  "docs/modules/http": httpGuideGroup.directory,
  "docs/modules/client": clientGuideGroup.directory,
};

/** Pages a moved group still lists at the end of its sidebar group, keyed by its Build directory. */
export const interimGroups: Readonly<Record<string, InterimGroup>> = {
  [databaseGuideGroup.directory]: databaseInterimGroup,
  [jobsGuideGroup.directory]: jobsInterimGroup,
  [serviceGuideGroup.directory]: serviceInterimGroup,
};
