/**
 * Plans the email entry of `relkit add email --provider`: with no entry that serves email, it adds
 * `providers.email`, the adapter's package and its variables to the environment example; with one,
 * it changes nothing and says which entry is used; without the flag, it says emails go to the local
 * outbox. The values come from the one table in `email-providers.ts`.
 */

import { Effect } from "effect";
import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";
import { domainError } from "create-relkit/generator-errors";
import {
  emailProviderRow,
  emailProviderValues,
  unknownEmailProviderMessage,
} from "./email-providers.js";
import { PlanBuilder } from "./plan-builder.js";
import {
  addFactoryObjectMember,
  addSourceImport,
  readFactoryObject,
  staticPropertyName,
} from "./source-edit.js";

/** The key a new email entry gets. */
const ENTRY = "email";
/** The `defineApp` key that holds email entries. */
const STORE = "providers";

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
      `Emails use the existing entry ${STORE}.${used.name}${adapter}; the configuration is unchanged.`,
    );
  }
  if (row === undefined)
    return yield* builder.noteEffect(
      `No email entry: relkit dev and tests store emails in the local outbox and send nothing. To send, run relkit add email with --provider ${emailProviderValues().join("|")}.`,
    );
  if (builder.profiles.some((profile) => profile.name === ENTRY && profile.capability !== "email"))
    return yield* domainError(
      new AddScaffoldError(
        ADD_FAILURE_CODES.collision,
        `${STORE}.${ENTRY} exists and does not serve email; rename it, or add the email entry by hand.`,
      ),
    );
  yield* builder.dependencyEffect(row.package);
  yield* builder.updateEffect("relkit.config.ts", (source) =>
    addSourceImport(source, "relkit.config.ts", `import { ${row.factory} } from "${row.package}";`),
  );
  yield* builder.updateEffect("relkit.config.ts", (source) => {
    const factory = builder.discovery.appFactory;
    const present = hasStore(source, factory);
    return addFactoryObjectMember(
      source,
      "relkit.config.ts",
      [factory],
      present ? [STORE] : [],
      present ? ENTRY : STORE,
      present ? `${ENTRY}: ${row.factory}()` : `${STORE}: { ${ENTRY}: ${row.factory}() }`,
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
    `Emails use the new entry ${STORE}.${ENTRY} (${row.factory}) with relkit dev --send-emails and relkit start; set ${row.variables.join(", ")} first. Without the flag, relkit dev stores them in the local outbox.`,
  );
});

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
