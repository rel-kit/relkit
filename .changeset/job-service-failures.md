---
"@relkit/inngest": patch
"@relkit/trigger": patch
"relkit": patch
---

Fixed: `JobSubmissionUnknownError` and a refused request to Inngest or Trigger.dev carry the cause, such as a server that could not be reached. A cancel or retry that never reached the Inngest API fails, in place of an unknown outcome, and an Inngest answer that is not JSON fails in place of counting as empty. A schedule that cannot be registered fails with `RELKIT_JOB_SCHEDULE_SYNC_FAILED` and names the schedule.
