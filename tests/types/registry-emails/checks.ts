/** Template props by id, template names and email entries read from the registry. */
import { defineEmail, type TemplateFor, type TemplateProps } from "relkit/emails";
import type { EmailEntry } from "relkit/emails/provider";
import {
  definePdf,
  type TemplateFor as PdfTemplateFor,
  type TemplateProps as PdfTemplateProps,
} from "relkit/pdfs";
import { z } from "zod";
import "./registry.js";

const input = z.object({ name: z.string() });

// `TemplateProps<"<id>">` is the email's validated input.
const props: TemplateProps<"orders.receipt"> = { customerName: "Ada", orderId: "ord_1" };
const sameProps: { customerName: string; orderId: string } = props;
void sameProps;
// @ts-expect-error an id no email has is one error, on the id
type Unknown = TemplateProps<"orders.reciept">;

// A PDF's props are its validated input: the default makes `theme` present.
const pdfProps: PdfTemplateProps<"orders.invoice"> = { orderId: "ord_1", theme: "light" };
void pdfProps;
// @ts-expect-error an email id is not a PDF id
type WrongKind = PdfTemplateProps<"orders.receipt">;

// A template that reads only fields of the input satisfies `TemplateFor`.
function OrderReceipt(value: TemplateProps<"orders.receipt">) {
  return value.customerName;
}
null! as typeof OrderReceipt satisfies TemplateFor<"orders.receipt">;
// A template that requires a field the input lacks does not.
function Coupon(value: { customerName: string; coupon: string }) {
  return value.coupon;
}
// @ts-expect-error the template requires `coupon`, which the input lacks
null! as typeof Coupon satisfies TemplateFor<"orders.receipt">;
function Invoice(value: PdfTemplateProps<"orders.invoice">) {
  return value.theme;
}
null! as typeof Invoice satisfies PdfTemplateFor<"orders.invoice">;

// `connection` takes only the entries that serve email.
defineEmail({ id: "a.one", input, subject: "One", connection: "transactional" });
// @ts-expect-error the job service does not send email
defineEmail({ id: "a.two", input, subject: "Two", connection: "default" });
// @ts-expect-error the registry names the templates
defineEmail({ id: "a.three", input, subject: "Three", template: "order-reciept" });
definePdf({ id: "a.four", input, size: "a4", filename: "four.pdf", template: "invoice" });

// The registry carries each email entry's adapter and literal capabilities.
type Entries = Relkit.EmailEntries;
const fullEntry: EmailEntry<"full-mail"> = null! as Entries["email"];
const scheduled: true = null! as Entries["email"]["capabilities"]["schedule"];
const max: 100 = null! as Entries["email"]["capabilities"]["batch"]["max"];
const plainEntry: EmailEntry<"plain-mail", {}, { readonly configurationSet?: string }> =
  null! as Entries["transactional"];
// @ts-expect-error the plain adapter declares no `cancel`
const cancel: true = null! as Entries["transactional"]["capabilities"]["cancel"];
// @ts-expect-error the job service is not an email entry
type NotEmail = Entries["default"];
void [fullEntry, scheduled, max, plainEntry, cancel];
