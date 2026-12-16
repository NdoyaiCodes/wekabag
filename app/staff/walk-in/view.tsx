import { requireStaff } from "@/lib/staff";
import { currentShop, sizes } from "../data";
import WalkInForm from "./form";

export default async function WalkInView() {
  await requireStaff();
  const shop = await currentShop();
  return (
      <div className="page walkin">
      <h1>Walk-in</h1>
      <p className="muted">{shop.name}, {shop.city}</p>
      <WalkInForm sizes={await sizes(shop.id)} />
    </div>
  );
}
