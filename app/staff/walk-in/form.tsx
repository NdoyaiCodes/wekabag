"use client";

import { useActionState } from "react";
import { walkIn } from "./actions";

export default function WalkInForm({ sizes }: { sizes: { id: number; name: string; daily_price: number }[] }) {
  const [error, action, pending] = useActionState(walkIn, "");
  return (
    <form action={action}>
      <label>Customer name<input name="name" required maxLength={100} autoComplete="off" /></label>
      <label>Phone<input name="phone" type="tel" required placeholder="0712 345 678" autoComplete="off" /></label>
      <label>Pick-up<input name="pick" type="datetime-local" required /></label>
      {sizes.map((size) => (
        <label key={size.id}>
          {size.name} bags (KSh {size.daily_price} a day)
          <input name={`bag-${size.id}`} type="number" inputMode="numeric" min={0} max={10} defaultValue={0} />
        </label>
      ))}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={pending}>{pending ? "Saving…" : "Continue to payment"}</button>
    </form>
  );
}
