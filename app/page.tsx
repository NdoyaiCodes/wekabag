import Link from "next/link";

export default function Home() {
  return (
    <main>
      <a className="logo" href="/">wekabag</a>
      <h1>Drop your bags. Enjoy your day.</h1>
      <p className="muted">Luggage storage in Nairobi.</p>
      <Link className="primary" href="/book">Book now</Link>
    </main>
  );
}
