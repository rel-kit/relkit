declare global {
  namespace Relkit {
    interface EventRegistry {
    readonly "payments.failed": typeof import("../../src/services/payments/service.js")["event:failed"];
    readonly "payments.paid": typeof import("../../src/services/payments/service.js")["event:paid"];
    }
  }
}

export {};
