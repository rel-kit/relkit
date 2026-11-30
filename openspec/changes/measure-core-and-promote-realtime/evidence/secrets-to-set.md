# Repository secrets and variables the owner sets (3.2, 4.2)

The three newcomer workflows (`railway-newcomer.yml`, `vercel-newcomer.yml`,
`cloudflare-newcomer.yml`) run only when their `RELKIT_TEST_*` variable is `1`. Each one first runs
a sweep that refuses to delete anything in a workspace, team or account that holds a project,
Worker or queue whose name does not start with `relkit-test-`. So each needs an account **used for
nothing else**.

None of the accounts signed in on the development machine on 2026-11-30 is such an account, so no
variable is set yet (decided by the session under the owner's decision 7, 2026-11-30):

| Provider   | Signed-in account                          | Why the sweep would refuse it                                        |
| ---------- | ------------------------------------------ | -------------------------------------------------------------------- |
| Railway    | workspace "Mustafa Elsayed's Projects"     | holds `Cipay Project` and `X-Agents`                                 |
| Vercel     | team `cipay` (Pro)                         | holds `cipay-storefront` and `cipay-storefront-dev`                  |
| Cloudflare | account `cf01c23c733d26e1500db874acc87961` | holds six other Workers (`relkit-docs`, `storage`, `designs-hub`, …) |

The local runs of 3.3, 3.4 and 4.3 used those accounts through the signed-in CLIs and deleted
everything they created (`railway.md`, `vercel-cloudflare.md`). The local tests never sweep.

Set everything below in this order: the secrets first, the `RELKIT_TEST_*` switches last. A switch
set before its secrets makes the workflow fail on every pull request that touches its paths.

**Never paste a token into a chat, an issue or a file.** `gh secret set NAME` with no `--body` asks
for the value and reads it without echoing it. The `neonctl … |` lines pipe the database URL
straight into the secret, so it is never printed.

## Railway

1. Create a workspace used for nothing else: railway.com → the workspace menu (top left) → **New
   workspace**. A second workspace needs a paid Railway plan; that is the owner's decision.
2. Set its spend limit: the new workspace → **Settings** → **Usage** → **Usage limits**. One run
   uses Postgres and two instances for about five minutes.
3. Create an **account** token (the sweep reads `me.workspaces`, which a workspace token cannot):
   railway.com → avatar → **Account Settings** → **Tokens** → **Create token**, workspace "No
   workspace".

```bash
gh secret set RAILWAY_API_TOKEN --repo rel-kit/relkit
# paste: the account token from step 3
```

```bash
gh variable set RAILWAY_WORKSPACE --repo rel-kit/relkit --body "<name or ID of the workspace from step 1>"
```

```bash
gh variable set RELKIT_TEST_RAILWAY --repo rel-kit/relkit --body 1
```

## Vercel

1. Create a team used for nothing else: vercel.com → the scope menu → **Create Team**. The probe's
   schedule runs every minute, and Vercel Cron runs more often than once a day only on Pro, so the
   team needs Pro; that is the owner's decision. Its ID is under the team's **Settings** →
   **General** → **Team ID** (`team_…`).
2. Create a token scoped to that team: vercel.com/account/tokens → **Create**, scope = the new
   team.
3. Create the test database server on Neon (free plan; the role `neondb_owner` may create
   databases, which the test needs for one database per run):

```bash
neonctl projects create --name relkit-test-vercel-ci --region-id aws-us-east-1 --output json | jq -r .project.id
```

```bash
gh secret set VERCEL_TOKEN --repo rel-kit/relkit
# paste: the token from step 2
```

```bash
neonctl connection-string --project-id <project ID printed above> | gh secret set RELKIT_TEST_VERCEL_DATABASE_URL --repo rel-kit/relkit
```

```bash
gh variable set VERCEL_TEAM_ID --repo rel-kit/relkit --body "<team_… from step 1>"
```

```bash
gh variable set RELKIT_TEST_VERCEL --repo rel-kit/relkit --body 1
```

## Cloudflare

1. Create an account used for nothing else (a new sign-up at dash.cloudflare.com; the Workers Free
   plan is enough, Queues and SQLite Durable Objects are on it). Its ID is on the account home page
   → **Account details** → **Account ID**.
2. Create an API token for that account: dash.cloudflare.com → **My Profile** → **API Tokens** →
   **Create Token** → template **Edit Cloudflare Workers**, then add **Account** → **Queues** →
   **Edit**, and set **Account Resources** to the new account only.
3. Create its test database server:

```bash
neonctl projects create --name relkit-test-cloudflare-ci --region-id aws-us-east-1 --output json | jq -r .project.id
```

```bash
gh secret set CLOUDFLARE_API_TOKEN --repo rel-kit/relkit
# paste: the token from step 2
```

```bash
neonctl connection-string --project-id <project ID printed above> | gh secret set RELKIT_TEST_CLOUDFLARE_DATABASE_URL --repo rel-kit/relkit
```

```bash
gh variable set CLOUDFLARE_ACCOUNT_ID --repo rel-kit/relkit --body "<account ID from step 1>"
```

```bash
gh variable set RELKIT_TEST_CLOUDFLARE --repo rel-kit/relkit --body 1
```

## After the switches are set

Run each workflow once on `main` or on the pull request to see the sweep accept the account:

```bash
gh workflow run railway-newcomer.yml --repo rel-kit/relkit --ref main
```

```bash
gh workflow run vercel-newcomer.yml --repo rel-kit/relkit --ref main
```

```bash
gh workflow run cloudflare-newcomer.yml --repo rel-kit/relkit --ref main
```

From then on all three run nightly (`43 3`, `13 4` and `33 4` UTC) and open an issue on a failure.
