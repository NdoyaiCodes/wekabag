import { requireStaff } from "@/lib/staff";
import { hoursText, shelfUse } from "@/lib/stats";
import CountUp from "../count-up";
import { load } from "../data";
import WalkInForm from "./form";

export default async function WalkInView() {
  await requireStaff();
  const { shop, bagSizes, stored } = await load();
  const free = Object.fromEntries(shelfUse(stored, bagSizes).map((s) => [s.id, s.left]));
  return (
    <div className="page walkin">
      <h1>Walk-in</h1>
      <p className="muted">{shop.name}, {shop.city}. Open <CountUp value={hoursText(shop)} />.</p>
      <WalkInForm sizes={bagSizes} free={free} closes={shop.closes_at.slice(0, 5)} />
    </div>
  );
}
