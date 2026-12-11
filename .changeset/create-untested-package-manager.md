---
"create-relkit": patch
---

Fixed: `RELKIT_CREATE_UNTESTED` counts a combination as tested only for the kind of project CI measured, a Bun project created on Bun or an npm project created on Node, so `bunx create-relkit --package-manager npm`, `npx create-relkit --package-manager bun` and pnpm projects now warn, and the message names the project, for example "for an npm project created on Bun 1.3".
