# Gate report: start, check and build after the change

Measured on 2026-12-15 by the phase 8 gate, on the branch's commit b2a47315e plus the gate's own fixes (see
"Decided", 8.2), with the CLI and `relkit` built from that tree. Host: Apple M1 Pro, 10 cores, 16 GiB, macOS
15.8.2, Bun 1.3.10, shared with other sessions; each section names the load of its runs. These are stage
breakdowns on the host, not budget measurements: the budgets are judged in the reference container (task
8.3).

## Profile of task 1.4, repeated (task 8.4)

Same applications and method as task 1.4 (`evidence/profile.md`): `functions-10`, `functions-100` and
`functions-500` written by `scripts/dev-loop-benchmark/app-generator.ts` and linked to the branch's packages,
and a copy of `examples/commerce` with its local defaults (SQLite, migrated before the runs). Each command
ran with `--timings=json`, one at a time. "Full cache": one run fills the cache, then three runs with nothing
changed. "Three files changed": before each run, three handler files are rewritten (the first, middle and last
function of a generated app; three function modules of commerce get a comment line), so every run is a
whole-result miss. Three runs per case, one at 500 functions, as in task 1.4.

"Before" is the `--timings` total median of task 1.4 (no cache then; host load 8 to 14). "Total" is the
`--timings` total, from the CLI process's start to the report; "wall" is from spawn to the first correct
response (`relkit dev`) or to exit 0. A staged `relkit check` totals its last process only (Decided, 3.6),
so judge a check by its wall time. The stage tables give the top-level stages.

### `functions-10`

Load during the runs 8.5 to 9.5.

| Command                            | Before: total (1.4) | Full cache: total / wall | Three files changed: total / wall |
| ---------------------------------- | ------------------: | -----------------------: | --------------------------------: |
| `relkit dev` to the first response |                1815 |                454 / 537 |                       1193 / 1275 |
| `relkit check`                     |                1743 |                243 / 252 |                       1264 / 1274 |
| `relkit build`                     |                1415 |                231 / 239 |                       1087 / 1098 |

<details><summary>dev-full: top-level stages, median ms (runs 541, 535, 537 wall)</summary>

| Stage                             |  ms |
| --------------------------------- | --: |
| load the CLI                      | 143 |
| parse arguments                   |  13 |
| load the command                  |  69 |
| check generated auth files        |   1 |
| initial check                     |  26 |
| start the session                 | 173 |
| read ports from the configuration |   1 |
| total                             | 454 |

</details>

<details><summary>dev-changed: top-level stages, median ms (runs 1273, 1286, 1275 wall)</summary>

| Stage                             |   ms |
| --------------------------------- | ---: |
| load the CLI                      |  142 |
| parse arguments                   |   12 |
| load the command                  |   70 |
| check generated auth files        |    6 |
| initial check                     |  755 |
| read ports from the configuration |    1 |
| start the session                 |  179 |
| total                             | 1193 |

</details>

<details><summary>check-full: top-level stages, median ms (runs 252, 255, 252 wall)</summary>

| Stage                      |  ms |
| -------------------------- | --: |
| load the CLI               | 129 |
| parse arguments            |  11 |
| load the command           |  64 |
| check generated auth files |   0 |
| check                      |  30 |
| total                      | 243 |

</details>

<details><summary>check-changed: top-level stages, median ms (runs 1268, 1274, 1276 wall)</summary>

| Stage                                      |   ms |
| ------------------------------------------ | ---: |
| load the CLI                               |   15 |
| check: discover, evaluate, build the graph |  841 |
| check: type-check                          |  187 |
| parse arguments                            |   12 |
| load the command                           |   65 |
| check                                      |   23 |
| total                                      | 1264 |

</details>

<details><summary>build-full: top-level stages, median ms (runs 248, 239, 234 wall)</summary>

| Stage                       |  ms |
| --------------------------- | --: |
| load the CLI                | 125 |
| parse arguments             |  11 |
| load the command            |  65 |
| compare with the last build |  19 |
| total                       | 231 |

</details>

<details><summary>build-changed: top-level stages, median ms (runs 1101, 1098, 1079 wall)</summary>

