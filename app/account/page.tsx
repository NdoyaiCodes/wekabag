import Link from "next/link";
import { currentCustomer } from "@/lib/customer";
import { ready } from "@/lib/oauth";
import { db, linkToken } from "@/lib/server";
import { dayAndTime } from "@/lib/stats";
import Front from "../front";
import { signOut } from "./actions";
import { DeleteButton, DetailsForm, PasswordForm, SignInForm } from "./forms";

export const metadata = { title: "Your account: Wekabag", robots: { index: false } };

const states: Record<string, string> = {
  held: "Waiting for payment", confirmed: "Booked", stored: "Bags with us", collected: "Collected",
  cancelled: "Cancelled", expired: "Hold ended", no_show: "Did not arrive", exception: "We will contact you",
};

const problems: Record<string, string> = {
  signin: "That sign-in didn't finish. Try again, or use your phone number.",
  unavailable: "That sign-in option isn't set up yet. Use your phone number.",
  slow_down: "Too many tries. Wait 15 minutes.",
};

export default async function Account({ searchParams }: { searchParams: Promise<{ deleted?: string; error?: string }> }) {
  const me = await currentCustomer();
  const asked = await searchParams;
  if (!me) return (
    <Front className="account">
      <h1>Your account</h1>
      {asked.deleted && <p className="notice" role="status">Your account was deleted.</p>}
      {asked.error && <p className="error" role="alert">{problems[asked.error] ?? problems.signin}</p>}
      <p className="muted">Optional. See all your bookings in one place. No account needed to book: <Link href="/find">find a booking with its code</Link>.</p>
      <SignInForm google={ready("google")} apple={ready("apple")} />
    </Front>
  );
  // only bookings made with this account's own, confirmed phone number
  const bookings = !me.phone ? [] : await db<{ id: string; code: string; status: string; drop_at: string; link_version: number; locations: { name: string } }[]>(
    `bookings?phone=eq.${encodeURIComponent(me.phone)}&select=id,code,status,drop_at,link_version,locations(name)&order=drop_at.desc&limit=50`);
  return (
    <Front className="account">
      <h1>{me.name ? `Hello, ${me.name}` : "Your account"}</h1>
      <p className="muted">Signed in as {me.phone ?? me.email ?? "you"}</p>
      {!me.phone ? (
        <section>
          <h2>Add your phone number</h2>
          <p className="muted">Bookings are kept under the phone number you book with. Confirm yours with a WhatsApp code to see them here.</p>
          <SignInForm link />
        </section>
      ) : <section className="card">
        <h2>Your bookings</h2>
        {bookings.length ? (
          <ul>{bookings.map((b) => (
            <li key={b.id}><Link href={`/booking/${linkToken(b.id, b.link_version)}`}><strong>{b.locations.name}</strong> · {dayAndTime(b.drop_at)}</Link><span>{states[b.status] ?? b.status} · {b.code}</span></li>
          ))}</ul>
        ) : <p className="muted">None yet. <Link href="/book">Book</Link></p>}
      </section>}
      <DetailsForm name={me.name ?? ""} idType={me.id_type ?? ""} />
      <PasswordForm has={me.has_password} />
      <section className="card form">
        <form action={signOut.bind(null, false)}><button className="secondary">Sign out</button></form>
        <form action={signOut.bind(null, true)}><button className="secondary">Sign out on every device</button></form>
        <DeleteButton />
      </section>
    </Front>
  );
}
