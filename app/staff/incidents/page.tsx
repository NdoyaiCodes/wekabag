import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { dayAndTime, fieldTime } from "@/lib/stats";
import { currentShop } from "../data";
import Shell from "../shell";
import { ManageForm, ReportForm } from "./form";
import { categories, severities, statuses } from "./labels";

export const metadata = { title: "Incidents: Wekabag", robots: { index: false } };

type Incident = {
  id: number; category: keyof typeof categories; severity: keyof typeof severities; status: keyof typeof statuses;
  observed_at: string; description: string; action_taken: string | null; resolution: string | null; owner_id: string | null;
  bookings: { code: string } | null; incident_photos: { id: number }[];
};

export default async function Incidents({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  const staff = await requireStaff();
  const shop = await currentShop();
  const asked = (await searchParams).b?.toUpperCase();
  const code = asked && /^[0-9A-F]{8}$/.test(asked) ? asked : undefined;
  const [booking] = code
    ? await db<{ booking_bags: { id: number; tag: string | null; bag_sizes: { name: string } }[] }[]>(
      `bookings?code=eq.${code}&location_id=eq.${shop.id}&select=booking_bags(id,tag,bag_sizes(name))`)
    : [];
  // shortcut: the newest 100 at this shop, add paging when a shop has more
  const incidents = await db<Incident[]>(
    `incidents?location_id=eq.${shop.id}&select=id,category,severity,status,observed_at,description,action_taken,resolution,owner_id,bookings(code),incident_photos(id)&order=created_at.desc&limit=100`);
  const open = incidents.filter((i) => i.status !== "resolved" && i.status !== "closed");
  const order = (i: Incident) => (i.status === "closed" || i.status === "resolved" ? 9 : 3 - Object.keys(severities).indexOf(i.severity));
  return (
    <Shell staff={staff} active="incidents">
      <div className="page wide">
        <div className="head"><h1>Incidents</h1><span className="muted">{shop.name}, {shop.city} · {open.length} open</span></div>
        <div className="cols">
          <section className="card">
            <h2>Report a problem</h2>
            <ReportForm code={booking ? code : undefined} now={fieldTime(Date.now())}
              bags={(booking?.booking_bags ?? []).map((b, i) => ({ id: b.id, label: `Bag ${i + 1}: ${b.bag_sizes.name}${b.tag ? `, tag ${b.tag}` : ""}` }))} />
          </section>
          <section>
            {incidents.length ? [...incidents].sort((a, b) => order(a) - order(b)).map((i) => (
              <article key={i.id} className={`card incident ${i.severity}`}>
                <p className="muted">INC-{String(i.id).padStart(4, "0")} · {dayAndTime(i.observed_at)}{i.bookings ? ` · booking ${i.bookings.code}` : ""}</p>
                <h3>{categories[i.category]} <span className={`badge${i.severity === "critical" || i.severity === "high" ? " red" : ""}`}>{severities[i.severity]}</span> <span className="muted">{statuses[i.status]}</span></h3>
                <p>{i.description}</p>
                {i.action_taken && <p className="muted">Done straight away: {i.action_taken}</p>}
                {i.incident_photos.length > 0 && (
                  <div className="photos">{i.incident_photos.map((p, n) => (
                    <a key={p.id} href={`/staff/incidents/photo/${p.id}`} target="_blank" rel="noopener"><img src={`/staff/incidents/photo/${p.id}`} alt={`Photo ${n + 1} for this incident`} loading="lazy" /></a>
                  ))}</div>
                )}
                {i.resolution && <p className="muted">What was done: {i.resolution}</p>}
                {staff.role === "owner" && i.status !== "closed" && <ManageForm id={i.id} status={i.status} resolution={i.resolution} mine={i.owner_id === staff.user_id} />}
              </article>
            )) : <p className="muted">No incidents at this shop. Good.</p>}
          </section>
        </div>
      </div>
    </Shell>
  );
}
