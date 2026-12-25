/** Asks for the push adapter of `relkit add notification` when the application has none (Labs). */

import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { scaffoldErrors } from "create-relkit/generator-errors";
import type { AddResolutionState } from "./add-resolution-state.js";
import type { ProjectDiscovery } from "./project-discovery-types.js";
import { NO_PUSH_PROVIDER, pushProviderChoices } from "./push-providers.js";

/**
 * Asks which adapter pushes the notification. An application that has a push entry is not asked,
 * and a headless run takes `--provider`.
 * @param state - Invocation-owned state.
 * @param discovery - Declaration-only project facts.
 * @returns Completion after the answer is recorded as a flag.
 * @example yield* notificationOptionsEffect(state, facts);
 * @experimental Notifications are Labs and can change in any release.
 */
export const notificationOptionsEffect = Effect.fn("AddResolution.notificationOptions")(
  function* (state: AddResolutionState, discovery: ProjectDiscovery) {
    if (state.parsed.kind !== "notification" || !state.interactive || state.has("provider")) return;
    if (discovery.profiles.some((profile) => profile.capability === "push")) return;

    const value = yield* state.selectEffect(
      "Which push adapter also sends it to devices?",
      pushProviderChoices(),
      NO_PUSH_PROVIDER,
    );
    if (value && value !== NO_PUSH_PROVIDER) yield* state.optionEffect("provider", value);
  },
  (effect) =>
    observeExecution("generator", "add.resolve.notificationOptions", scaffoldErrors(effect)),
);
