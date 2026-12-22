import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import CountUp from "../count-up";
import { load } from "../data";
import { shelfText, shelfUse } from "@/lib/stats";
import Paged from "../paged";
import Shelf from "../shelf";
import Shell from "../shell";

export const metadata = { title: "Shop: Wekabag", robots: { index: false } };

export default async function Shop() {
  const staff = await requireStaff();
  const { stored, used, shop, bagSizes } = await load();
  const use = shelfUse(stored, bagSizes);
  const tags = stored.flatMap((b) =>
    b.booking_bags.map((bag) => ({
      key: bag.id,
      href: `/staff/b/${b.code}`,
      title: `Tag ${bag.tag ?? "none"}`,
      detail: b.customer_name,
      right: bagSizes.find((s) => s.id === bag.bag_size_id)?.name ?? "",
    })),
  );
  tags.sort((a, b) => a.title.localeCompare(b.title, "en", { numeric: true }));
  return (
    <Shell staff={staff} active="shelf">
      <div className="page wide">
        <div className="head"><h1>{`${shop.name}, ${shop.city}`}</h1><Link className="act" href="/staff/locations">All locations and directions ›</Link></div>
        <div className="pair">
          <div className="card">
            <h2>Shelf map: <CountUp value={used} /> of {shop.total_space} shelves used</h2>
            <p className="muted"><CountUp value={shelfText(use)} /></p>
            <Shelf use={use} />
            <p className="faint">A dashed square is a smaller bag staff put on a bigger shelf because its own size was full.</p>
          </div>
          <section className="tall">
            <h2>Tags on the shelves</h2>
            {tags.length ? <Paged items={tags} perPage={6} /> : <p className="muted">No bags stored right now.</p>}
          </section>
          <section className="card">
            <h2 id="sizes">Bag sizes</h2>
            <ul>
              {bagSizes.map((s) => (
                <li key={s.id}>
                  <span><strong>{s.name}</strong> <span className="muted">{s.shelves} shelves</span></span>
                  <span className="price">KSh <CountUp value={s.hourly_price} /> an hour</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </Shell>
  );
}
