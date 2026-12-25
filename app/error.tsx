'use client';

/** Shown when a page breaks. The cart and the orders are on the server, so nothing is lost. */
export default function PageError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="page">
      <h1>This page stopped working</h1>
      <p>Your cart and your orders are safe.</p>
      <div>
        <button type="button" className="primary" onClick={reset}>
          Try again
        </button>
      </div>
    </main>
  );
}
