import { healthSchema, venueListSchema, type Venue } from "@packpass/shared";
import { Button } from "../components/Button.tsx";
import { Message } from "../components/Message.tsx";
import { Page } from "../components/Page.tsx";
import { useApi } from "../lib/use-api.ts";

/** Temporary page that proves data travels from the database to the screen. */
export function StatusPage() {
  const api = useApi("/health", healthSchema);
  const database = useApi("/health/db", healthSchema);
  const venues = useApi("/venues", venueListSchema);

  const retryAll = () => {
    api.retry();
    database.retry();
    venues.retry();
  };

  return (
    <Page>
      <h1 className="text-h1 font-bold">PackPass is being built</h1>
      <p className="mt-2 text-muted">This page checks that each part is connected.</p>

      <dl className="mt-6 mb-10 grid gap-3 md:grid-cols-2" aria-live="polite">
        <Check name="API" status={api.state.status} />
        <Check name="Database" status={database.state.status} />
      </dl>

      {venues.state.status === "loading" && <p role="status">Loading buildings...</p>}
      {venues.state.status === "failed" && (
        <Message
          alert
          title="Buildings could not be loaded"
          text={venues.state.error.message}
          action={<Button onClick={retryAll}>Try again</Button>}
        />
      )}
      {venues.state.status === "ready" && <Buildings venues={venues.state.data.venues} />}
    </Page>
  );
}

const checks = {
  loading: { label: "Checking...", color: "text-muted" },
  ready: { label: "Working", color: "text-success" },
  failed: { label: "Not answering", color: "text-danger" },
};

function Check({ name, status }: { name: string; status: keyof typeof checks }) {
  const { label, color } = checks[status];
  return (
    <div className="flex justify-between gap-4 rounded-md bg-sunken px-5 py-4">
      <dt className="font-semibold">{name}</dt>
      <dd className={color}>{label}</dd>
    </div>
  );
}

function Buildings({ venues }: { venues: Venue[] }) {
  return (
    <section aria-labelledby="buildings">
      <h2 id="buildings" className="text-h2 font-bold">
        {venues.length} campus buildings
      </h2>
      <ul className="mt-4 grid gap-x-8 md:grid-cols-2 lg:grid-cols-3">
        {venues.map((venue) => (
          <li key={venue.id} className="border-b border-line py-3">
            <p className="font-semibold">{venue.name}</p>
            <p className="text-sm text-muted">
              {venue.isOpen
                ? `${venue.rooms} rooms, up to ${venue.capacity} people`
                : "Not open for events"}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
