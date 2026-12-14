/**
 * Words TypeScript reserves, which cannot be a descriptor's export or its word, and `eval` and
 * `arguments`, which strict mode forbids as a binding name.
 */
export const RESERVED_WORDS: ReadonlySet<string> = new Set([
  ...["break", "case", "catch", "class", "const", "continue", "debugger", "default", "delete"],
  ...["do", "else", "enum", "export", "extends", "false", "finally", "for", "function", "if"],
  ...["import", "in", "instanceof", "new", "null", "return", "super", "switch", "this", "throw"],
  ...["true", "try", "typeof", "var", "void", "while", "with", "yield", "let", "static"],
  ...["implements", "interface", "package", "private", "protected", "public", "await"],
  ...["eval", "arguments"],
]);
