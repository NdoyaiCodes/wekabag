import { requireStaff } from "@/lib/staff";
import { hoursText } from "@/lib/stats";
import CountUp from "../count-up";
import Decode from "../decode";
import { load } from "../data";
import WalkInForm from "./form";

export default async function WalkInView() {
  await requireStaff();
  const { shop, bagSizes, used } = await load();
  return (
    <div className="page walkin">
      <h1><Decode>Walk-in</Decode></h1>
      <p className="muted">{shop.name}, {shop.city}. Open <CountUp value={hoursText(shop)} />.</p>
      <WalkInForm sizes={bagSizes} free={Math.max(shop.total_space - used, 0)} closes={shop.closes_at.slice(0, 5)} />
    </div>
  );
}
