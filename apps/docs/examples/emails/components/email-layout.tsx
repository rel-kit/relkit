/** A layout every email shares. A file in a subfolder is an ordinary import, not a template. */
import { Body, Container, Head, Html, Preview, Tailwind } from "relkit/emails";
import type { ReactNode } from "react";

export function EmailLayout(props: { preview: string; children: ReactNode }) {
  return (
    <Html lang="en">
      <Head />
      <Tailwind>
        <Body className="bg-white font-sans">
          <Preview>{props.preview}</Preview>
          <Container className="mx-auto max-w-[560px] p-6">{props.children}</Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
