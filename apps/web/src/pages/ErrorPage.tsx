import { Button } from "../components/Button.tsx";
import { Message } from "../components/Message.tsx";
import { Page } from "../components/Page.tsx";

/** Shown when a page breaks. */
export function ErrorPage() {
  return (
    <Page>
      <title>Something went wrong | PackPass</title>
      <Message
        as="h1"
        alert
        title="Something went wrong"
        text="This page could not be shown. Refreshing usually fixes it."
        action={<Button onClick={() => window.location.reload()}>Refresh the page</Button>}
      />
    </Page>
  );
}
