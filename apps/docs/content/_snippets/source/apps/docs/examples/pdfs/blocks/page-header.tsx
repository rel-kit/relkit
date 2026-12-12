/** A header any PDF template can import. A file in a subfolder is not a template. */
export function PageHeader(props: { readonly title: string }) {
  return (
    <div tw="flex flex-row items-center justify-between">
      {/* A path under src/templates/pdfs/, or a data: URL. */}
      <img src="images/logo.png" width={96} height={32} />
      {/* A family from a file under src/templates/pdfs/fonts/. */}
      <span style={{ fontFamily: "Lora" }} tw="text-2xl font-bold">
        {props.title}
      </span>
    </div>
  );
}