| Stage                       |   ms |
| --------------------------- | ---: |
| load the CLI                |  124 |
| parse arguments             |   11 |
| load the command            |   66 |
| compare with the last build |    9 |
| check                       |  582 |
| generate the server         |  151 |
| type-check                  |  241 |
| write generated files       |    2 |
| activate the output         |    2 |
| record the build            |    5 |
| total                       | 1087 |

</details>

### `functions-100`

Load during the runs 6.5 to 6.9.

| Command                            | Before: total (1.4) | Full cache: total / wall | Three files changed: total / wall |
| ---------------------------------- | ------------------: | -----------------------: | --------------------------------: |
| `relkit dev` to the first response |                3255 |                583 / 660 |                       2100 / 2176 |
| `relkit check`                     |                2982 |                301 / 311 |                       2407 / 2421 |
| `relkit build`                     |                2638 |                287 / 295 |                       2383 / 2397 |

<details><summary>dev-full: top-level stages, median ms (runs 660, 654, 661 wall)</summary>

| Stage                      |  ms |
| -------------------------- | --: |
| load the CLI               | 140 |
| parse arguments            |  12 |
| load the command           |  67 |
| check generated auth files |   6 |
| initial check              |  60 |
| start the session          | 247 |
| total                      | 583 |

</details>

<details><summary>dev-changed: top-level stages, median ms (runs 2178, 2176, 2173 wall)</summary>

| Stage                             |   ms |
| --------------------------------- | ---: |
| load the CLI                      |  141 |
| parse arguments                   |   12 |
| load the command                  |   68 |
| check generated auth files        |    6 |
| initial check                     | 1566 |
| start the session                 |  257 |
| read ports from the configuration |    1 |
| total                             | 2100 |

</details>

<details><summary>check-full: top-level stages, median ms (runs 311, 316, 309 wall)</summary>

| Stage                      |  ms |
| -------------------------- | --: |
| load the CLI               | 130 |
| parse arguments            |  11 |
| load the command           |  66 |
| check generated auth files |   1 |
| check                      |  78 |
| total                      | 301 |

</details>

<details><summary>check-changed: top-level stages, median ms (runs 2421, 2364, 2641 wall)</summary>

| Stage                                      |   ms |
| ------------------------------------------ | ---: |
| load the CLI                               |   18 |
| check: discover, evaluate, build the graph | 1828 |
| check: type-check                          |  295 |
| parse arguments                            |   11 |
| load the command                           |   66 |
| check                                      |   62 |
| total                                      | 2407 |

</details>

<details><summary>build-full: top-level stages, median ms (runs 295, 294, 302 wall)</summary>

| Stage                       |  ms |
| --------------------------- | --: |
| load the CLI                | 128 |
| parse arguments             |  12 |
| load the command            |  65 |
| compare with the last build |  58 |
| total                       | 287 |

</details>

<details><summary>build-changed: top-level stages, median ms (runs 2397, 2580, 2388 wall)</summary>

| Stage                       |   ms |
| --------------------------- | ---: |
| load the CLI                |  129 |
| parse arguments             |   12 |
| load the command            |   67 |
| compare with the last build |   32 |
| check                       | 1593 |
| generate the server         |  317 |
| type-check                  |  431 |
| write generated files       |    3 |
| activate the output         |    2 |
| record the build            |    4 |
| total                       | 2383 |

</details>

### `functions-500` (one run per case)

Load during the runs 6.3 to 7.0.

| Command                            | Before: total (1.4) | Full cache: total / wall | Three files changed: total / wall |
| ---------------------------------- | ------------------: | -----------------------: | --------------------------------: |
| `relkit dev` to the first response |                7260 |              1114 / 1195 |                       5837 / 5905 |
| `relkit check`                     |                7844 |                534 / 546 |                       7091 / 7120 |
| `relkit build`                     |                7948 |                476 / 486 |                       7039 / 7053 |

<details><summary>dev-full: top-level stages, median ms (runs 1195 wall)</summary>

