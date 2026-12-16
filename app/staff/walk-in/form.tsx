"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { usePop } from "../pop";
import { walkIn } from "./actions";

export default function WalkInForm({ sizes }: { sizes: { id: number; name: string; hourly_price: number }[] }) {
  const [{ error, code }, action, pending] = useActionState(walkIn, {});
  const router = useRouter();
  const pop = usePop();
  useEffect(() => {
    if (code && !pop.open(`/staff/b/${code}`, null)) router.push(`/staff/b/${code}`);
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps -- once per new booking
  return (
    <form action={action}>
      <label>Customer name<input name="name" required maxLength={100} autoComplete="off" /></label>
      <label>Phone<input name="phone" type="tel" required placeholder="0712 345 678" autoComplete="off" /></label>
      <label>Pick-up<input name="pick" type="datetime-local" required /></label>
      {sizes.map((size) => (
        <label key={size.id}>
          {size.name} bags (KSh {size.hourly_price} an hour)
          <input name={`bag-${size.id}`} type="number" inputMode="numeric" min={0} max={10} defaultValue={0} />
        </label>
      ))}
      <label className="check">
        <input name="consent" type="checkbox" />
        The customer agrees to get messages about this booking.
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={pending}>{pending ? "Saving…" : "Continue to payment"}</button>
    </form>
  );
}
