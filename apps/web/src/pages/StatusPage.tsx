import { healthSchema, venueListSchema } from "@packpass/shared";
import { useApi } from "../lib/use-api.ts";
import "./status.css";

const labels = { loading: "Checking...", ready: "Working", failed: "Not answering" };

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
    <main className="page">
      <div className="status-head">
        <h1>PackPass is being built</h1>
        <p className="muted">This page checks that each part is connected.</p>
      </div>

      <dl className="checks" aria-live="polite">
        <Check name="API" state={api.state.status} />
        <Check name="Database" state={database.state.status} />
      </dl>

      <section aria-labelledby="venues-title">
        {venues.state.status === "loading" && <p role="status">Loading buildings...</p>}
        {venues.state.status === "failed" && (
          <div className="message" role="alert">
            <h2 id="venues-title">Buildings could not be loaded</h2>
            <p className="muted">{venues.state.error.message}</p>
            <button type="button" className="btn" onClick={retryAll}>
              Try again
            </button>
          </div>
        )}
        {venues.state.status === "ready" && (
          <>
            <h2 id="venues-title">{venues.state.data.venues.length} campus buildings</h2>
            <ul className="venues">
              {venues.state.data.venues.map((venue) => (
                <li key={venue.id}>
                  <strong>{venue.name}</strong>
                  <span className="muted">
                    {venue.isOpen
                      ? `${venue.rooms} rooms, up to ${venue.capacity} people`
                      : "Not open for events"}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </main>
  );
}

function Check({ name, state }: { name: string; state: keyof typeof labels }) {
  return (
    <div className="check">
      <dt>{name}</dt>
      <dd data-state={state}>{labels[state]}</dd>
    </div>
  );
}
