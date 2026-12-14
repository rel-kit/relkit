/** Owns the work job, its event and the scheduled tick; the event function is found by its file. */
import { defineService } from "relkit/services";

export const work = defineService({
  functions: ["work.start"],
  tasks: ["work.record", "work.tick"],
  jobs: ["work.recordJob", "work.tickJob"],
  events: ["work.started"],
});
