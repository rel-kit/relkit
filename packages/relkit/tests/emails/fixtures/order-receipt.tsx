/** A template as an application writes it: components from `relkit/emails`, Tailwind classes. */
import {
  Body,
  Button,
  Container,
  Heading,
  Html,
  Tailwind,
  Text,
} from "../../../src/emails/index.ts";

/** Renders the receipt of one order. */
export default function OrderReceipt(props: { readonly orderId: string; readonly total: number }) {
  return (
    <Html>
      <Tailwind>
        <Body className="bg-white">
          <Container>
            <Heading className="text-2xl font-bold">Receipt {props.orderId}</Heading>
            <Text>Total: {props.total}</Text>
            <Button className="bg-black text-white px-4" href="https://example.com/orders">
              View order
            </Button>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
