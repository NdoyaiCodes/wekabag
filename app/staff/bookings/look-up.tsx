"use client";

import { startTransition, useActionState, useState } from "react";
import CountUp from "../count-up";
import List from "../list";
import { lookUp } from "./search";

/** The search box. What it finds takes the place of the list until the search is cleared. */
export default function LookUp({ children }: { children: React.ReactNode }) {
  const [found, find, pending] = useActionState(lookUp, null);
  const [shown, setShown] = useState(false);
  return (
    <>
      <form className="card search inline" onSubmit={(e) => { e.preventDefault(); const form = new FormData(e.currentTarget); setShown(true); startTransition(() => find(form)); }}>
        <label>Booking code, phone or name<input name="q" required autoComplete="off" maxLength={50} /></label>
        <button className="primary" disabled={pending}>{pending ? "Looking…" : "Find booking"}</button>
        {shown && <button type="reset" className="secondary" onClick={() => setShown(false)}>Show all</button>}
      </form>
      {!shown ? children : !pending && found && (
        <>
          <p className="muted" role="status"><CountUp value={found.length} /> matching your search</p>
          <List rows={found} perPage={8} columns fill empty="No booking matches. Type at least 3 characters." />
        </>
      )}
    </>
  );
}
