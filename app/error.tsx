"use client";

export default function Failed() {
  return (
    <main>
      <h1>That did not load</h1>
      <p className="muted">Check the internet connection, then try again. If you were taking a payment, check the booking before charging again.</p>
      <button type="button" className="primary" onClick={() => location.reload()}>Try again</button>
    </main>
  );
}
