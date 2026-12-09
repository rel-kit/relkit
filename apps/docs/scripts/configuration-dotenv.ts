/**
 * The dotenv section of the configuration file reference: which value wins when a variable is set
 * in the process environment and in a dotenv file, and which files each mode reads. The file
 * order comes from `packages/cli/src/commands/dev-environment-files.ts`.
 */
export const dotenvSection = `## Dotenv files [#dotenv-files]

The two kinds of command read the dotenv files with opposite precedence, on Bun and on Node.js:

| Command | A value in the process environment and in a dotenv file |
| --- | --- |
| \`relkit dev\` | The dotenv file wins over the exported variable |
| \`relkit db migrate\`, \`env\`, \`start\`, \`jobs\`, \`local\`, \`doctor\` | The process value wins; the files fill the gaps |

With \`DATABASE_PATH=./a.sqlite\` exported in your shell and \`DATABASE_PATH=./b.sqlite\` in \`.env\`, \`relkit dev\` serves \`./b.sqlite\` and \`relkit db migrate\` migrates \`./a.sqlite\`. Keep one source for a value to avoid migrating a different database than the one you serve. \`.env.example\` is an informational template; RelKit does not load it as runtime configuration. Keep its placeholder values separate from real credentials. Moving services leaves the root dotenv files in place.

The startup \`NODE_ENV\` selects \`.env.development\`, \`.env.production\` or \`.env.test\`, with development as the fallback for an absent or custom value. \`.env.local\` has higher precedence and is excluded in test mode. \`.env.<mode>.local\` has the highest file precedence.

During \`relkit dev\`, RelKit reloads active dotenv files for each candidate, including after a failed reload. Keys declared in those files are managed by the files: additions and edits replace startup values, and deleting a key removes its previous file-managed value. Other inherited environment values and explicit RelKit runtime settings remain in effect. Creating, deleting or atomically replacing an active dotenv file also triggers a reload. A rejected candidate leaves the previous valid version serving until the repair succeeds; neither ordinary nor prepared startup requires restarting the CLI after a dotenv repair.

The CLI's \`--environment\` selects the command's provider environment. It does not turn a custom application field named \`RELKIT_ENV\` into business configuration: RelKit owns that reserved runtime selector, and the application contract describes its own values.`;
