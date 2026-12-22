"use client";

import { useTransition } from "react";
import { switchShop } from "./places";

/** Which shop this device works for. Grouped by city. */
export default function ShopPick({ shops, current }: { shops: { id: number; city: string; name: string }[]; current: number }) {
  const [pending, start] = useTransition();
  const cities = [...new Set(shops.map((s) => s.city))];
  return (
    <select className="shoppick" aria-label="Shop" value={current} disabled={pending} onChange={(e) => { const id = Number(e.target.value); start(() => switchShop(id)); }}>
      {cities.map((city) => (
        <optgroup key={city} label={city}>
          {shops.filter((s) => s.city === city).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </optgroup>
      ))}
    </select>
  );
}
