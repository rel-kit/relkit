---
"@relkit/cli": minor
"relkit": minor
---

`relkit dev`, `relkit check` and `relkit build` accept `--timings`, which prints how long each stage took to standard error after readiness or exit, with an `outside stages` line so the lines add up to the total; `--timings=json` prints the same as one JSON line. `relkit dev` lists the time each provider entry took to become ready, and a development server's readiness response carries those times; a production server's does not. Without the option, output is unchanged. [Time a command](https://relkit.dev/docs/operate/cli#timings)
