/** The order receipt email; its props are the input of the email `orders.receipt`. */
import { Button, Heading, Section, Text, type TemplateProps } from "relkit/emails";
import { EmailLayout } from "./components/email-layout.js";

export default function OrderReceipt(props: TemplateProps<"orders.receipt">) {
  return (
    <EmailLayout preview={`Order ${props.orderId} is confirmed`}>
      <Heading className="text-xl">Thanks, {props.customerName}</Heading>
      <Text>
        We received ${(props.totalCents / 100).toFixed(2)} for order {props.orderId}. The invoice is
        attached.
      </Text>
      <Section className="mt-6">
        <Button href={props.orderUrl} className="rounded-md bg-black px-4 py-3 text-white">
          View order
        </Button>
      </Section>
    </EmailLayout>
  );
}
