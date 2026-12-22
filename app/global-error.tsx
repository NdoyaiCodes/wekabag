"use client";

// Last resort: shown only if the outer page frame itself fails, so it carries its own html and plain styles.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", maxWidth: 480, margin: "15vh auto", padding: "0 20px", lineHeight: 1.5 }}>
        <h1 style={{ fontSize: 24 }}>That did not load</h1>
        <p>Check the internet connection, then try again. If you were taking a payment, check the booking before charging again.</p>
        <button type="button" onClick={() => retry()} style={{ minHeight: 44, padding: "0 18px", fontSize: 16 }}>
          Try again
        </button>
      </body>
    </html>
  );
}
