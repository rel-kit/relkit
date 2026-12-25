/**
 * Emails and PDFs of the commerce Inspector fixture: graph nodes, the action authorities behind
 * `email.render`, `email.send` and `pdf.render`, a local outbox with a handler's sends, and a
 * stubbed email entry whose variables a test sets or leaves missing.
 */
import type { Hono } from "../../packages/relkit/node_modules/hono";
import type {
  InspectorEmailActionService,
  InspectorOutboxEmail,
  InspectorPdfActionService,
} from "../../packages/relkit/src/inspector-api/index.ts";

const source = (file: string) => ({ file, line: 3, column: 1 });
const at = "2026-01-01T00:00:00.000Z";

export const templateNodes = [
  {
    kind: "email",
    id: "orders.receipt",
    domainId: "orders",
    source: source("src/services/orders/emails/order-receipt.email.ts"),
    input: {
      type: "object",
      required: ["orderId"],
      properties: {
        orderId: { type: "string" },
        total: { type: "number" },
        note: { anyOf: [{ type: "string" }, { type: "null" }] },
      },
    },
    examples: [
      { name: "paid", input: { orderId: "ord_100", total: 12, note: null } },
      { name: "refunded", input: { orderId: "ord_200", total: 0 } },
    ],
    template: "src/templates/emails/order-receipt.tsx",
    profile: "resend",
  },
  {
    kind: "email",
    id: "orders.shipped",
    domainId: "orders",
    source: source("src/services/orders/emails/order-shipped.email.ts"),
    input: { type: "object", properties: { orderId: { type: "string" } } },
    template: "src/templates/emails/order-shipped.tsx",
  },
  {
    kind: "pdf",
    id: "orders.invoice",
    domainId: "orders",
    source: source("src/services/orders/pdfs/invoice.pdf.ts"),
    input: {
      type: "object",
      required: ["orderId"],
      properties: {
        orderId: { type: "string" },
        theme: { type: "string", enum: ["light", "dark"] },
        note: { anyOf: [{ type: "string" }, { type: "null" }] },
      },
    },
    examples: [{ name: "paid", input: { orderId: "ord_100", theme: "light", note: null } }],
    template: "src/templates/pdfs/invoice.tsx",
    size: "a4",
  },
  {
    kind: "pdf",
    id: "orders.catalog",
    domainId: "orders",
    source: source("src/services/orders/pdfs/catalog.pdf.ts"),
    input: { type: "object", properties: { title: { type: "string" } } },
    examples: [{ name: "spring", input: { title: "Spring" } }],
    template: "src/templates/pdfs/catalog.tsx",
    size: "letter",
  },
] as const;

/** A handler's sends under `relkit dev`: one through an entry, one scheduled, one canceled. */
const handlerSends = (): InspectorOutboxEmail[] => [
  outboxEmail("outbox-1", "Receipt for ord_9", "sent", "resend"),
  {
    ...outboxEmail("outbox-2", "Receipt for ord_10", "scheduled", null),
    scheduledAt: "2030-01-01T09:00:00.000Z",
  },
  outboxEmail("outbox-3", "Receipt for ord_11", "canceled", null),
];

function outboxEmail(
  id: string,
  subject: string,
  status: InspectorOutboxEmail["status"],
  entry: string | null,
): InspectorOutboxEmail {
  return {
    id,
    email: "orders.receipt",
    entry,
    from: "Shop <shop@example.com>",
    to: ["customer@example.com"],
    subject,
    html: `<p>${subject}</p>`,
    text: subject,
    status,
    createdAt: at,
  };
}

/** The receipt's HTML: a dark-mode style to show the frame's colour scheme, and a script that must not run. */
function receiptHtml(orderId: string, total: number, version: number): string {
  return `<!doctype html><html><head><meta name="color-scheme" content="light dark"><style>body{background:#ffffff;color:#111111;font-family:sans-serif}@media (prefers-color-scheme: dark){body{background:#000000;color:#eeeeee}}</style></head><body><h1>Receipt for ${orderId}</h1><p>Total ${total}</p><p id="version">Template version ${version}</p><script>document.body.setAttribute("data-ran","yes");console.log("email-script-ran")</script></body></html>`;
}

/**
 * A minimal valid PDF with one text line per page.
 * @param pages - Page count.
 * @param size - Page size, which sets the MediaBox.
 * @param padding - Extra bytes in a comment, to pass the preview limit.
 */
