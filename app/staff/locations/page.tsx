import { redirect } from "next/navigation";
import { directionsText, mapLink } from "@/lib/cities";
import { requireStaff } from "@/lib/staff";
import { weather } from "@/lib/weather";
import { currentShop, shops } from "../data";
import { switchShop } from "../places";
import Share from "../share";
import Shell from "../shell";

export const metadata = { title: "Locations: Wekabag", robots: { index: false } };

export default async function Locations() {
  const staff = await requireStaff();
  const [all, current] = await Promise.all([shops(), currentShop()]);
  const skies = await weather(all);
  return (
    <Shell staff={staff}>
      <div className="page wide">
        <h1>Locations and directions</h1>
        <div className="cities">
          {[...new Set(all.map((s) => s.city))].map((city) => (
            <section key={city}>
              <h2>{city}</h2>
              {all.filter((s) => s.city === city).map((s) => (
                <article key={s.id} className="card">
                  <h3>{s.name}</h3>
                  <p className="muted">{s.address}{skies.get(s.id) && ` · ${skies.get(s.id)!.degrees}°C, ${skies.get(s.id)!.label}`}</p>
                  <p>{s.directions}</p>
                  <div className="pick">
                    <a className="act" href={mapLink(s)} target="_blank" rel="noopener noreferrer" aria-label={`Map directions to ${s.name}, ${city}`}>Map directions</a>
                    <Share name={`${s.name}, ${city}`} text={directionsText(s)} />
                    {s.id === current.id ? <strong>You are here</strong> : (
                      <form action={async () => { "use server"; await switchShop(s.id); redirect("/staff"); }}>
                        <button className="act" aria-label={`Open ${s.name}, ${city}`}>Open shop</button>
                      </form>
                    )}
                  </div>
                </article>
              ))}
            </section>
          ))}
        </div>
      </div>
    </Shell>
  );
}
