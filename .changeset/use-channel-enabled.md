---
"@relkit/client": minor
---

`useChannel` takes `enabled`, as `useRoute` does. While it is `false` the hook opens no subscription, and turning it off closes the one it has, so a component can wait for a value its `params` need. The state then goes back to `idle`, also when the user signs out.