| Stage                      |   ms |
| -------------------------- | ---: |
| load the CLI               |  144 |
| parse arguments            |   13 |
| load the command           |   67 |
| check generated auth files |    7 |
| initial check              |  187 |
| start the session          |  554 |
| total                      | 1114 |

</details>

<details><summary>dev-changed: top-level stages, median ms (runs 5905 wall)</summary>

| Stage                      |   ms |
| -------------------------- | ---: |
| load the CLI               |  140 |
| parse arguments            |   13 |
| load the command           |   68 |
| check generated auth files |    6 |
| initial check              | 4909 |
| start the session          |  555 |
| total                      | 5837 |

</details>

<details><summary>check-full: top-level stages, median ms (runs 546 wall)</summary>

| Stage                      |  ms |
| -------------------------- | --: |
| load the CLI               | 141 |
| parse arguments            |  12 |
| load the command           |  66 |
| check generated auth files |   1 |
| check                      | 272 |
| total                      | 534 |

</details>

<details><summary>check-changed: top-level stages, median ms (runs 7120 wall)</summary>

| Stage                                      |   ms |
| ------------------------------------------ | ---: |
| load the CLI                               |   33 |
| check: discover, evaluate, build the graph | 5825 |
| check: type-check                          |  789 |
| parse arguments                            |   11 |
| load the command                           |   72 |
| check                                      |  201 |
| total                                      | 7091 |

</details>

<details><summary>build-full: top-level stages, median ms (runs 486 wall)</summary>

| Stage                       |  ms |
| --------------------------- | --: |
| load the CLI                | 127 |
| parse arguments             |  11 |
| load the command            |  65 |
| compare with the last build | 218 |
| total                       | 476 |

</details>

<details><summary>build-changed: top-level stages, median ms (runs 7053 wall)</summary>

| Stage                       |   ms |
| --------------------------- | ---: |
| load the CLI                |  125 |
| parse arguments             |   12 |
| load the command            |   66 |
| compare with the last build |   90 |
| check                       | 5118 |
| generate the server         |  563 |
| type-check                  | 1148 |
| write generated files       |    4 |
| activate the output         |    2 |
| record the build            |   11 |
| total                       | 7039 |

</details>

### `commerce`

Load during the runs 5.5 to 6.1.

| Command                            | Before: total (1.4) | Full cache: total / wall | Three files changed: total / wall |
| ---------------------------------- | ------------------: | -----------------------: | --------------------------------: |
| `relkit dev` to the first response |               13149 |              1368 / 1457 |                       2909 / 2993 |
| `relkit check`                     |                4991 |                446 / 456 |                       2709 / 2721 |
| `relkit build`                     |                3601 |                257 / 265 |                       2409 / 2421 |

<details><summary>dev-full: top-level stages, median ms (runs 1457, 1458, 1453 wall)</summary>

| Stage                      |   ms |
| -------------------------- | ---: |
| load the CLI               |  140 |
| parse arguments            |   11 |
| load the command           |   68 |
| check generated auth files |  188 |
| initial check              |   58 |
| read .env files            |   55 |
| start the session          |  859 |
| total                      | 1368 |

</details>

<details><summary>dev-changed: top-level stages, median ms (runs 3004, 2986, 2993 wall)</summary>

| Stage                      |   ms |
| -------------------------- | ---: |
| load the CLI               |  141 |
| parse arguments            |   12 |
| load the command           |   67 |
| check generated auth files |  189 |
| initial check              | 1576 |
| start the session          |  870 |
| total                      | 2909 |

</details>

<details><summary>check-full: top-level stages, median ms (runs 456, 457, 451 wall)</summary>

| Stage                      |  ms |
| -------------------------- | --: |
| load the CLI               | 131 |
| parse arguments            |  12 |
| load the command           |  65 |
| check generated auth files | 174 |
| check                      |  55 |
| total                      | 446 |

</details>

<details><summary>check-changed: top-level stages, median ms (runs 2787, 2721, 2692 wall)</summary>

| Stage                                      |   ms |
| ------------------------------------------ | ---: |
| load the CLI                               |   17 |
| check: discover, evaluate, build the graph | 1911 |
| check: type-check                          |  539 |
| parse arguments                            |   11 |
| load the command                           |   70 |
| check                                      |   33 |
| total                                      | 2709 |

