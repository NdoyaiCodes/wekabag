import Link from "next/link";
import { db } from "@/lib/server";
import { publicDemoAccess } from "@/lib/staff";

type Run = {
  id: string;
  started_at: string;
  ends_at: string;
  target_bookings: number;
  created_bookings: number;
  status: "running" | "paused";
};
type Shift = {
  id: number;
  starts_at: string;
  ends_at: string;
  staff: { name: string; role: "staff" | "owner" };
  locations: { name: string };
};

const dateTime = (value: string) => new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Nairobi", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
}).format(new Date(value));

async function loadRoster() {
  if (!publicDemoAccess) return { run: null, shifts: [] as Shift[] };
  const runs = await db<Run[]>("demo_simulation_runs?select=id,started_at,ends_at,target_bookings,created_bookings,status&order=started_at.desc&limit=1");
  const run = runs[0] ?? null;
  if (!run) return { run, shifts: [] as Shift[] };
  const shifts = await db<Shift[]>(
    `demo_shifts?simulation_run_id=eq.${run.id}&select=id,starts_at,ends_at,staff(name,role),locations(name)&order=starts_at.asc&limit=30`,
  );
  return { run, shifts };
}

export async function ShiftRoster({ compact = false }: { compact?: boolean }) {
  const { run, shifts } = await loadRoster();
  if (!publicDemoAccess) return null;

  const now = Date.now();
  const visible = compact
    ? shifts.filter((shift) => Date.parse(shift.ends_at) > now).slice(0, 4)
    : shifts;

  return (
    <section className="card">
      <h2>
        Scheduled shifts
        {run && <span className="r">{run.status === "running" && Date.parse(run.ends_at) > now ? "Live demo" : "Paused"}</span>}
      </h2>
      {run ? (
        <>
          <p className="muted">
            {run.created_bookings} of {run.target_bookings} demo bookings ·
            {" "}{run.status === "running" && Date.parse(run.ends_at) > now ? `ends ${dateTime(run.ends_at)}` : `ran ${dateTime(run.started_at)}`}
          </p>
          <div className="scroll">
            <table>
              <thead><tr><th>Team member</th><th>Role</th><th>Shop</th><th>Shift</th><th>Status</th></tr></thead>
              <tbody>
                {visible.map((shift) => {
                  const start = Date.parse(shift.starts_at), end = Date.parse(shift.ends_at);
                  const status = start <= now && end > now ? "On shift" : start > now ? "Upcoming" : "Finished";
                  return (
                    <tr key={shift.id}>
                      <td>{shift.staff.name}</td>
                      <td>{shift.staff.role === "owner" ? "Admin" : "Staff"}</td>
                      <td>{shift.locations.name}</td>
                      <td>{dateTime(shift.starts_at)}–{new Intl.DateTimeFormat("en-GB", {
                        timeZone: "Africa/Nairobi", hour: "2-digit", minute: "2-digit",
                      }).format(new Date(shift.ends_at))}</td>
                      <td><span className={`chip ${status === "On shift" ? "ok" : status === "Finished" ? "done" : ""}`}>{status}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {visible.length === 0 && <p className="muted">No upcoming shifts in this run.</p>}
          {compact && <Link href="/staff/shifts">Full shift roster</Link>}
        </>
      ) : <p className="muted">The roster appears here when the 48-hour demo run starts.</p>}
    </section>
  );
}
