import { redirect } from "next/navigation";
import { directionsText, mapLink } from "@/lib/cities";
import { requireStaff } from "@/lib/staff";
import { hoursText, roomFor } from "@/lib/stats";
import { weather, type Weather } from "@/lib/weather";
import CountUp from "../count-up";
import Decode from "../decode";
import { allSizes, currentShop, shops, usedByShop, type Shop } from "../data";
import { switchShop } from "../places";
import Reveal from "../reveal";
import Share from "../share";
import Shell from "../shell";
import Sort from "../sort";

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const metadata = { title: "Locations: Wekabag", robots: { index: false } };

export default async function Locations() {
  const staff = await requireStaff();
  const [all, current, used, sizes] = await Promise.all([shops(), currentShop(), usedByShop(), allSizes()]);
  const skies = await weather(all);
  return (
    <Shell staff={staff}>
      <div className="page wide">
        <h1><Decode>Locations and directions</Decode></h1>
        <div className="cities">
          {[...new Set(all.map((s) => s.city))].map((city) => (
            <section key={city}>
              <h2>{city}</h2>
              <Sort name={`shops-${city.toLowerCase().replace(/\W/g, "-")}`} className="shops" items={all.filter((s) => s.city === city).map((s) => ({
                id: String(s.id), label: s.name,
                node: <Place shop={s} sky={skies.get(s.id)} free={Math.max(s.total_space - (used.get(s.id) ?? 0), 0)} room={sizes.filter((z) => z.location_id === s.id)} here={s.id === current.id} />,
              }))} />
            </section>
          ))}
        </div>
      </div>
    </Shell>
  );
}

/** What staff need at a glance stays in view; how to get there slides down when asked for. Opening one closes the last. */
function Place({ shop, sky, free, room, here }: { room: { name: string; space: number }[]; shop: Shop; sky?: Weather; free: number; here: boolean }) {
  const name = `${shop.name}, ${shop.city}`;
  return (
    <article className={here ? "card spot here" : "card spot"}>
      <div className="head">
        <div><h3 className="num">{shop.name}</h3><p className="muted">{shop.address}</p></div>
        {sky && <p className="sky" title={sky.measured ? "Measured at the nearest airport" : "Estimate"}><b><CountUp value={`${sky.degrees}°`} /></b><span className="muted">{sky.label}{sky.measured ? "" : ", estimate"}</span></p>}
      </div>
      <div className="room">
        <p><strong><CountUp value={free} /></strong> <span>of {shop.total_space} spaces free</span></p>
        {here ? <p className="youre">You are here</p> : (
          <form action={async () => { "use server"; await requireStaff(); await switchShop(shop.id); redirect("/staff"); }}>
            <button className="act" aria-label={`Open shop ${name}`}>Open shop ›</button>
          </form>
        )}
        <p className="muted fits"><CountUp value={roomFor(free, room)} /></p>
        <i aria-hidden="true"><b style={{ width: `${(free / shop.total_space) * 100}%` }} /></i>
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
