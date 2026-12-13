/** The invoice template: its props are the input of the PDF `orders.invoice`. */
import { PageNumber, TotalPages, type TemplateProps } from "relkit/pdfs";
// #region block-import
import { PageHeader } from "./blocks/page-header.js";
// #endregion block-import

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export default function Invoice(props: TemplateProps<"orders.invoice">) {
  const colors = props.theme === "dark" ? "bg-neutral-900 text-white" : "bg-white text-black";
  return (
    <div tw={`flex flex-col p-12 ${colors}`}>
      <PageHeader title={`Invoice ${props.orderId}`} />
      <span tw="mt-2">Billed to {props.customerName}</span>
      {props.lines.map((line) => (
        <div key={line.description} tw="flex flex-row justify-between py-2">
          <span>{`${line.quantity} x ${line.description}`}</span>
          <span>{money(line.quantity * line.unitPriceCents)}</span>
        </div>
      ))}
    </div>
  );
}

// Repeats on every page with the same props. Keep its text in one element:
// a flex row drops the spaces between pieces.
export function Footer(props: TemplateProps<"orders.invoice">) {
  return (
    <span tw="text-xs">
      Invoice {props.orderId}, page <PageNumber /> of <TotalPages />
    </span>
  );
}
