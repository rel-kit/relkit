# Releasing RelKit

This is the maintainer guide to versioning, certification and publishing. Contributors do not need
it; see [CONTRIBUTING](../../CONTRIBUTING.md).

Verification reports from these steps are not committed. Scripts write them under the ignored
`test-results/evidence` directory, CI uploads them as workflow artifacts, and each GitHub release
carries `evidence-<version>.tar.gz`; see [docs/evidence](../evidence/README.md).

## Changesets

`build`, `version:packages`, `release:sync`, `release:check`, and `release:pack`
share `build:tooling`, which compiles the contracts used by repository tooling
before loading it. Use these package scripts from a fresh checkout; invoking
their implementation files directly assumes those prerequisites already exist.

`bun run version:packages` records the exact package/version list in
`.changeset/release.json` after applying Changesets and synchronizing template
pins. It then builds the documentation's CLI and creator inputs and regenerates
version-derived install instructions, source snippets and CLI reference before
the release PR is committed. Next it regenerates the graph of `examples/commerce`,
which names the RelKit version of the service it imports. Use
`bun run version:docs` and `bun scripts/version-examples.ts` to refresh those outputs
on an already versioned candidate without applying Changesets again.
Changesets uses one `fixed` group (`relkit`, `create-relkit`, `@relkit/*`), so
every release gives every published package the same version; the root changelog
heading and the `v` tag use that version. Every release includes the generator,
so versioning certifies it with 20 fresh starts and
20 restarts from packed
packages, including restart preparation, and requires every complete correct
response and clean shutdown within the existing 30-second terminal deadline
before updating the creation allow-list. Failed functional certification
restores the previous allow-list and evidence and stops release PR generation.
To repair a versioned candidate, run `bun scripts/certify-create.ts`; never copy
an older release's reports or change their recorded version numbers. On its own it
measures only `minimal` and writes a table without the other templates; first download
the `create-capability-table-<run>` artifact of the main CI run that verified the
versioned commit into `test-results/creation-capability` to keep them.
Failed reports remain at the path printed by the driver and are uploaded as
workflow artifacts when automated versioning fails.
The driver disposes of temporary measured projects after recording their results
so certification does not accumulate twenty separate dependency installations.
For a release-branch repair, dispatch the existing CI workflow on
`changeset-release/main` with `certify_create=true`. Its optional certification
job uploads the passing `minimal` reports and summary as a commit-specific artifact
for review, not the table, which it would render without the other templates; it
has read-only repository access. Regular CI checks remain required.
Release readiness runs on free x64 Ubuntu with Turbo and Vitest limited to one
worker and a 2 GiB Node heap cap. Version-2 `candidate-readiness` reports retain
the strict one-second performance verdict in `summary` and record functional
admission separately in `readiness`. Slow starts produce a workflow warning and
remain in the evidence; they cannot be relabeled as performance passes.
Version-1 strict reports remain valid historical evidence without modification.
Run `bun scripts/certify-create.ts --performance` or dispatch **Startup
performance** for strict one-second certification. That independent, read-only
workflow runs on standard `macos-15` Apple Silicon and fails on any slow sample.
It retains original reports even on failure. Shared runners have variable host
load, so performance failure alone does not block functional release admission.
Each completed measurement is checkpointed so later project-creation failure
cannot discard earlier attempts. Reports identify the actual host; passing one
host does not establish a latency bound for every machine.
Regular CI and `bun run prepush` also build and trace the packaged startup graph.
Its eager size budget keeps the ordinary TypeScript watcher behind a lazy import;
prepared sessions continue to use their existing integrity epoch watcher.
On Linux, that watcher observes authored trees and the installed directories
needed by the authenticated receipt, including ancestors of absent resolution
paths. It avoids recursively traversing unrelated installed dependencies. A
different receipt generation cannot reuse the earlier watch plan.
`bun run test:certification` runs the packing, registry, startup graph, watch,
checkpoint, and fixture cleanup regression checks shared by CI and pre-push.
The certification step has a shorter deadline than its job so failure artifacts
can still upload when a native setup operation stalls.