function pdfBytes(pages: number, size: "a4" | "letter", label: string, padding = 0): Uint8Array {
  const box = size === "a4" ? "0 0 595 842" : "0 0 612 792";
  const kids = Array.from({ length: pages }, (_, index) => `${3 + index * 2} 0 R`).join(" ");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${pages} >>`,
  ];
  for (let index = 0; index < pages; index++) {
    const stream = `BT /F1 18 Tf 72 720 Td (${label} page ${index + 1}) Tj ET`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [${box}] /Contents ${4 + index * 2} 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
  }
  let body = `%PDF-1.4\n${padding > 0 ? `%${"x".repeat(padding)}\n` : ""}`;
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(body.length);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) body += `${String(offset).padStart(10, "0")} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(body);
}

export interface TemplateFixture {
  readonly emails: InspectorEmailActionService;
  readonly pdfs: InspectorPdfActionService;
  /** The template version, which a save raises. */
  readonly version: () => number;
  readonly reset: () => void;
  /** Adds the fixture's control routes; `save` raises the version and starts a new generation. */
  readonly install: (app: Hono, save: () => void) => void;
}

export function createTemplateFixture(): TemplateFixture {
  let version = 1;
  let entryVariablesSet = false;
  let outbox = handlerSends();
  let entrySends: unknown[] = [];
  let pdfRenders: unknown[] = [];
  const destination = () =>
    entryVariablesSet
      ? { destination: "entry" as const, entry: "resend", missing: [] }
      : { destination: "outbox" as const, entry: "resend", missing: ["RESEND_API_KEY"] };

  const emails: InspectorEmailActionService = {
    exists: (id) => id === "orders.receipt" || id === "orders.shipped",
    render: async ({ emailId, input }) => {
      const value = (input ?? {}) as { orderId?: string; total?: number };
      if (emailId === "orders.shipped")
        return { subject: "Shipped", from: null, html: "<p>Shipped</p>", text: "Shipped" };
      const html = receiptHtml(value.orderId ?? "", value.total ?? 0, version);
      return {
        subject: `Receipt for ${value.orderId}`,
        from: "Shop <shop@example.com>",
        html,
        text: `Receipt for ${value.orderId}`,
      };
    },
    destination: async () => destination(),
    send: async ({ emailId, input, to }) => {
      const target = destination();
      const value = (input ?? {}) as { orderId?: string };
      const id = `test-${outbox.length + 1}`;
      if (target.destination === "entry") entrySends = [...entrySends, { emailId, to, input }];
      outbox = [
        ...outbox,
        {
          ...outboxEmail(
            id,
            `Receipt for ${value.orderId}`,
            "sent",
            target.destination === "entry" ? "resend" : null,
          ),
          to: [to],
          createdAt: new Date(Date.parse(at) + outbox.length * 60_000).toISOString(),
          test: true,
        },
      ];
      return { id, ...target };
    },
    outbox: async () => ({ available: true, emails: outbox }),
  };

  const pdfs: InspectorPdfActionService = {
    exists: (id) => id === "orders.invoice" || id === "orders.catalog",
    render: async ({ pdfId, input, size }) => {
      pdfRenders = [...pdfRenders, { pdfId, input, size: size ?? null }];
      if (pdfId === "orders.catalog")
        return {
          bytes: pdfBytes(3, size ?? "letter", "Catalog", 1_100_000),
          filename: "catalog.pdf",
        };
      const value = (input ?? {}) as { orderId?: string; theme?: string };
      return {
        bytes: pdfBytes(
          2,
          size ?? "a4",
          `Invoice ${value.orderId} ${value.theme ?? ""} v${version}`,
        ),
        filename: `invoice-${value.orderId}.pdf`,
      };
    },
  };

  return {
    emails,
    pdfs,
    version: () => version,
    reset: () => {
      version = 1;
      entryVariablesSet = false;
      outbox = handlerSends();
      entrySends = [];
      pdfRenders = [];
    },
    install: (app, save) => {
      app.post("/__fixture__/emails/entry", async (context) => {
        entryVariablesSet = (await context.req.json<{ set?: boolean }>()).set === true;
        return context.json({ entryVariablesSet });
      });
      app.get("/__fixture__/emails/entry-sends", (context) => context.json({ sends: entrySends }));
      app.get("/__fixture__/pdfs/renders", (context) => context.json({ renders: pdfRenders }));
      app.post("/__fixture__/templates/save", (context) => {
        version += 1;
        save();
        return context.json({ version });
      });
    },
  };
}
