/**
 * Plans the email entry of `relkit add email --provider`: with no entry that serves email, it adds
 * `providers.email.default`, the adapter's package and its variables to the environment example;
 * with one, it changes nothing and says which entry is used; without the flag, it says emails go to
 * the local outbox. The entry is written in the category form (design D24): an earlier flat
 * `providers` map is first moved into categories by the rule `provider-categories`, and one it
 * cannot move stops the scaffold. The entry `default` reads the adapter's plain variable names,
 * which the environment example lists. The values come from the one table in `email-providers.ts`.
 */

import { Effect } from "effect";
import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";
import { domainError } from "create-relkit/generator-errors";
import {
  emailProviderRow,
  emailProviderValues,
  unknownEmailProviderMessage,
} from "./email-providers.js";
import { providerCategoriesRule } from "../migration/code-rules/provider-categories.js";
import { PlanBuilder } from "./plan-builder.js";
import {
  addFactoryObjectMember,
  addSourceImport,
  readFactoryObject,
  staticPropertyName,
} from "./source-edit.js";

/** The key a new email entry gets: `default` reads the adapter's plain variable names. */
const ENTRY = "default";
/** The `defineApp` key that holds email entries. */
const STORE = "providers";
/** The category of `providers` that holds email entries. */
const CATEGORY = "email";

/**
 * Plans the entry, or the line that explains why there is none.
 * @param builder - Per-request planning owner.
 * @param provider - The `--provider` value, if any.
 * @returns Completion after the edits or the line are planned.
 */
export const planEmailProviderEffect = Effect.fn("Scaffold.emailProvider")(function* (
  builder: PlanBuilder,
  provider: string | undefined,
) {
  const row = provider === undefined ? undefined : emailProviderRow(provider);
  if (provider !== undefined && row === undefined)
    return yield* domainError(
      new AddScaffoldError(ADD_FAILURE_CODES.usage, unknownEmailProviderMessage(provider)),
    );
  const entries = builder.profiles.filter((profile) => profile.capability === "email");
  const used = entries.find((entry) => entry.isDefault) ?? entries[0];
  if (used !== undefined) {
    const adapter = used.adapter === undefined ? "" : ` (${used.adapter})`;
    return yield* builder.noteEffect(
      `Emails use the existing email entry ${used.name}${adapter}; the configuration is unchanged.`,
    );
  }
  if (row === undefined)
    return yield* builder.noteEffect(
      `No email entry: relkit dev and tests store emails in the local outbox and send nothing. To send, run relkit add email with --provider ${emailProviderValues().join("|")}.`,
    );
  yield* builder.dependencyEffect(row.package);
  yield* builder.updateEffect("relkit.config.ts", (source) =>
    addSourceImport(source, "relkit.config.ts", `import { ${row.factory} } from "${row.package}";`),
  );
  yield* builder.updateEffect("relkit.config.ts", (source) => {
    const factory = builder.discovery.appFactory;
    if (!hasStore(source, factory))
      return addFactoryObjectMember(
        source,
        "relkit.config.ts",
        [factory],
        [],
        STORE,
        `${STORE}: { ${CATEGORY}: { ${ENTRY}: ${row.factory}() } }`,
      );
    return addFactoryObjectMember(
      categoryForm(source),
      "relkit.config.ts",
      [factory],
      [STORE, CATEGORY],
      ENTRY,
      `${ENTRY}: ${row.factory}()`,
    );
  });
  for (const variable of row.variables) yield* builder.envExampleEffect(variable, "");
  yield* builder.registerProfileEffect({
    capability: "email",
    name: ENTRY,
    adapter: row.factory,
    isDefault: true,
  });
  yield* builder.noteEffect(
    `Emails use the new entry ${STORE}.${CATEGORY}.${ENTRY} (${row.factory}) with relkit dev --send-emails and relkit start; set ${row.variables.join(", ")} first. Without the flag, relkit dev stores them in the local outbox.`,
  );
});

/**
 * Moves an earlier flat `providers` map into categories, as `relkit migrate` would.
 * @param source - `relkit.config.ts` text.
 * @returns The text with `providers` in the category form.
 * @throws AddScaffoldError when an entry's category cannot be told.
 */
function categoryForm(source: string): string {
  const result = providerCategoriesRule.apply(
    { path: "relkit.config.ts", text: source },
    { sources: new Map(), root: "", rootExports: new Set(), version: "" },
  );
  const [finding] = result.findings;
  if (finding !== undefined)
    throw new AddScaffoldError(
      ADD_FAILURE_CODES.unsupportedSourceShape,
      `relkit.config.ts: ${finding.message} Then run relkit add email again.`,
    );
  return result.text;
}

/**
 * Checks whether the app object has a `providers` key.
 * @param source - `relkit.config.ts` text.
 * @param factory - The app factory name.
 * @returns Whether the key is present.
 */
function hasStore(source: string, factory: string): boolean {
  try {
    const object = readFactoryObject(source, "relkit.config.ts", [factory]);
    return object.properties.some((property) => staticPropertyName(property.name) === STORE);
  } catch {
    return false;
  }
}
