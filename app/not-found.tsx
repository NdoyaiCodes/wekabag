import Link from "next/link";
import Front from "./front";

export default function NotFound() {
  return (
    <Front>
      <h1>This page does not exist</h1>
      <p className="muted">The link may be old or mistyped.</p>
      <Link className="primary" href="/">Go to the start page</Link>
    </Front>
  );
}
