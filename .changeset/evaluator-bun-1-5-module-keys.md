---
"@relkit/cli": patch
---

Fixed: on Bun 1.5, `relkit check`, `relkit dev` and `relkit build` loaded a descriptor file twice when another descriptor file imports it, such as an agent whose `instructions` is an imported prompt. The generated server then stopped at start with `RELKIT_DESCRIPTOR_IDENTITY_CONFLICT`, "Descriptor identity is already bound". Bun 1.4 and Node were not affected.
