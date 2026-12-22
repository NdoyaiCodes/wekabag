import { cookies } from "next/headers";
import { branchOf, type Facts } from "@/lib/chat";
import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { hoursText, ksh } from "@/lib/stats";
import { logout } from "../actions";
import { currentShop, everyShop, sizes, templates } from "../data";
import Choice from "../looks";
import { NotifyButton } from "../notice";
import { saveName, savePassword, saveShop, setActive, setShops, signOutEverywhere } from "./actions";
import Save from "./save";
import Tabs from "./tabs";
import SeeAs from "../../see-as";
import Templates from "./templates";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const onOff: [string, string][] = [["on", "On"], ["off", "Off"]];

export default async function SettingsView() {
  const staff = await requireStaff();
  const owner = staff.role === "owner";
  const [jar, shop] = await Promise.all([cookies(), currentShop()]);
  const [bags, messages, team, places] = await Promise.all([
    sizes(shop.id),
    templates(),
    owner ? db<{ user_id: string; name: string; role: string; active: boolean; staff_locations: { location_id: number }[] }[]>(
      "staff?select=user_id,name,role,active,staff_locations(location_id)&order=role,name") : [],
    owner ? everyShop() : [],
  ]);
  const onOrOff = (name: string) => (jar.get(name)?.value === "off" ? "off" : "on");
  const example: Facts = {
    name: "Amina", code: "AB12CD34", dropoff: "18 Dec, 10:00", pickup: "18 Dec, 18:00", bags: "small (tag A1), large (tag A2)", paid: "KSh 650 (M-Pesa)", owed: "KSh 170",
    hours: hoursText(shop), address: shop.address, branch: branchOf(shop), ticket: "(link to their ticket)", staff: staff.name,
  };

  const you = (
    <>
      <div className="card">
        <h2>Your name</h2>
        <p className="muted">You are signed in as {owner ? "the owner" : "staff"}. This name signs your messages and shows in the activity list.</p>
        <Save action={saveName} label="Save name">
          <label>Name<input name="name" required maxLength={60} defaultValue={staff.name} autoComplete="off" /></label>
        </Save>
        <h2>View as</h2>
        <p className="muted">See the pages as a client{staff.owner ? ", a staff member or the admin" : " or as staff"}. Nothing changes for anyone else.</p>
        <SeeAs current={owner ? "admin" : "staff"} admin={staff.owner} />
        <h2>Signed in</h2>
        <p className="muted">You are signed out by yourself after 8 hours.</p>
        <div className="two">
          <form action={logout}><button className="secondary">Sign out</button></form>
          <form action={signOutEverywhere}><button className="secondary">Sign out everywhere</button></form>
        </div>
      </div>
      <div className="card">
        <h2>Change password</h2>
        <Save action={savePassword} label="Change password" clear>
          <label>Current password<input name="current" type="password" required maxLength={200} autoComplete="current-password" /></label>
          <label>New password, at least 12 characters<input name="next" type="password" required minLength={12} maxLength={72} autoComplete="new-password" /></label>
          <label>New password again<input name="again" type="password" required minLength={12} maxLength={72} autoComplete="new-password" /></label>
        </Save>
      </div>
    </>
  );

  const shopTab = owner ? (
    <Save action={saveShop} label={`Save ${shop.name}`} className="wideform" key={shop.id}>
      <input type="hidden" name="shop" value={shop.id} />
      <div className="card">
        <h2>Opening hours, {shop.name}</h2>
        <div className="two">
          <label>Opens<input name="opens" type="time" required defaultValue={shop.opens_at.slice(0, 5)} /></label>
          <label>Closes<input name="closes" type="time" required defaultValue={shop.closes_at.slice(0, 5)} /></label>
        </div>
        <fieldset className="days">
          <legend>Closed on</legend>
          {weekdays.map((day, i) => (
            <label key={day}><input type="checkbox" name={`closed-${i + 1}`} defaultChecked={shop.closed_weekdays.includes(i + 1)} />{day}</label>
          ))}
        </fieldset>
        <p className="muted">New bookings follow these at once. Bookings already made stay as they are.</p>
      </div>
      <div className="card">
        <h2>Prices and goal</h2>
        <div className="three">
          {bags.map((s) => (
            <label key={s.id}>{s.name}, KSh<input name={`price-${s.id}`} type="number" inputMode="numeric" min={1} max={100000} required defaultValue={s.hourly_price} /></label>
          ))}
        </div>
        <p className="muted">For each started hour. Customers who already booked keep their price.</p>
        <label>Most hours charged in one day<input name="day" type="number" inputMode="numeric" min={1} max={24} required defaultValue={shop.day_hours} /></label>
        <p className="muted">Now at most {bags.map((s) => `${ksh(s.hourly_price * shop.day_hours)} for ${s.name.toLowerCase()}`).join(", ")}, a day.</p>
        <label>Daily takings goal, KSh<input name="goal" type="number" inputMode="numeric" min={1} max={10000000} required defaultValue={shop.daily_goal ?? ""} /></label>
      </div>
    </Save>
  ) : (
    <div className="card">
      <h2>{shop.name}</h2>
      <ul>
        <li><span>Open</span><strong>{hoursText(shop)}</strong></li>
        <li><span>Closed on</span><strong>{shop.closed_weekdays.map((d) => weekdays[d - 1]).join(", ") || "No day"}</strong></li>
        {bags.map((s) => <li key={s.id}><span>{s.name}</span><strong>{ksh(s.hourly_price)} an hour, {ksh(s.hourly_price * shop.day_hours)} a day</strong></li>)}
      </ul>
      <p className="muted">Only the owner can change these.</p>
    </div>
  );

  const look = (
    <>
      <Choice name="theme" title="Colours" hint="Dark suits evenings, light suits a bright counter."
        options={[["dark", "Dark"], ["light", "Light"]]} initial={jar.get("theme")?.value === "light" ? "light" : "dark"} />
      <Choice name="motion" title="Movement" hint="Pause things that move by themselves. Pressing buttons still feels smooth." options={onOff} initial={onOrOff("motion")} />
    </>
  );

  const alerts = (
    <div className="card">
      <h2>Notices on this computer</h2>
      <p className="muted">New online bookings and late pick-ups show inside the dashboard. They can also pop up on this computer.</p>
      <NotifyButton />
    </div>
  );

  const teamTab = (
    <>
      <div className="card">
        <h2>Team</h2>
        <ul>
          {team.map((p) => (
            <li key={p.user_id}>
              <span><strong>{p.name}</strong><span className="muted">{p.role === "owner" ? "Owner, sees money and settings" : p.active ? "Staff" : "Staff, locked out"}</span></span>
              {p.role === "staff" && (
                <Save action={setActive} label={p.active ? "Lock out" : "Let back in"} quiet className="mini">
                  <input type="hidden" name="staff" value={p.user_id} /><input type="hidden" name="active" value={p.active ? "no" : "yes"} />
                </Save>
              )}
              {p.role === "staff" && (
                <Save action={setShops} label="Save shops" quiet className="mini">
                  <input type="hidden" name="staff" value={p.user_id} />
                  <fieldset className="checks"><legend>Works at</legend>
                    {places.map((s) => (
                      <label key={s.id}><input type="checkbox" name="shop" value={s.id} defaultChecked={p.staff_locations.some((l) => l.location_id === s.id)} /> {s.name}</label>
                    ))}
                  </fieldset>
                </Save>
              )}
            </li>
          ))}
        </ul>
        <p className="muted">Staff see and work only at the shops ticked for them. Locking someone out works at once, on every device. Their past work stays in the records.</p>
      </div>
      <div className="card">
        <h2>Add someone</h2>
        <ol className="steps">
          <li>Create their login in Supabase, under Authentication, Users.</li>
          <li>In the project&apos;s Terminal, run: <code>npm run add-staff -- staff &quot;Their name&quot; their@email</code></li>
          <li>Refresh this page and tick the shops they work at.</li>
        </ol>
        <p className="muted">This stays outside the dashboard on purpose, so a stolen dashboard login can never create another one.</p>
      </div>
    </>
  );

  return (
    <div className="page wide settings">
      <h1>Settings</h1>
      <Tabs groups={[
        ["You", you], ["Shop", shopTab], ["Messages", <Templates key="messages" templates={messages} example={example} editable={owner} />],
        ["Look", look], ["Alerts", alerts], ...(owner ? [["Team", teamTab] as [string, React.ReactNode]] : []),
      ]} />
    </div>
  );
}
