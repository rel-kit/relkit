---
"@relkit/cli": patch
"create-relkit": patch
---

Fixed: when `relkit add` fails its project check, the terminal shows the failure in labelled parts (`Cause`, `Where`, `Fix`, `Docs`), wrapped at the terminal width, under one headline that names what you typed and says nothing was changed. Errors only in files the command generated are reported as a likely bug in RelKit, with one next step that links where to report it, in place of "fix the errors in your project". `RELKIT_ID_INVALID` shows the ID it found beside the one it expected. `--json` output keeps its `code` and `message` fields.
