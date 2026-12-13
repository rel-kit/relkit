/** PDF templates of the client tests, each a module as the manifest's loader returns it. */
import { PageNumber, TotalPages } from "../../../src/pdfs/components.ts";

export interface InvoiceProps {
  readonly orderId: string;
  readonly lines: readonly string[];
  readonly theme: "light" | "dark";
}

/** Fills as many pages as it has lines; a line is tall enough that 30 of them take two pages. */
function Invoice(props: InvoiceProps) {
  return (
    <main tw={props.theme === "dark" ? "bg-zinc-950 text-zinc-50" : "bg-white text-zinc-900"}>
      <h1 tw="text-2xl font-bold">Invoice {props.orderId}</h1>
      <p>Theme {props.theme}</p>
      {props.lines.map((line) => (
        <p key={line} tw="h-10">
          {line}
        </p>
      ))}
    </main>
  );
}

/** Repeats on every page; one element keeps the spaces around the counters. */
function Footer(props: InvoiceProps) {
  return (
    <div tw="w-full text-center text-xs">
      <span>
        {props.orderId} page <PageNumber /> of <TotalPages />
      </span>
    </div>
  );
}

export const withFooter = async () => ({ default: Invoice, Footer });
export const withoutFooter = async () => ({ default: Invoice });

/** Loads a module whose default export renders `body`. */
export const page = (body: () => unknown) => async () => ({ default: body });
