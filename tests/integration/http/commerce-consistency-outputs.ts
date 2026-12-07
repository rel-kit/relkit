/** Builds the registration plan from the same native graph; it acquires no resources. */
import { createRegistrationPlan, type ApplicationGraph } from "relkit/graph";

/** Constructs the registration consumer from one graph without invoking a provider.
 * @param graph - Native validated and identity-stabilized compiler output.
 * @returns The registration plan for exact assertions. */
export function commerceConsumerOutputs(graph: ApplicationGraph) {
  return { registration: createRegistrationPlan(graph, { projectRoot: "/fixture" }) };
}
