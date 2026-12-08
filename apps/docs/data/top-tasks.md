# Top tasks

The 20 things a RelKit user most often needs to do, each mapped to the page that answers it today
and to the page that answers it after Phase 2 of the docs revamp.

**This list is an estimate.** The site has no analytics, so the order is a judgement, not a
measurement. Sources, read on 8 December 2026:

- The task guides under `content/guides` (nine guides and one upgrade guide).
- `search.popular` in `blume.config.ts`: "Create and run an API", "Buckets" and "Upload product
  images".
- The five template READMEs under `templates/default/v1`, which link the Quickstart and one
  capability page each: file-system routes, the first HTTP route, defining an agent, generated
  clients and the first durable job.
- GitHub issues labelled `question`: `gh issue list --label question --limit 50 --state all`
  returned no issues, so this source added nothing.

"No page" means no page answers the task. "Partial" means a page exists but a reader cannot finish
the task from it; the gap is named.

| #   | Task                                                           | Page today                                                                    | Status  | Page after Phase 2                                         |
| --- | -------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------- | ---------------------------------------------------------- |
| 1   | Create a new app and run it                                    | `/docs/learn/create-an-app`                                                   | Page    | `/docs/learn/create-an-app` (Quickstart)                   |
| 2   | Choose a template and creation options                         | `/docs/modules/cli/create-an-app`                                             | Page    | `/docs/learn/installation`                                 |
| 3   | Add a route and validate its input                             | `/docs/modules/http/define`, `/docs/modules/http/requests`                    | Page    | `/docs/build/routes/define`, `/docs/build/routes/requests` |
| 4   | Add a database and save data                                   | `/docs/learn/save-orders`, `/docs/modules/database/define`                    | Page    | `/docs/learn/save-orders`, `/docs/build/database/define`   |
| 5   | Change entities and apply migrations                           | `/docs/modules/database/migrations`                                           | Page    | `/docs/build/database/migrations`                          |
| 6   | Add sign-in and protect routes                                 | `/guides/auth/email-password-sign-in`, `/docs/modules/auth/protect-routes`    | Page    | Same guide, `/docs/build/auth/protect-routes`              |
| 7   | Upload and serve files                                         | `/guides/storage/upload-product-images`                                       | Page    | Same guide                                                 |
| 8   | Cache a slow read                                              | `/guides/caching/cache-product-prices`                                        | Page    | Same guide                                                 |
| 9   | React to an event in another service                           | `/guides/events/react-to-order-events`                                        | Page    | Same guide                                                 |
| 10  | Run work in the background or on a schedule                    | `/docs/modules/jobs/quickstart`                                               | Partial | `/guides/jobs/export-orders-in-the-background` (P2-12)     |
| 11  | Call the API from a React app                                  | `/guides/frontend/connect-react`                                              | Page    | Same guide                                                 |
| 12  | Push live updates to the browser                               | `/docs/modules/realtime`                                                      | Partial | Realtime guide (P2-12), `/docs/build/realtime/channels`    |
| 13  | Build an agent that calls your functions                       | `/guides/ai/build-an-offline-agent`                                           | Page    | Same guide                                                 |
| 14  | Test the app                                                   | `/docs/learn/test-orders`, `/docs/modules/operations/testing`                 | Page    | `/docs/learn/test-orders`, `/docs/operate/testing`         |
| 15  | Run Postgres, Redis and S3 storage locally                     | `/docs/modules/integrations/local-docker`                                     | Page    | `/docs/operate/local-services`                             |
| 16  | Deploy to production                                           | `/docs/modules/deployment/docker`                                             | Partial | `/docs/operate/deploy-docker`, deploy guide (P2-12)        |
| 17  | Upgrade to a newer RelKit version                              | No page for 0.10 to 0.13; `/guides/migrate/relkit-0-9` covers 0.8 to 0.9 only | No page | `/guides/upgrade/*` (P2-13)                                |
| 18  | Look up a `relkit.config.ts` option or an environment variable | No page                                                                       | No page | `/docs/api/configuration-file` (P1-10)                     |
| 19  | Find out what an error code means and fix it                   | `/docs/errors`                                                                | Page    | `/docs/errors` (unchanged)                                 |
| 20  | Move an Express or Hono app to RelKit                          | `/guides/migrate/from-express-or-hono`                                        | Page    | Same guide                                                 |

## Gaps

- **No page (2):** upgrading past 0.9 (task 17) and a configuration and environment-variable
  reference (task 18).
- **Partial (3):**
  - Task 10: the only run-through for jobs, `/docs/modules/jobs/quickstart`, has a final step that
    works only inside the RelKit repository (`examples/commerce`, port 4000). No guide exists.
  - Task 12: no guide exists, and the only declare-and-publish steps sit inside the Realtime
    overview; one step runs a repository test that an app developer cannot run.
  - Task 16: `/docs/modules/deployment/docker` has the steps, but no guide deploys the Orders API
    from the tutorial, and the tutorial's last chapter has no Docker step.
- Guides exist for none of jobs, realtime, deployment and testing; P2-12 adds them.
- Four of the five template READMEs link a page that Phase 2 merges or moves
  (`/docs/modules/http/first-route`, `/docs/modules/http/generated-clients`,
  `/docs/modules/jobs/quickstart`, `/docs/modules/http/routes`). Redirects keep the links working;
  the READMEs should point at the final pages in the same tasks.
