import { ButtonLink } from "../components/Button.tsx";
import { Message } from "../components/Message.tsx";
import { Page } from "../components/Page.tsx";

export function NotFoundPage() {
  return (
    <Page>
      <title>Page not found | PackPass</title>
      <Message
        as="h1"
        title="This page does not exist"
        text="The link may be old, or the address may have a typo."
        action={<ButtonLink to="/">Go to the home page</ButtonLink>}
      />
    </Page>
  );
}
