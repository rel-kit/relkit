---
"@relkit/cli": patch
"create-relkit": patch
---

Fixed: `relkit add service pub_settings` passes its check, as does every other name with more than one word and a folder such as `src/services/pub-settings` written by hand. Members are named `pubSettings.<word>`, and hyphenated IDs an application already stores stay as they are. [Names and IDs](https://relkit.dev/docs/build/services/naming-and-discovery#names-and-ids) The app skill in new projects says so too.
