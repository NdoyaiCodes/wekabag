import Link from "next/link";

export default function NotFound() {
  return (
    <main>
      <Link className="logo" href="/">wekabag</Link>
      <h1>This page does not exist</h1>
      <p className="muted">The link may be old or mistyped.</p>
      <Link className="primary" href="/">Go to the start page</Link>
    </main>
  );
}
