/** Shown when a page breaks. It uses plain HTML, so it still works if the rest does not. */
export function ErrorPage() {
  return (
    <main className="page message" role="alert">
      <title>Something went wrong | PackPass</title>
      <h1>Something went wrong</h1>
      <p className="muted">This page could not be shown. Refreshing usually fixes it.</p>
      <button type="button" className="btn" onClick={() => window.location.reload()}>
        Refresh the page
      </button>
    </main>
  );
}
