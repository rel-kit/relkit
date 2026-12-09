/** Capability groups moved to Build while some of their pages still sit under Modules. */
import { aiGuideGroup } from "./ai-guide-catalog.js";
import { authGuideGroup } from "./auth-guide-catalog.js";
import { cachingGuideGroup } from "./caching-guide-catalog.js";
import { databaseGuideGroup } from "./database-guide-catalog.js";
import { clientGuideGroup } from "./client-guide-catalog.js";
import { eventGuideGroup } from "./event-guide-catalog.js";
import { httpGuideGroup } from "./http-guide-catalog.js";
import { jobsGuideGroup, jobsInterimGroup } from "./jobs-guide-catalog.js";
import { realtimeGuideGroup } from "./realtime-guide-catalog.js";
import { serviceGuideGroup, serviceInterimGroup } from "./service-guide-catalog.js";
import { storageGuideGroup } from "./storage-guide-catalog.js";

/** A group's pages that have not moved yet, in the Modules directory that still holds them. */
export interface InterimGroup {
  readonly directory: string;
  readonly pages: readonly string[];
}

/** Interim groups that the guide catalog lists after the CLI group, for their meta and coverage. */
export const interimGuideGroups = [] as const;

/** Groups moved to Build, keyed by the Modules directory that still lists them. */
export const movedGroups: Readonly<Record<string, string>> = {
  "docs/modules/database": databaseGuideGroup.directory,
  [jobsInterimGroup.directory]: jobsGuideGroup.directory,
  [serviceInterimGroup.directory]: serviceGuideGroup.directory,
  "docs/modules/storage": storageGuideGroup.directory,
  "docs/modules/realtime": realtimeGuideGroup.directory,
  "docs/modules/ai": aiGuideGroup.directory,
  "docs/modules/auth": authGuideGroup.directory,
  "docs/modules/http": httpGuideGroup.directory,
  "docs/modules/client": clientGuideGroup.directory,
  "docs/modules/caching": cachingGuideGroup.directory,
  "docs/modules/events": eventGuideGroup.directory,
};

/** Pages a moved group still lists at the end of its sidebar group, keyed by its Build directory. */
export const interimGroups: Readonly<Record<string, InterimGroup>> = {
  [jobsGuideGroup.directory]: jobsInterimGroup,
  [serviceGuideGroup.directory]: serviceInterimGroup,
};
