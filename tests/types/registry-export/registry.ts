/** Stands in for the parts of a generated `context-registry.d.ts` of a project with an `export.ts`. */
type Descriptors = typeof import("./descriptors.js");
type HookModule = typeof import("./hooks.js");

declare global {
  namespace Relkit {
    interface EventRegistry {
      readonly moyasar_paid: Descriptors["paid"];
    }
    interface ApplicationContextRegistry {
      readonly props: import("relkit/services").ExportPropsOutput<HookModule["props"]>;
    }
    namespace Names {
      interface Functions {
        "moyasar.charge": Descriptors["charge"];
      }
      interface Hooks {
        "moyasar.getCustomer": HookModule["getCustomer"];
        "moyasar.receiptNote": HookModule["receiptNote"];
      }
    }
  }
}

export {};
