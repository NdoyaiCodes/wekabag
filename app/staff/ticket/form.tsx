"use client";

import { usePop } from "../pop";

export default function CodeForm() {
  const pop = usePop();
  return (
    <form className="card search" action="/staff/bookings"
      onSubmit={(e) => {
        const code = String(new FormData(e.currentTarget).get("q")).trim().toUpperCase();
        if (pop.open(`/staff/b/${code}`, null)) e.preventDefault(); // anything else is looked up on the bookings page
      }}>
      <label>
        Or type the booking code
        <input name="q" required autoComplete="off" autoFocus autoCapitalize="characters" maxLength={8} />
      </label>
      <button className="primary">Open booking</button>
    </form>
  );
}
