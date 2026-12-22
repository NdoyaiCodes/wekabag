// Custody: each bag's status and history, partial collection, no double release, incidents. Throwaway database.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDb } from "./db.mjs";

const owner = "00000000-0000-4000-8000-0000000000c1";
const sam = "00000000-0000-4000-8000-0000000000c2"; // staff at this shop
let db, shop, other, small;

before(async () => {
  db = await freshDb();
  await db.exec(`insert into auth.users values ('${owner}'), ('${sam}');
    insert into public.staff (user_id, name, role) values ('${owner}', 'Owner', 'owner'), ('${sam}', 'Sam', 'staff');`);
  const loc = async (name) => (await db.query(`insert into public.locations (name, total_space, opens_at, closes_at, city, address, landmark, directions)
    values ($1, 20, '00:00', '23:59', 'Nairobi', 'Road', 'Mark', 'Walk') returning id`, [name])).rows[0].id;
  shop = await loc("Care shop");
  other = await loc("Other shop");
  await db.query("insert into public.staff_locations values ($1, $2)", [sam, shop]);
  small = (await db.query("insert into public.bag_sizes (location_id, name, hourly_price, space, shelves, rank) values ($1, 'Small', 50, 1, 10, 1) returning id", [shop])).rows[0].id;
});
after(() => db.close());

/** A paid, confirmed booking at the shop with `n` small bags; returns its id and bag ids. */
async function paid(n = 2) {
  const id = (await db.query(`insert into public.bookings (code, location_id, customer_name, phone, drop_at, pick_at, status, total)
    values (upper(substr(md5(random()::text), 1, 8)), $1, 'T', '+254000000001', now(), now() + interval '3 hours', 'confirmed', 100) returning id`, [shop])).rows[0].id;
  for (let i = 0; i < n; i++) await db.query("insert into public.booking_bags (booking_id, bag_size_id, hourly_price) values ($1, $2, 0)", [id, small]);
  await db.query("insert into public.payments (booking_id, amount, method, status) values ($1, 100, 'online', 'paid')", [id]);
  const bags = (await db.query("select id from public.booking_bags where booking_id = $1 order by id", [id])).rows.map((r) => Number(r.id));
  return { id, bags };
}
const checkIn = async (id, bags, tags, count = bags.length) => (await db.query("select public.check_in($1, $2, $3, '{}', $4) r",
  [id, sam, Object.fromEntries(bags.map((b, i) => [b, tags[i]])), count])).rows[0].r;
const release = async (id, bags, verified = "ticket_qr", who = sam) =>
  (await db.query("select public.release_bags($1, $2, $3, $4, null) r", [id, who, bags, verified])).rows[0].r;
const status = async (id) => (await db.query("select status from public.bookings where id = $1", [id])).rows[0].status;

test("the bag count must match before check-in, and the mismatch is recorded", async () => {
  const { id, bags } = await paid(2);
  assert.equal((await checkIn(id, bags, ["C1", "C2"], 3)).error, "count_more");
  assert.equal((await checkIn(id, bags, ["C1", "C2"], 1)).error, "count_fewer");
  assert.equal((await db.query("select count(*)::int n from public.events where booking_id = $1 and action = 'count_mismatch'", [id])).rows[0].n, 2);
  assert.equal(await status(id), "confirmed");
});

test("bags go out one by one; a released bag can't be released again; the booking ends with the last bag", async () => {
  const { id, bags } = await paid(2);
  assert.deepEqual(await checkIn(id, bags, ["T1", "T2"]), { ok: true });
  assert.equal((await release(id, [bags[0]], null)).error, "verify"); // no release without saying how the customer was checked
  assert.deepEqual(await release(id, [bags[0]], "id_document"), { ok: true, left: 1 });
  assert.equal(await status(id), "stored");
  assert.equal((await release(id, [bags[0]])).error, "already_released");
  assert.equal((await release(id, [bags[1], 999999])).error, "already_released"); // another booking's or made-up bag
  assert.deepEqual(await release(id, [bags[1]]), { ok: true, left: 0 });
  assert.equal(await status(id), "collected");
  assert.equal((await release(id, [bags[1]])).error, "not_stored");
  const history = (await db.query("select action, verified_by from public.custody_events where booking_id = $1 order by id", [id])).rows;
  assert.deepEqual(history.map((h) => `${h.action}:${h.verified_by ?? ""}`), ["checked_in:", "checked_in:", "released:id_document", "released:ticket_qr"]);
});

test("a tag is unique among bags in care, is freed when its bag leaves, and never changes once in", async () => {
  const one = await paid(1);
  const two = await paid(1);
  await checkIn(one.id, one.bags, ["X9"]);
  assert.equal((await checkIn(two.id, two.bags, ["x9"])).error, "tag_taken");
  await assert.rejects(db.query("update public.booking_bags set tag = 'Y1' where id = $1", [one.bags[0]]), /keeps its tag/);
  await assert.rejects(db.query("update public.booking_bags set status = 'expected' where id = $1", [one.bags[0]]), /cannot go/);
  await assert.rejects(db.query("delete from public.booking_bags where id = $1", [one.bags[0]]), /never deleted/);
  await assert.rejects(db.query("delete from public.custody_events where booking_id = $1", [one.id]), /append-only/);
  await release(one.id, one.bags);
  assert.deepEqual(await checkIn(two.id, two.bags, ["X9"]), { ok: true });
});

