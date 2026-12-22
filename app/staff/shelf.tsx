import Link from "next/link";

type Use = { id: number; name: string; shelves: number; used: number; bags: { code: string; name: string; tag: string | null; moved: boolean }[] };

/** One numbered square per shelf space, a row for each size. A filled square opens that customer's booking. */
export default function Shelf({ use }: { use: Use[] }) {
  return (
    <div className="shelves">
      {use.filter((s) => s.shelves > 0).map((s) => (
        <section key={s.id} aria-label={`${s.name} shelves, ${s.used} of ${s.shelves} used`}>
          <h3>{s.name} <span className="muted">{s.used} of {s.shelves}</span></h3>
          <div className="shelf">
            {Array.from({ length: s.shelves }, (_, i) => {
              const spot = `${s.name[0]}${i + 1}`, bag = s.bags[i];
              if (!bag) return <i key={spot} title={`${spot}, free`}>{spot}</i>;
              const label = `${spot}: ${bag.name}, tag ${bag.tag ?? "none"}${bag.moved ? ", smaller bag moved up" : ""}`;
              return <Link key={spot} href={`/staff/b/${bag.code}`} className={bag.moved ? "f moved" : "f"} aria-label={label} title={label}>{spot}</Link>;
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
