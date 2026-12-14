import { defineJob } from "relkit/jobs";

// The earlier form: a job file that only schedules its task, where the task's job option does it.
export const countGreetings = defineJob({
  id: "hello.countGreetings",
  name: "countGreetings",
  task: "hello.countGreetings",
  schedules: [{ id: "daily", every: "1 day", input: {} }],
});
