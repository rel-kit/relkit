import { PageNumber, TotalPages, type TemplateProps } from "relkit/pdfs";

export default function Invoice({ name, lines }: TemplateProps<"billing.invoice">) {
  return (
    <div tw="flex flex-col p-10">
      <span style={{ fontFamily: "Inter Display" }}>Invoice for {name}</span>
      <img src="images/dot.png" width={20} height={20} />
      {Array.from({ length: lines }, (_, index) => (
        <div key={index} tw="h-10">
          Line {index + 1}
        </div>
      ))}
    </div>
  );
}

export function Footer({ name }: TemplateProps<"billing.invoice">) {
  return (
    <span tw="text-xs">
      {name} page <PageNumber /> of <TotalPages />
    </span>
  );
}
