import { healthSchema } from "@packpass/shared";
import { useEffect, useState } from "react";

const messages = {
  checking: "Checking the API...",
  ok: "The API is running.",
  down: "The API is not answering.",
};

/** Temporary page that proves the web app can reach the API. */
export function App() {
  const [status, setStatus] = useState<keyof typeof messages>("checking");

  useEffect(() => {
    fetch("/api/health")
      .then(async (response) => healthSchema.parse(await response.json()))
      .then(() => setStatus("ok"))
      .catch(() => setStatus("down"));
  }, []);

  return (
    <main>
      <h1>PackPass</h1>
      <p role="status">{messages[status]}</p>
    </main>
  );
}
