"use client";

import { useActionState, useState } from "react";
import { deleteAccount, findBooking, linkPhone, saveDetails, savePassword, signIn, type Step } from "./actions";

/** Phone first, as the default; Google and Apple below it when they are set up. */
export function SignInForm({ google, apple, link }: { google?: boolean; apple?: boolean; link?: boolean }) {
  const [state, action, pending] = useActionState(link ? linkPhone : signIn, {} as Step);
  const [withPassword, setWithPassword] = useState(false);
  if (state.sent) return (
    <form action={action} className="card form" key="code">
      <input type="hidden" name="phone" value={state.phone} />
      <p>We sent a 6-digit code on WhatsApp to {state.phone}. It works once, for 10 minutes.</p>
      <label>Code<input name="code" inputMode="numeric" pattern="[0-9 ]{6,7}" maxLength={7} required autoComplete="one-time-code" autoFocus /></label>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary" disabled={pending}>{pending ? "Checking…" : "Sign in"}</button>
      <a className="secondary" href="/account">Use another number</a>
    </form>
  );
  return (
    <form action={action} className="card form" key="phone">
      <label>Phone<input name="phone" type="tel" required autoComplete="tel" placeholder="0712 345 678" defaultValue={state.phone} /></label>
      {withPassword && <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>}
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary" disabled={pending}>{pending ? "Working…" : withPassword ? "Sign in" : "Send me a code on WhatsApp"}</button>
      {!link && <button type="button" className="secondary" onClick={() => setWithPassword(!withPassword)}>{withPassword ? "Use a WhatsApp code instead" : "I have a password"}</button>}
      {!link && (google || apple) && <p className="muted or">or</p>}
      {!link && google && <a className="secondary" href="/auth/google/start">Continue with Google</a>}
      {!link && apple && <a className="secondary" href="/auth/apple/start">Continue with Apple</a>}
    </form>
  );
}

export function DetailsForm({ name, idType }: { name: string; idType: string }) {
  const [state, action, pending] = useActionState(saveDetails, {} as Step);
  return (
    <form action={action} className="card form">
      <h2>Your details</h2>
      <label>Name<input name="name" maxLength={100} autoComplete="name" defaultValue={name} /></label>
      <label>Backup ID, if you can&apos;t show your ticket<select name="id_type" defaultValue={idType}><option value="">Not saved</option><option value="national_id">National ID</option><option value="passport">Passport</option><option value="other">Other</option></select></label>
      <p className="muted">Your ticket&apos;s QR code is the usual way to collect. If you can&apos;t show it, staff check this ID instead. Only the type is saved, never the number.</p>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.done && <p className="notice" role="status">{state.done}</p>}
      <button className="primary" disabled={pending}>Save</button>
    </form>
  );
}

export function PasswordForm({ has }: { has: boolean }) {
  const [state, action, pending] = useActionState(savePassword, {} as Step);
  return (
    <form action={action} className="card form">
      <h2>{has ? "Change your password" : "Add a password"}</h2>
      <p className="muted">Optional. You can always sign in with a WhatsApp code instead.</p>
      <label>New password, at least 10 characters<input name="password" type="password" minLength={10} maxLength={200} autoComplete="new-password" /></label>
      {has && <label className="check"><input type="checkbox" name="remove" /> Remove my password</label>}
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.done && <p className="notice" role="status">{state.done}</p>}
      <button className="primary" disabled={pending}>Save password</button>
    </form>
  );
}

export function FindForm() {
  const [state, action, pending] = useActionState(findBooking, {} as Step);
  return (
    <form action={action} className="card form">
      <label>Booking code<input name="code" required maxLength={8} autoCapitalize="characters" placeholder="4315F980" defaultValue={state.code} /></label>
      <label>Phone you booked with<input name="phone" type="tel" required autoComplete="tel" placeholder="0712 345 678" defaultValue={state.phone} /></label>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary" disabled={pending}>{pending ? "Looking…" : "Find my booking"}</button>
    </form>
  );
}

/** Deleting cannot be undone, so it takes two taps. */
export function DeleteButton() {
  const [sure, setSure] = useState(false);
  if (!sure) return <button type="button" className="secondary" onClick={() => setSure(true)}>Delete my account</button>;
  return (
    <form action={deleteAccount} className="actions">
      <p className="hold" role="status">Delete your account? Your saved details go. Bookings stay with the shop, as the privacy page explains.</p>
      <button className="secondary">Yes, delete it</button>
      <button type="button" className="primary" onClick={() => setSure(false)}>Keep my account</button>
    </form>
  );
}
