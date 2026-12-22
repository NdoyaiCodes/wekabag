// The owner's overview: every shop and every shilling on one screen.
import { db } from "@/lib/server";
import Link from "next/link";
import { dayKey, isOpen, ksh, lastDays, live, nextDays, overdue } from "@/lib/stats";
import CountUp from "./count-up";
import { allSizes, network, shops } from "./data";

const methods: Record<string, string> = { mpesa: "M-Pesa", airtel: "Airtel Money", card: "Card", location: "Cash at shop", online: "Online" };
const short = (key: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${key}T00:00Z`));
const percent = (part: number, all: number) => (all ? Math.round((part / all) * 100) : 0);

/** A thin line over a grid; the figures are also in the label for screen readers. */
function Line({ values, label }: { values: number[]; label: string }) {
  const max = Math.max(...values, 1);
  const points = values.map((v, i) => `${(i / Math.max(values.length - 1, 1)) * 300},${76 - (v / max) * 68}`).join(" ");
  return (
    <svg className="line" viewBox="0 0 300 80" preserveAspectRatio="none" role="img" aria-label={label}>
      <defs><linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" className="stop1" /><stop offset="1" className="stop2" /></linearGradient></defs>
      {[20, 40, 60].map((y) => <line key={y} x1="0" x2="300" y1={y} y2={y} vectorEffect="non-scaling-stroke" />)}
      <polygon points={`0,80 ${points} 300,80`} />
      <polyline points={points} pathLength={1} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** A small line under a figure: how it moved over the last two weeks. */
function Spark({ values }: { values: number[] }) {
  const max = Math.max(...values, 1);
  const points = values.map((v, i) => `${(i / Math.max(values.length - 1, 1)) * 100},${22 - (v / max) * 20}`).join(" ");
  return <svg className="spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><polyline points={points} vectorEffect="non-scaling-stroke" /></svg>;
}

export default async function Overview() {
  const now = Date.now();
  const today = dayKey(now);
  const yesterday = dayKey(now - 864e5);
  const [all, sizes, { rows, money, refunds, counts }, critical] = await Promise.all([shops(), allSizes(), network(now),
    db<{ id: number; location_id: number }[]>("incidents?severity=eq.critical&status=in.(open,under_review,awaiting_customer)&select=id,location_id&limit=99").catch(() => [])]);
  const size = new Map(sizes.map((s) => [s.id, s]));
  const spaces = (b: { booking_bags: { bag_size_id: number }[] }) => b.booking_bags.reduce((n, bag) => n + (size.get(bag.bag_size_id)?.space ?? 1), 0);

  const stored = rows.filter((b) => b.status === "stored");
  const late = stored.filter((b) => overdue(b as never, now));
  const takenOn = (day: string, shop?: number) => money.filter((p) => dayKey(p.paid_at) === day && (shop === undefined || p.bookings.location_id === shop)).reduce((n, p) => n + p.amount, 0);
  const taken = takenOn(today);
  const before = takenOn(yesterday);
  const goal = all.reduce((n, s) => n + (s.daily_goal ?? 0), 0);
  const bagsIn = stored.reduce((n, b) => n + b.booking_bags.length, 0);
  const names = [...new Set(sizes.map((s) => s.name))];
  const bySize = names.map((name) => [name, stored.reduce((n, b) => n + b.booking_bags.filter((bag) => size.get(bag.bag_size_id)?.name === name).length, 0)] as const);
  const madeToday = rows.filter((b) => dayKey(b.created_at) === today && b.status !== "expired" && (b.status !== "held" || live(b as never, now)));
  const online = madeToday.filter((b) => b.source !== "walk_in").length;
  const totalSpace = all.reduce((n, s) => n + s.total_space, 0);
  const usedAt = (shop: number) => stored.filter((b) => b.location_id === shop).reduce((n, b) => n + spaces(b), 0);
  const used = all.reduce((n, s) => n + usedAt(s.id), 0);
  // the newest count of each shop today
  const latest = new Map<number, { expected: number; counted: number }>();
  for (const c of counts) if (!latest.has(c.location_id)) latest.set(c.location_id, c);
  const variances = all.flatMap((s) => { const c = latest.get(s.id); return c && c.counted !== c.expected ? [{ shop: s, ...c }] : []; });
  const alerts = late.length + refunds.length + variances.length + critical.length;

  const days = lastDays(now, 30);
  const trend = days.map((d) => takenOn(d));
  const month = trend.reduce((a, b) => a + b, 0);
  const week = trend.slice(-7).reduce((a, b) => a + b, 0), weekBefore = trend.slice(-14, -7).reduce((a, b) => a + b, 0);
  const sums = new Map<string, number>();
  for (const p of money) sums.set(methods[p.method] ?? p.method, (sums.get(methods[p.method] ?? p.method) ?? 0) + p.amount);
  const split = [...sums].sort((a, b) => b[1] - a[1]);
  const ahead = nextDays(now).map((d) => [d, rows.filter((b) => live(b as never, now) && b.status !== "stored" && dayKey(b.drop_at) === d).reduce((n, b) => n + b.booking_bags.length, 0)] as const);
  const shopName = (id: number) => all.find((s) => s.id === id)?.name ?? "A shop";

  return (
    <div className="overview">
      <h1 className="sr-only">All shops</h1>
      <section className="kpis" aria-label="Today across all shops">
        <Link href="/staff/reports" className="kpi">
          <h2><i>01</i> Today&apos;s takings</h2>
          <p className="big">KSh <CountUp value={taken} /></p>
          <p className="mono">of {ksh(goal)} goal</p>
          <p className={before ? taken >= before ? "mono up" : "mono down" : "mono"}>{before ? `${taken >= before ? "↑" : "↓"} ${Math.abs(percent(taken - before, before))}% vs yesterday` : "Nothing taken yesterday"}</p>
          <Spark values={trend.slice(-14)} />
        </Link>
        <Link href="/staff/bookings?view=stored" className="kpi">
          <h2><i>02</i> Total bags stored</h2>
          <p className="big"><CountUp value={bagsIn} /> <small>bags</small></p>
          <p className="mono">{bySize.map(([n, c]) => `${c} ${n}`).join(" · ")}</p>
          <p className="mono">{stored.length} bookings in storage</p>
        </Link>
        <div className="kpi">
          <h2><i>03</i> Today&apos;s bookings</h2>
          <p className="big"><CountUp value={madeToday.length} /> <small>bookings</small></p>
          <p className="mono">{online} online · {madeToday.length - online} walk-in</p>
        </div>
        <div className="kpi">
          <h2><i>04</i> Free space</h2>
          <p className="big"><CountUp value={totalSpace - used} /> <small>/ {totalSpace}</small></p>
          <span className="bar"><i style={{ "--w": `${Math.min(100, percent(totalSpace - used, totalSpace))}%` } as React.CSSProperties} /></span>
          <p className="mono">{percent(totalSpace - used, totalSpace)}% free across {new Set(all.map((s) => s.city)).size} cities</p>
        </div>
        <Link href="/staff/alerts" className={alerts ? "kpi hot" : "kpi"}>
          <h2><i>05</i> Needs you</h2>
          <p className="big"><CountUp value={alerts} /> <small>alerts</small></p>
          <p className="mono">{late.length} overdue · {refunds.length} refunds · {variances.length} cash{critical.length ? ` · ${critical.length} critical` : ""}</p>
        </Link>
      </section>

      <section className="panel trend" aria-label="Revenue trend">
        <h2><i>06</i> Takings, last 30 days <span className="r">Total {ksh(month)}{weekBefore ? ` · last 7 days ${week >= weekBefore ? "↑" : "↓"} ${Math.abs(percent(week - weekBefore, weekBefore))}%` : ""}</span></h2>
        <Line values={trend} label={`Takings for the last 30 days, from ${ksh(trend[0])} on ${short(days[0])} to ${ksh(trend.at(-1)!)} today`} />
        <dl>
          <div><dt>How people paid</dt><dd>{split.length ? split.map(([n, v]) => `${n} ${percent(v, split.reduce((t, x) => t + x[1], 0))}%`).join(" · ") : "No payments yet"}</dd></div>
          <div><dt>Bags by size</dt><dd>{bySize.map(([n, c]) => `${n} ${percent(c, bagsIn)}%`).join(" · ")}</dd></div>
          <div><dt>Next 7 days</dt><dd>{ahead.map(([d, n]) => `${short(d)}: ${n}`).join(" · ")} bags arriving</dd></div>
        </dl>
      </section>

      <section className="panel crit" aria-label="Critical alerts">
        <h2><i>07</i> Needs you now <span className="r">{alerts} {alerts === 1 ? "thing" : "things"}</span></h2>
        <ul>
          {variances.map((v) => (
            <li key={`c${v.shop.id}`}><div><b>Cash short at {v.shop.name}</b><span>{v.shop.name} counted {ksh(v.counted)}, expected {ksh(v.expected)} ({v.counted > v.expected ? "+" : "−"}{ksh(Math.abs(v.counted - v.expected))})</span></div><Link className="btn sm" href="/staff/reports">Check</Link></li>
          ))}
          {critical.length > 0 && <li className="bad"><Link href="/staff/incidents"><b>{critical.length} critical incident{critical.length === 1 ? "" : "s"}</b><span>Open the Incidents page</span></Link></li>}
          {refunds.slice(0, 2).map((r) => (
            <li key={r.code}><Link href={`/staff/b/${r.code}`}><b>Refund owed · {ksh(r.payments.reduce((n, p) => n + p.amount, 0))}</b><span>{r.code} · {r.customer_name} · {shopName(r.location_id)}</span></Link></li>
          ))}
          {all.filter((s) => late.some((b) => b.location_id === s.id)).map((s) => (
            <li key={`o${s.id}`} className="bad"><Link href="/staff/alerts"><b>{late.filter((b) => b.location_id === s.id).length} late pick-up{late.filter((b) => b.location_id === s.id).length === 1 ? "" : "s"}</b><span>{s.name}, {s.city}</span></Link></li>
          ))}
          {alerts === 0 && <li className="calm"><b>All clear</b><span>No refunds, late bags or cash differences.</span></li>}
        </ul>
      </section>

      <section className="panel matrix" aria-label="Shop performance and capacity">
        <h2><i>08</i> Every shop <Link href="/staff/locations">Shops</Link></h2>
        <div className="scroll">
          <table>
            <thead><tr><th>#</th><th>Shop</th><th>Space used</th><th>Bags in</th><th>Today (KSh)</th><th>Late</th><th>Status</th></tr></thead>
            <tbody>
              {all.map((s, i) => {
                const lateHere = late.filter((b) => b.location_id === s.id).length;
                const status = latest.get(s.id) && variances.some((v) => v.shop.id === s.id) ? "Cash alert" : isOpen(s, now) ? "Open" : "Closed";
                return (
                  <tr key={s.id}>
                    <td>{String(i + 1).padStart(2, "0")}</td>
                    <td>{s.name} <span className="faint">{s.city}</span></td>
                    <td><span className="meter"><i style={{ "--w": `${Math.min(100, percent(usedAt(s.id), s.total_space))}%` } as React.CSSProperties} /></span>{usedAt(s.id)}/{s.total_space}</td>
                    <td>{stored.filter((b) => b.location_id === s.id).reduce((n, b) => n + b.booking_bags.length, 0)}</td>
                    <td>{takenOn(today, s.id).toLocaleString("en-GB")}</td>
                    <td className={lateHere ? "warn" : ""}>{lateHere}</td>
                    <td><span className={`chip ${status === "Cash alert" ? "warn" : status === "Closed" ? "done" : "ok"}`}>{status}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel manage" aria-label="Management">
        <h2><i>09</i> Manage</h2>
        <Link href="/staff/account#Shop"><b>Shop settings</b><span>Hours, hourly prices, daily goal</span></Link>
        <Link href="/staff/account#Messages"><b>WhatsApp templates</b><span>Messages for each step</span></Link>
        <Link href="/staff/account#Team"><b>Team</b><span>Add, lock out or sign out staff</span></Link>
        <Link href="/staff/admin"><b>Admin</b><span>Problems to check, message log, customer records</span></Link>
        <a href="/staff/reports/export"><b>Export bookings</b><span>Spreadsheet (CSV) for the chosen shop</span></a>
      </section>
    </div>
  );
}
