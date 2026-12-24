import { defineService } from "relkit/services";

export const reports = defineService({ functions: ["reports.countUnread"] });
