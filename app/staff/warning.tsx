import { cookies } from "next/headers";
import { dayKey, time } from "@/lib/stats";
import { weather } from "@/lib/weather";
import { currentShop, shops } from "./data";
import Notice from "./notice";

/** The severe weather expected at this shop in the next 24 hours, in words. */
export async function severe() {
  const shop = await currentShop();
  const warning = (await weather(await shops())).get(shop.id)?.warning;
  if (!warning) return null;
  const day = dayKey(warning.at) === dayKey(Date.now()) ? "today" : "tomorrow";
  return { id: `${shop.id}-${warning.kind}-${dayKey(warning.at)}`, text: `${warning.kind} expected at ${shop.name}, ${shop.city} ${day} around ${time(warning.at)}.` };
}

export default async function Warning() {
  if ((await cookies()).get("warn")?.value === "off") return null;
  const warning = await severe();
  return warning && <Notice key={warning.id} {...warning} />;
}
