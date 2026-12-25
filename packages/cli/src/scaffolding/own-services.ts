/** The services an artifact can go into without being named: the application's own. */

import type { DiscoveredService, ProjectDiscovery } from "./project-discovery-types.js";

/**
 * Lists the generic services the application wrote. A mounted one, such as an import or the
 * notifications service, holds its export's members, so no command offers it or picks it alone.
 * @param discovery - Declaration-only project facts.
 * @returns The services, in discovery order.
 */
export function ownServices(discovery: ProjectDiscovery): readonly DiscoveredService[] {
  return discovery.services.filter(
    (service) => service.capability === "generic" && service.mounted !== true,
  );
}
