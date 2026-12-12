/** The order receipt template: its props are the input of the email `orders.receipt`. */
// #region template
import { Heading, Text, type TemplateProps } from "relkit/emails";
import { EmailLayout } from "./components/email-layout.js";

export default function OrderReceipt(props: TemplateProps<"orders.receipt">) {
  return (
    <EmailLayout preview={`Order ${props.orderId} is confirmed`}>
      <Heading className="text-xl">Thanks, {props.customerName}</Heading>
      <Text>
        We received ${(props.totalCents / 100).toFixed(2)} for order {props.orderId}.
      </Text>
    </EmailLayout>
  );
}
// #endregion template
