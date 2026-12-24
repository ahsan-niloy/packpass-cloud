import { Link } from "react-router";

export function NotFoundPage() {
  return (
    <main className="page message">
      <title>Page not found | PackPass</title>
      <h1>This page does not exist</h1>
      <p className="muted">The link may be old, or the address may have a typo.</p>
      <Link className="btn" to="/">
        Go to the home page
      </Link>
    </main>
  );
}
