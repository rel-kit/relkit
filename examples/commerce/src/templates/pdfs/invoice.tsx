/** The order invoice; its props are the input of the PDF `orders.invoice`. */
import { PageNumber, TotalPages, type TemplateProps } from "relkit/pdfs";

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export default function Invoice(props: TemplateProps<"orders.invoice">) {
  const colors = props.theme === "dark" ? "bg-neutral-900 text-white" : "bg-white text-black";
  const total = props.lines.reduce((sum, line) => sum + line.quantity * line.unitPriceCents, 0);
  return (
    <div tw={`flex flex-col p-12 ${colors}`}>
      <span tw="text-2xl font-bold">Invoice {props.orderId}</span>
      <span tw="mt-2">Billed to {props.customerName}</span>
      <div tw="mt-8 flex flex-col">
        {props.lines.map((line) => (
          <div key={line.description} tw="flex flex-row justify-between py-2">
            <span>{`${line.quantity} x ${line.description}`}</span>
            <span>{money(line.quantity * line.unitPriceCents)}</span>
          </div>
        ))}
      </div>
      <div tw="mt-4 flex flex-row justify-between font-bold">
        <span>Total</span>
        <span>{money(total)}</span>
      </div>
    </div>
  );
}

// Footer text sits in one element: a flex row drops the spaces between pieces.
export function Footer(props: TemplateProps<"orders.invoice">) {
  return (
    <span tw="text-xs">
      Invoice {props.orderId}, page <PageNumber /> of <TotalPages />
    </span>
  );
}
