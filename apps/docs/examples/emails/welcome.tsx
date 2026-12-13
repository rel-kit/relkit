/** The template a welcome email renders, a React Email component. */
import { Html, Text } from "relkit/emails";

export default function Welcome(props: { readonly name: string }) {
  return (
    <Html>
      <Text>Hi {props.name}, thanks for signing up.</Text>
    </Html>
  );
}