The release GitHub App creates and updates release PRs and enables auto-merge.
Normal pull-request CI must pass before merging. Every merge to `main` starts
Release at once and still triggers normal main CI. Release acts on a main commit
only when a CI run verified it; see [Release lead time](#release-lead-time).
Superseded CI commits are skipped. Manually dispatched main CI can also explicitly
start Release, which verifies the CI run's actual successful conclusion.

### Release lead time

The budget from merging a change to its packages reaching npm is 30 minutes.
Three rules keep the chain short without publishing anything CI did not test.

1. **A merge releases on its pull request's CI run.** `main` accepts only squash
   merges of up-to-date branches, so the merged commit has the same Git tree the
   pull request's run checked out. The **Record the tested tree** job uploads an
   artifact named `tested-tree-<tree hash>`. Release accepts a pull request run for
   a main commit only when all of these hold: the pull request was merged as that
   exact commit, its head belongs to this repository, the run of `checks.yml` on
   that head succeeded, and the run recorded the commit's tree hash. A pull request
   whose paths left jobs out, the benchmark included (`scripts/ci-scope-table.ts`),
   records no tree. Otherwise
   Release does nothing and the later successful main CI starts it, as before.
   A merge from a fork, or of a pull request that left jobs out, always takes that
   slower path.
2. **A version-only release pull request skips the contributor quickstart.** The
   **Select the jobs this run needs** job compares the changed paths
   with the list in `scripts/release-pr-scope.ts`, which names every file
   `bun run version:packages` writes. Only `changeset-release/main` with such a
   diff is version-only. Any other changed path keeps the full suite.
3. **A version-only release pull request runs a reduced suite.** CI also skips the
   documentation installation journeys, the creation measurements and the
   development loop benchmark. The commit the batch was versioned from ran all of
   them, and versioning itself certified the generator.

Main CI still runs the full suite, quickstart included, after every merge. It does not
delay the release of a merge whose pull request ran every job, so a failure there shows
up after the publish and needs a follow-up fix. A release after a reduced pull request
waits for it, about 30 minutes more.

The merge and its later main CI both start Release. The second run does nothing:
a published batch is complete, and a main commit that an open release pull request
already contains is not versioned again.

Release evidence follows the same split. `evidence-<version>.tar.gz` carries the
reports of the run that verified the version commit, plus the creation capability
table of the full run on the commit the batch was versioned from.

The publish job writes the measured lead time to its summary: the minutes from
the merge of the commit the batch was versioned from to the published GitHub
release. More than 30 raises a warning and never fails the release. No timeout
enforces the budget, because stopping a publish midway leaves a partial release
to recover. GitHub runner queues and npm's registry propagation are outside the
workflow's control; the publisher alone waits up to fifteen minutes for npm.

`CI Gate` also requires release rehearsal. One read-only job installs frozen,
runs the real versioning command (including generator certification when needed),
and checks synchronization again. It transfers only a source patch to a second
fresh checkout, which installs frozen and runs `release:pack --ci-pack` without
publication credentials. The jobs share no compiled output or build cache.
Already versioned release PRs check their existing batch and run the same pack
validation. A green lint/typecheck run alone does not satisfy this gate.
The pack job also checks public npm registration for every candidate package.
Missing packages or failed registry lookups block merge. This read-only check
cannot inspect npm's private trusted-publisher configuration.

Release needs a CI run that verified the commit and nothing else. The nightly Core run
and the reference measurement report problems, and neither blocks a release: CI runs
every Core test, and its benchmark fails on a regression of more than 15 percent. A
version that must not be published is listed in `scripts/select-release.ts`.

Publishing validates the complete local packed closure, then saves and publishes
only the packages in the reviewed batch, in dependency order. First-party
dependencies retain their own exact versions. Template dependency and optional
provider changes also release the generator because those pins are bundled
assets. Root package/catalog changes conservatively release the whole workspace;
patch and catalog-builder changes release their metadata owners. Existing
package versions are checked against the original tarball integrity and never
overwritten. A package is considered published only after registry verification.
Accepted npm uploads can take several minutes to become public. The publisher
allows up to 180 visibility checks with five-second pauses (about fifteen minutes,
plus registry lookup time) before failing with the original-artifact recovery command.

### GitHub App setup

1. Register a GitHub App owned by `rel-kit`, for example **RelKit Release**.
   Disable webhooks; no webhook endpoint or user permissions are needed.
2. Give it repository **Contents: read and write** and **Pull requests: read and
   write** permissions. Historical release recovery also requires **Workflows:
   read and write**: GitHub requires it when the original release commit's workflow
   files differ from current main. Metadata read access is automatic. No Actions,
   administration, or branch-protection bypass permission is needed.
3. Install it on the `rel-kit/relkit` repository only. Generate a private key.
4. Add repository Actions variable `RELEASE_APP_CLIENT_ID` with the App's client ID
   (not its numeric App ID), and Actions secret `RELEASE_APP_PRIVATE_KEY` with the full
   PEM private key. Never commit the key.
5. Enable repository auto-merge and keep `CI Gate` required for `main`. The App
   follows the existing merge requirements; it does not bypass them.

Both automatic Changeset commits and release PR writes use repository-scoped,
short-lived App tokens. PR preparation requests only Contents; release PR writes
request Contents and Pull requests;
only historical GitHub publication requests Contents and Workflows.
Fork checks never receive the key. Missing configuration
stops release PR generation with a setup error; there is no `GITHUB_TOKEN`
fallback that would recreate approval-expired runs. npm continues to use OIDC
trusted publishing in **ci.yml**, environment **npm**, with
`NPM_RELEASES_ENABLED=true`; existing npm trusted-publisher settings stay in place.

### Recover a partial release

Use the original **Release** run ID, even after `main` advances:

```sh
gh workflow run ci.yml --repo rel-kit/relkit --ref main \
  -f recovery_run_id=39413146882
```

The workflow checks that the source run belongs to this repository's main release
workflow, completed, and successfully validated its archives. It requires the
source commit to be an ancestor of current main, downloads the original artifact
by ID, and independently checks its manifest and checksums. Recovery skips
building and republishes only missing exact versions. It accepts historical v1
manifests as well as scoped v2 manifests. A checksum or registry integrity conflict
fails explicitly; recovery cannot replace an immutable npm version.

Repeated CI and rerun attempts automatically reuse the earlier successful pack.
Selection uses the workflow's immutable main snapshot. An unfinished batch belongs
to the first main commit introducing its version, even if later merges add more
Changesets or reformat the plan. Its first pack requires successful CI for that
exact source, from main or from the merged pull request that recorded the same
tree; later attempts require the original archives. A semantic plan edit
without a new batch version is rejected. A new batch cannot be versioned while the
preceding recorded batch remains unfinished. New release archives and npm diagnostics are retained
for 30 days. Missing,
expired, or ambiguous archives stop recovery; do not rebuild a partially published
version. If a higher package version already exists, a recovered older package
uses a batch-specific dist-tag instead of lowering npm `latest`. Recovery also
preserves a newer GitHub latest release. The GitHub release
is completed only after all selected npm integrities match. Later CI-only or
documentation changes skip completed batches. Every main commit has its own CI
concurrency group. Releases serialize through GitHub's pending queue and reconcile
newer successful main CI after publication or a superseded snapshot. This lets a
merge arriving during publication proceed to the next batch without rebuilding
the preceding batch from newer source. If follow-up dispatch fails, rerun Release;
it rechecks publication state and continues from the immutable original archives.

Pull requests from this repository automatically receive a patch Changeset when
they touch a publishable package, the bundled templates, or the bundled
inspector. Documentation and internal chores outside those release paths do not
produce a release. Forks must run `bun run changeset` and commit the generated
Markdown file because GitHub does not grant their workflows write access.

PR CI checks Changeset coverage with read-only access. After it completes,
**Prepare pull request** runs trusted `main` code, reads the PR's Git objects as
data, and generates any missing Changeset. It acquires the App token only after
preparing the commit. GitHub applies that commit only if the PR head still matches,
then runs normal CI again. PR code never receives the App key or token, including
Dependabot PRs; the Actions secret does not need a duplicate Dependabot secret.

Dependabot security updates have explicit Bun and npm configuration. Archived
OpenSpec evidence, recorded evidence and vendored repositories are excluded.
For a same-repository Dependabot PR, a read-only preparation job promotes changed
catalog-owned pins from active manifests to the root catalog, restores historical
evidence, synchronizes templates/integration metadata, regenerates `bun.lock`
with Bun 1.3.10, and proves a frozen install plus a second clean synchronization.
The trusted workflow admits only the exact run's bounded data artifact and known
tracked dependency files; archived evidence must match its original bytes.
All acceptance jobs continue to install with `--frozen-lockfile`.

When first rolling out this automation, update existing Dependabot branches onto
the new `main` before rerunning them: older heads do not contain the preparation
script. Verify a normal PR and a Dependabot PR through CI, the version PR, clean
packing, publishing and original-artifact recovery before considering the hosted
lifecycle verified. Local tests cannot establish GitHub secret access or npm OIDC.

Automatic Changesets are intentionally patch-only. Run `bun run changeset`
before pushing when a public change requires a minor or major bump; automation
preserves that explicit release intent and adds patch Changesets for uncovered
changed packages without replacing authored files. Select the packages whose public behavior
changed. Changesets includes required dependents; unrelated packages keep their
versions. For example, a generator-only change releases `create-relkit`,
`@relkit/cli`, and `relkit`, rather than the entire workspace.

## Gate a major release

A major release has a gate. On one candidate commit, the criteria table shows every criterion
met, the Core nightly and the creation canary (dispatched on the branch) passed, the quiet
reference machine measured the reload and memory budgets, and `metrics.yml` passed in strict mode.
Then one commit adds only `.changeset/release-gate.json`: the candidate, the run links, the
measurement report and the `sourceHash` that `bun scripts/release-gate.ts --hash` prints.

`bun run check` runs `scripts/release-gate.ts`: it refuses a pending major changeset without that
record, or once a source file of a published package changed after it. The version pull request
consumes the major changeset, so the gate does not block it. The version script also writes the
release date into the changelog heading, `## 1.0.0 (2026-12-11)`, which the versioning page reads.

## Register new npm packages

Every new public package, including `relkit`, requires one authenticated
maintainer publication before npm can accept its trusted-publisher configuration.
Before merging it, build and validate its bootstrap archive with the repository's
release tooling. Choose a bootstrap version strictly lower than the upcoming
package version in the Changesets batch. A higher bootstrap version would prevent
the automated publisher from promoting the real release to `latest`.
Publish only the new package archives in dependency order with the `bootstrap`
tag, then configure the same trusted publisher used by the other packages:

```sh
npm publish path/to/new-package-0.1.0.tgz --access public --tag bootstrap
npm trust github @relkit/new-package --repository rel-kit/relkit \
  --file ci.yml --environment npm --allow-publish
```

Substitute the new package name and validated archive path. The account must have
write access and 2FA enabled; complete npm's browser authorization when prompted.
See [npm trusted publishing](https://docs.npmjs.com/cli/v11/commands/npm-trust/).
After the first automated release succeeds, deprecate the bootstrap version and
remove its `bootstrap` tag. Subsequent releases use the existing workflow,
including publishing the wrapper after its exact `@relkit/cli` dependency.
