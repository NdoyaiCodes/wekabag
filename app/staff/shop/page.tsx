import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { load } from "../data";
import Shelf from "../shelf";
import Shell from "../shell";

export const metadata = { title: "Shop: Wekabag", robots: { index: false } };

export default async function Shop() {
  const staff = await requireStaff();
  const { stored, space, used, shop, bagSizes } = await load();
  return (
    <Shell staff={staff}>
      <div className="page">
        <h1>{shop.name}</h1>
        <div className="card">
          <h2>Shelf map: {used} of {shop.total_space} spaces used</h2>
          <Shelf stored={stored} space={space} total={shop.total_space} />
        </div>
        <h2>Tags on the shelves</h2>
        {stored.length === 0 && <p className="muted">No bags stored right now.</p>}
        <ul>
          {stored.flatMap((b) =>
            b.booking_bags.map((bag) => (
              <li key={bag.id} className="rowlink">
                <span>
                  <strong><Link href={`/staff/b/${b.code}`}>Tag {bag.tag ?? "none"}</Link></strong>
                  <span className="muted">{b.customer_name}</span>
                </span>
                <span>{bagSizes.find((s) => s.id === bag.bag_size_id)?.name}</span>
              </li>
            )),
          )}
        </ul>
        <h2 id="sizes">Bag sizes</h2>
        <ul>
          {bagSizes.map((s) => (
            <li key={s.id}>
              <span><strong>{s.name}</strong><span className="muted">{s.space} {s.space === 1 ? "space" : "spaces"}</span></span>
              <span className="price">KSh {s.daily_price} a day</span>
            </li>
          ))}
        </ul>
      </div>
    </Shell>
  );
}
