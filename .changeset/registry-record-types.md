---
"@relkit/cli": patch
---

The generated client registry keeps the value type of a record, an object without named properties: a schema of any library whose JSON Schema has `additionalProperties: { "type": "string" }` is `Record<string, string>`, no longer `Record<string, unknown>`. An array of choices or of nullable values is `readonly ("a" | "b")[]`; before, the missing parentheses made the generated type wrong. A call that passes a value the route refuses can now fail the type check. Run `relkit check` to generate the registry again.