</details>

<details><summary>build-full: top-level stages, median ms (runs 268, 265, 264 wall)</summary>

| Stage                       |  ms |
| --------------------------- | --: |
| load the CLI                | 124 |
| parse arguments             |  12 |
| load the command            |  67 |
| compare with the last build |  44 |
| total                       | 257 |

</details>

<details><summary>build-changed: top-level stages, median ms (runs 2483, 2417, 2421 wall)</summary>

| Stage                       |   ms |
| --------------------------- | ---: |
| load the CLI                |  127 |
| parse arguments             |   12 |
| load the command            |   65 |
| compare with the last build |   27 |
| check                       | 1430 |
| generate the server         |  301 |
| type-check                  |  671 |
| write generated files       |    1 |
| activate the output         |    3 |
| record the build            |    6 |
| total                       | 2409 |

</details>

## Project from a packed build (task 8.5)

A project created outside the repository from packed builds of `relkit`, `@relkit/cli`, `@relkit/client`,
`@relkit/testing` and `create-relkit` (the tree measured above), with the other dependencies from the npm
registry. Load 6 to 7.

```sh
# in each of packages/relkit, packages/cli, packages/client, packages/testing, packages/create-relkit
bun pm pack --destination <packs>
# a tool directory whose package.json depends on create-relkit and overrides relkit with the packs
bun install
bun <tool>/node_modules/create-relkit/dist/bin.js app --template minimal --no-install --no-git
# app/package.json: relkit, @relkit/cli, @relkit/testing, @relkit/client and create-relkit point at the packs
cd app && bun install
bun node_modules/@relkit/cli/dist/bin.js dev --timings=json    # until GET /hello?name=RelKit answers; twice
bun node_modules/@relkit/cli/dist/bin.js build --timings=json  # twice
# change three files: the greeting in src/services/hello/functions/hello.function.ts, and a comment line
# in src/services/hello/service.ts and src/routes/hello/route.ts
bun node_modules/@relkit/cli/dist/bin.js dev --timings=json    # until the new greeting answers; twice
bun node_modules/@relkit/cli/dist/bin.js build --timings=json  # twice
```

The project was not prepared (`--no-install` skips `relkit dev --prepare`), so start 1 fills the cache and
build 1 is a full build. Starts 2 and 4 reuse the cache; builds 2 and 4 print "Build is up to date".

| Stage                             | start 1 | start 2 | start 3 (three files changed) | start 4 |
| --------------------------------- | ------: | ------: | ----------------------------: | ------: |
| load the CLI                      |     148 |     148 |                           141 |     144 |
| parse arguments                   |      13 |      14 |                            13 |      12 |
| load the command                  |      67 |      65 |                            67 |      67 |
| check generated auth files        |       6 |       7 |                             2 |       6 |
| initial check                     |     665 |      27 |                           638 |      29 |
| read ports from the configuration |       1 |       1 |                             0 |       1 |
| start the session                 |     511 |     128 |                           134 |     127 |
| total (`--timings`)               |    1427 |     411 |                          1016 |     407 |
| wall, spawn to response or exit   |    1504 |     497 |                          1090 |     493 |

| Stage                           | build 1 | build 2 | build 3 (three files changed) | build 4 |
| ------------------------------- | ------: | ------: | ----------------------------: | ------: |
| load the CLI                    |     126 |     128 |                           126 |     131 |
| parse arguments                 |      11 |      10 |                            12 |      12 |
| load the command                |      66 |      66 |                            65 |      65 |
| compare with the last build     |       0 |      16 |                             6 |      15 |
| check                           |     450 |       — |                           437 |       — |
| generate the server             |     127 |       — |                           128 |       — |
| type-check                      |    1429 |       — |                          1284 |       — |
| write generated files           |       1 |       — |                             1 |       — |
| activate the output             |       1 |       — |                             1 |       — |
| record the build                |       4 |       — |                             4 |       — |
| total (`--timings`)             |    2108 |     227 |                          1958 |     231 |
| wall, spawn to response or exit |    2120 |     235 |                          1969 |     244 |
