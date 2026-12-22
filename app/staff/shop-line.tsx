import { weather } from "@/lib/weather";
import Clock from "./clock";
import { currentShop, shops } from "./data";
import ShopPick from "./shop-pick";

/** Under the name: which shop, its street and hours. Never holds up or breaks the page around it. */
export async function ShopLine({ name }: { name: string }) {
  const [shop, all] = await Promise.all([currentShop(), shops()]);
  return (
    <p className="shopline">
      <ShopPick shops={all.map(({ id, city, name }) => ({ id, city, name }))} current={shop.id} />
      <span>{shop.address} · {shop.opens_at.slice(0, 5)}–{shop.closes_at.slice(0, 5)}</span>
      <span className="duty">On duty: <b>{name}</b></span>
    </p>
  );
}

/** Top right: the time and the weather where the shop is. */
export async function Now() {
  const [shop, all] = await Promise.all([currentShop(), shops()]);
  const sky = await weather(all).then((w) => w.get(shop.id)).catch(() => undefined);
  return <p className="now"><Clock start={Date.now()} /> · {shop.city}{sky ? ` ${sky.degrees}°C` : ""}</p>;
}
