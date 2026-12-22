import { weather } from "@/lib/weather";
import { currentStaff } from "@/lib/staff";
import { hourOf } from "@/lib/stats";
import SkyIcon from "../sky-icon";
import Clock from "./clock";
import { currentShop, shops } from "./data";

const today = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", weekday: "long", day: "numeric", month: "long" });

/** Top left: a greeting, the date and where. Never holds up or breaks the page around it. */
export async function Hello({ overview }: { overview: boolean }) {
  const [staff, shop, all] = await Promise.all([currentStaff(), currentShop(), shops()]);
  const hour = hourOf(Date.now());
  const part = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  return (
    <p className="hello">
      <b>Good {part}{staff ? `, ${staff.name.split(" ")[0]}` : ""}</b>
      <span>{today.format(Date.now())} · {overview ? `all ${all.length} shops at a glance` : `${shop.name} counter`}</span>
    </p>
  );
}

/** Top right: the weather where the shop is, and the time. */
export async function Now() {
  const [shop, all] = await Promise.all([currentShop(), shops()]);
  const sky = await weather(all).then((w) => w.get(shop.id)).catch(() => undefined);
  return (
    <p className="now" title={sky ? `${sky.label}${sky.measured ? "" : " (estimate)"}` : undefined}>
      {sky && <SkyIcon sky={sky.sky} />}{shop.city}{sky ? ` ${sky.degrees}°C` : ""}{sky?.humidity != null && <span className="hum"> · {sky.humidity}% humidity</span>} · <Clock start={Date.now()} />
    </p>
  );
}
