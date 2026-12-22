import Link from "next/link";
import { redirect } from "next/navigation";
import { directionsText, mapLink } from "@/lib/cities";
import { requireStaff } from "@/lib/staff";
import { hoursText, shelfText, shelfUse } from "@/lib/stats";
import { weather, type Weather } from "@/lib/weather";
import CountUp from "../count-up";
import { allSizes, currentShop, shops, storedEverywhere, type Shop } from "../data";
import { switchShop } from "../places";
import Reveal from "../reveal";
import Share from "../share";
import Shell from "../shell";
import { setShopStatus } from "./actions";

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const states = { draft: ["Draft", "warn"], open: ["Open for bookings", "ok"], closed: ["Temporarily unavailable", "done"], inactive: ["Closed for good", "done"] } as const;
export const metadata = { title: "Shops: Wekabag", robots: { index: false } };
type Use = ReturnType<typeof shelfUse>;

export default async function Locations({ searchParams }: { searchParams: Promise<{ added?: string }> }) {
  const staff = await requireStaff();
  const owner = staff.role === "owner";
  const [all, current, stored, sizes, { added }] = await Promise.all([shops(), currentShop(), storedEverywhere(), allSizes(), searchParams]);
  const skies = await weather(all.filter((s) => s.status === "open"));
  const seen = owner ? all : all.filter((s) => s.status === "open"); // staff never see drafts
  return (
    <Shell staff={staff} active="shops">
      <div className="page wide">
        <div className="head">
          <h1>{seen.length === 1 ? "Your shop" : `Shops (${seen.length})`}</h1>
          {owner && <Link className="btn main" href="/staff/locations/new">Add a shop</Link>}
        </div>
        {added && all.some((s) => String(s.id) === added) && <p className="notice">Saved as a draft. Check it below, then press Open for bookings when it is ready.</p>}
        <div className="spots">
          {seen.map((s) => (
            <Place key={s.id} shop={s} sky={skies.get(s.id)} owner={owner} here={s.id === current.id}
              use={shelfUse(stored.filter((b) => b.location_id === s.id), sizes.filter((z) => z.location_id === s.id)).filter((z) => z.shelves > 0)} />
          ))}
        </div>
        {owner && (
          <section className="card">
            <h2>Adding a shop</h2>
            <ol className="steps">
              <li><b>1. Where</b> Name, street, landmark, how to find it and the map pin.</li>
              <li><b>2. When</b> Opening hours, closed days and the most hours charged a day.</li>
              <li><b>3. Shelves and prices</b> Shelves for each size and the price an hour.</li>
              <li><b>4. Draft</b> It is saved but hidden. Customers can&apos;t book it yet.</li>
              <li><b>5. Open for bookings</b> Press it here when the shop is ready. Closing later keeps every past booking.</li>
            </ol>
          </section>
        )}
      </div>
    </Shell>
  );
}

/** What staff need at a glance stays in view; how to get there slides down when asked for. Opening one closes the last. */
function Place({ shop, sky, use, here, owner }: { use: Use; shop: Shop; sky?: Weather; here: boolean; owner: boolean }) {
  const [state, tone] = states[shop.status];
  const free = use.reduce((n, s) => n + s.left, 0);
  const name = `${shop.name}, ${shop.city}`;
  return (
    <article className={here ? "card spot here" : "card spot"}>
      <div className="head">
        <div><h3>{shop.name}</h3><p className="muted">{shop.address}, {shop.city}</p>{owner && <span className={`chip ${tone}`}>{state}</span>}</div>
        {sky && <p className="sky" title={sky.measured ? "Measured at the nearest airport" : "Estimate"}><b><CountUp value={`${sky.degrees}°`} /></b><span className="muted">{sky.label}{sky.measured ? "" : ", estimate"}</span></p>}
      </div>
      <div className="room">
        <p><strong><CountUp value={free} /></strong> <span>of {shop.total_space} shelves free</span></p>
        <ul className="sizebars" aria-label={shelfText(use)}>
          {use.map((s) => (
            <li key={s.id} className={s.left === 0 ? "full" : s.left <= 2 ? "low" : ""}>
              <span>{s.name[0]}</span><i style={{ "--w": `${(s.used / s.shelves) * 100}%` } as React.CSSProperties} /><b>{s.left || "full"}</b>
            </li>
          ))}
        </ul>
        <div className="pick">
          {shop.status === "open" && (here ? <p className="youre">You are here</p> : (
            <form action={async () => { "use server"; await requireStaff(); await switchShop(shop.id); redirect("/staff"); }}>
              <button className="btn sm" aria-label={`Open shop ${name}`}>Work at this shop</button>
            </form>
          ))}
          {owner && shop.status !== "open" && <form action={setShopStatus.bind(null, shop.id, "open")}><button className="btn main sm">Open for bookings</button></form>}
          {owner && shop.status === "open" && <form action={setShopStatus.bind(null, shop.id, "closed")}><button className="btn ghost sm">Pause bookings</button></form>}
          {/* only from paused, so one slip can't close a shop for good */}
          {owner && shop.status === "closed" && <form action={setShopStatus.bind(null, shop.id, "inactive")}><button className="btn ghost sm">Close for good</button></form>}
        </div>
      </div>
      <Reveal name="place" label="How to find it">
        <div className="way">
          <p><span className="muted">Start at</span><strong>{shop.landmark}</strong></p>
          <ol>{shop.directions.split(/(?<=\.)\s+/).map((step) => <li key={step}>{step}</li>)}</ol>
          <p><span className="muted">{shop.closed_weekdays.length ? "Open" : "Open every day"}</span><strong>{hoursText(shop)}{shop.closed_weekdays.length > 0 && `, closed ${shop.closed_weekdays.map((d) => weekdays[d - 1]).join(" and ")}`}</strong></p>
          <div className="pick">
            <a className="act" href={mapLink(shop)} target="_blank" rel="noopener noreferrer" aria-label={`Map directions to ${name}`}>Open map</a>
            <Share name={name} text={directionsText(shop)} />
          </div>
        </div>
      </Reveal>
    </article>
  );
}
