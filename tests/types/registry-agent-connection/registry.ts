/** Stands in for the generated `context-registry.d.ts` of an application whose `providers.ai`
 * holds `smart` and `fast` and whose `providers.email` holds `transactional`. */
declare global {
  namespace Relkit {
    interface ApplicationConnections {
      readonly model: "smart" | "fast";
      readonly email: "transactional";
      readonly "agent-state": "agents";
    }
  }
}

export {};
