import { cookies } from "next/headers";
import { glassOf, skyChoices } from "@/lib/looks";
import { requireStaff } from "@/lib/staff";
import ThemeButton from "../../theme-button";
import { logout } from "../actions";
import Choice from "../looks";
import { NotifyButton } from "../notice";

export default async function SettingsView() {
  const staff = await requireStaff();
  const jar = await cookies();
  const sky = jar.get("sky")?.value ?? "live";
  return (
      <div className="page wide settings">
        <h1>Settings</h1>
        <p className="muted">{staff.name}, {staff.role}</p>
        <div className="pair">
          <Choice name="glass" title="Card style" hint="How the cards look on this device."
            options={[["liquid", "Liquid glass"], ["frosted", "Frosted glass"], ["solid", "Solid"]]} initial={glassOf(jar.get("glass")?.value)} />
          <Choice name="fx" title="Weather effects" hint="Moving clouds, rain and storms over the photo."
            options={[["on", "On"], ["off", "Off"]]} initial={jar.get("fx")?.value === "off" ? "off" : "on"} />
          <Choice name="sky" title="Which weather" hint="Live follows the real weather at the shop you are viewing. The others are previews."
            options={skyChoices} initial={skyChoices.some(([key]) => key === sky) ? sky : "live"} />
          <Choice name="warn" title="Severe weather warnings" hint="Thunderstorms, heavy rain or strong wind in the next 24 hours."
            options={[["on", "On"], ["off", "Off"]]} initial={jar.get("warn")?.value === "off" ? "off" : "on"}><NotifyButton /></Choice>
        </div>
        <div className="row">
          <ThemeButton label />
          <form action={logout}><button className="secondary">Sign out</button></form>
        </div>
      </div>
  );
}
