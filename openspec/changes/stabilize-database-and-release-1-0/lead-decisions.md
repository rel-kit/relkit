# Lead decisions

Decisions the lead session made in the owner's place while the change ran, so that no phase waited. Each is open to the owner's review; a name can still change until `0.14.0` is published.

| # | Date | Task | Decision | Why | Owner's review |
| --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-08 | 1.1 | Tasks 1.1, 1.6, 2.1 and 3.4 and D4 and D13 of the design said "goes to the owner" or "the owner approves". They now say the decision is recorded here, as the header of `tasks.md` requires. Decision 10 (the owner sees the query builder's method list) is kept by this file: the table of 3.4 is recorded here for review. | The header says nobody waits for the owner; the task texts were written before it. | |
| 2 | 2026-12-08 | 1.1 | Task 1.6 no longer lists the logistics application. Its uses of `relkit/database/advanced` are found in 8.5, when it is upgraded to `0.14.0`. | The application is outside this repository. | |
| 3 | 2026-12-08 | 1.1 | Task 2.3 names `RELKIT_CAUSAL_SECRET` (decision 8), and task 7.1 lists `apps/docs/browser/labs.spec.ts` as a forced edit (decision 14). | Both were in the decisions and missing from the task text. | |
| 4 | 2026-12-08 | 1.2, 1.3 | The baseline was timed and run on Bun only. Node 22 and Node 24 run in the replica job and the conformance legs of phase 5, and in the final gate. | The header allows no Node run during a phase. | |
| 5 | 2026-12-08 | 1.4 | MongoDB offers no view, of any kind. Declaring a view in a service of a `mongo()` entry is a type error, and a coded error at start (task 4.2). | Measured: a virtual view cannot have the key a `mongo()` entity must have; `view: true` creates nothing and `count()` returns 0 for a view with one row, without an error; `refresh()` of a materialized view throws a `TypeError`. `defineView` takes SQL text and MongoDB runs none. A pipeline-based view would be a new capability, which the non-goals exclude. | |
| 7 | 2026-12-08 | 1.5 | Recommendation for 9.1: `@relkit/app` is not published at `1.0.0`. It leaves the workspace's published packages, and the owner deprecates it on npm. | `RELKIT_DEPRECATED_APP_PACKAGE` deprecates a whole package, not an API, so removing it means the package goes. Publishing an empty `1.0.0` would promise a package nobody should install. The npm step is the owner's. | |
