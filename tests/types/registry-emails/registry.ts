/** Stands in for the generated `context-registry.d.ts` of an application with emails and PDFs. */
import type { ApplicationConnectionsOf } from "relkit/config";
import type { EmailEntriesOf } from "relkit/emails/provider";

type App = typeof import("./app.js").default;

declare global {
  namespace Relkit {
    interface ApplicationConnections extends ApplicationConnectionsOf<App> {}
    interface EmailEntries extends EmailEntriesOf<App> {}
    interface EmailTemplates {
      "order-receipt": true;
    }
    interface PdfTemplates {
      invoice: true;
    }
    interface Emails {
      "orders.receipt": typeof import("./descriptors.js").receipt;
    }
    interface Pdfs {
      "orders.invoice": typeof import("./descriptors.js").invoice;
    }
  }
}

export {};