test("incidents: staff report at their shop only; only the owner resolves, with a note; photos are capped", async () => {
  const { id, bags } = await paid(1);
  const report = (who, loc, booking = id, bag = bags[0]) => db.query(
    "select public.report_incident($1, $2, $3, $4, 'damage', 'critical', now(), 'Handle torn on arrival', 'Told the customer') r", [who, loc, booking, bag]);
  const made = (await report(sam, shop)).rows[0].r;
  assert.ok(made.id);
  await assert.rejects(report(sam, other, null, null), /not allowed/);
  assert.equal((await report(owner, other)).rows[0].r.error, "booking"); // a booking from another shop
  await assert.rejects(db.query("select public.update_incident($1, $2, 'resolved', null, 'Paid for repair')", [sam, made.id]), /not allowed/);
  assert.equal((await db.query("select public.update_incident($1, $2, 'resolved', null, '') r", [owner, made.id])).rows[0].r.error, "resolution");
  assert.equal((await db.query("select public.update_incident($1, $2, 'resolved', $1, 'Paid for repair') r", [owner, made.id])).rows[0].r.ok, true);
  const photo = (n) => db.query("select public.add_incident_photo($1, $2, $3, 'image/jpeg') r", [sam, made.id, `${made.id}/00000000-0000-4000-8000-00000000000${n}.jpg`]);
  await assert.rejects(db.query("select public.add_incident_photo($1, $2, '../../etc/passwd', 'image/jpeg')", [owner, made.id]));
  for (let n = 1; n <= 5; n++) assert.equal((await photo(n)).rows[0].r.ok, true);
  assert.equal((await photo(6)).rows[0].r.error, "too_many");
  assert.equal((await db.query("select count(*)::int n from public.audit_logs where target = $1", [`incident:${made.id}`])).rows[0].n, 2);
});

test("owner override needs the owner and a written reason; staff can't use it", async () => {
  const { id, bags } = await paid(2);
  await checkIn(id, bags, ["O1", "O2"]);
  assert.equal((await release(id, [bags[0]], "owner_override")).error, "override"); // staff
  const owned = async (note) => (await db.query("select public.release_bags($1, $2, $3, 'owner_override', $4) r", [id, owner, [bags[0]], note])).rows[0].r;
  assert.equal((await owned("brother")).error, "reason");
  assert.deepEqual(await owned("Her brother, with her call and photo"), { ok: true, left: 1 });
});

test("a missing bag frees its shelf, opens a critical incident, keeps the booking open, and can be found again", async () => {
  const { id, bags } = await paid(2);
  await checkIn(id, bags, ["M1", "M2"]);
  const peak = async () => (await db.query("select public.shelf_peak($1, $2, now(), now() + interval '1 hour', null) n", [shop, small])).rows[0].n;
  const before = await peak();
  const lost = (await db.query("select public.mark_bag_missing($1, $2, 'Not on shelf S4') r", [sam, bags[0]])).rows[0].r;
  assert.ok(lost.incident);
  assert.equal(await peak(), before - 1);
  const inc = (await db.query("select category, severity from public.incidents where id = $1", [lost.incident])).rows[0];
  assert.deepEqual(inc, { category: "missing", severity: "critical" });
  assert.deepEqual(await release(id, [bags[1]]), { ok: true, left: 1 }); // the missing bag keeps the booking open
  assert.equal(await status(id), "stored");
  assert.equal((await release(id, [bags[0]])).error, "already_released"); // can't hand over a bag we don't have
  assert.equal((await db.query("select public.mark_bag_found($1, $2) r", [sam, bags[0]])).rows[0].r.ok, true);
  assert.deepEqual(await release(id, [bags[0]]), { ok: true, left: 0 });
  assert.equal(await status(id), "collected");
});

test("condition notes go on the bag and into its history", async () => {
  const { id, bags } = await paid(1);
  assert.equal((await db.query("select public.note_bag($1, $2, 'Scratched corner') r", [sam, bags[0]])).rows[0].r.ok, true);
  await checkIn(id, bags, ["N1"]);
  await db.query("select public.note_bag($1, $2, 'Wheel loose') r", [sam, bags[0]]);
  assert.equal((await db.query("select condition_note from public.booking_bags where id = $1", [bags[0]])).rows[0].condition_note, "Wheel loose");
  assert.equal((await db.query("select count(*)::int n from public.custody_events where bag_id = $1 and action = 'noted'", [bags[0]])).rows[0].n, 1);
  await assert.rejects(db.query("select public.note_bag($1, $2, 'x y z')", ["00000000-0000-4000-8000-0000000000ff", bags[0]]), /not allowed/);
});
