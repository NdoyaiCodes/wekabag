// Invented demo data for one shop: a month of ordinary days, then today's real situations, good and bad.
// Every name and number is made up. Phones use the +254 000 range, which no real line has.
// docs/12-one-shop-and-alerts.md describes the situations; each one below is labelled with the same words.

const H = 36e5, DAY = 864e5, NAIROBI = 3 * H;

export function demoShop(now = Date.now()) {
  let seed = 20261222;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const iso = (t) => new Date(t).toISOString();
  const midnight = (t) => Math.floor((t + NAIROBI) / DAY) * DAY - NAIROBI; // the start of that day in Nairobi
  const today = midnight(now);
  const at = (day, hours) => day + hours * H; // hours after midnight in Nairobi, e.g. 13.5 is 13:30
  const hourNow = (now - today) / H;
  const open = 7, close = 22;
  const clamp = (t) => Math.min(Math.max(t, at(midnight(t), open)), at(midnight(t), close - 0.25));

  const shop = {
    id: 1, name: "Nairobi CBD", city: "Nairobi", address: "Moi Avenue", landmark: "Kenya National Archives",
    directions: "From the National Archives, walk north on Moi Avenue for 2 minutes. Look for the blue sign on your right.",
    lat: -1.285, lng: 36.826, opens_at: "07:00:00", closes_at: "22:00:00", closed_weekdays: [], daily_goal: 10000, day_hours: 8,
    total_space: 53, status: "open", thanks_note: "Thank you for trusting me with your bags. Enjoy your day.",
  };
  const sizes = [
    { id: 1, location_id: 1, name: "Small", hourly_price: 50, space: 1, shelves: 25, rank: 1 },
    { id: 2, location_id: 1, name: "Medium", hourly_price: 80, space: 1, shelves: 18, rank: 2 },
    { id: 3, location_id: 1, name: "Large", hourly_price: 120, space: 1, shelves: 10, rank: 3 },
  ];
  const sizeOf = (id) => sizes.find((s) => s.id === id);
  const first = ["Amina", "Brian", "Chebet", "David", "Emma", "Faith", "George", "Hassan", "Ines", "James", "Kiprop", "Lena", "Mwangi", "Njeri",
    "Otieno", "Priya", "Rose", "Sam", "Tom", "Wanjiku", "Yusuf", "Zawadi", "Lucas", "Mia", "Achieng", "Baraka", "Daniel", "Grace", "Kamau", "Sofia", "Wambui", "Juma", "Leila", "Peter", "Akinyi", "Noah"];
  const someone = () => `${pick(first)} ${String.fromCharCode(65 + Math.floor(rnd() * 26))}.`;
  let phoneNo = 3000, bagNo = 1, eventNo = 1, tagNo = 1;
  const phone = () => `+254000${String(phoneNo++).padStart(6, "0")}`;
  const code = () => Array.from({ length: 8 }, () => "0123456789ABCDEF"[Math.floor(rnd() * 16)]).join("");
  const charged = (hours, day) => Math.floor(hours / 24) * day + Math.min(hours % 24, day);

  const bookings = [];
  /** One booking. bags are size ids; extra fields override the defaults. */
  function book({ name = someone(), tel = phone(), drop, pick: until, bags, status, pay = "online", source, staff = "Joy", ...extra }) {
    const hours = Math.max(1, Math.ceil((until - drop) / H));
    const hourly = bags.reduce((n, id) => n + sizeOf(id).hourly_price, 0);
    const total = hourly * charged(hours, 8);
    const made = extra.created_at ? Date.parse(extra.created_at) : pay === "location" && source === "walk_in" ? drop - 6e4 : drop - (1 + Math.floor(rnd() * 40)) * H;
    const b = {
      id: crypto.randomUUID(), code: code(), location_id: 1, customer_name: name, phone: tel, message_consent: rnd() > 0.15,
      status, drop_at: iso(drop), pick_at: iso(until), total, hold_expires_at: "2020-01-01T00:00:00Z", link_version: 1,
      created_at: iso(made), source: source ?? (pay === "location" ? "walk_in" : pick(["web", "mobile", "web"])), day_hours: 8, late_read_at: null,
      booking_bags: bags.map((id) => ({ id: bagNo++, tag: null, bag_size_id: id, hourly_price: sizeOf(id).hourly_price, bag_sizes: { name: sizeOf(id).name }, shelf_size_id: null, condition_note: null })),
      payments: [], events: [],
    };
    const ev = (action, t, who = staff) => b.events.push({ action, created_at: iso(t), staff: who ? { name: who } : null });
    const paidOnline = pay === "online" && status !== "held";
    if (paidOnline) { b.payments.push({ status: "paid", amount: total, method: "online", provider_ref: null, paid_at: iso(made + 3e5) }); ev("payment_paid", made + 3e5, null); }
    if (["stored", "collected"].includes(status)) {
      if (pay === "location") { b.payments.push({ status: "paid", amount: total, method: "location", provider_ref: null, paid_at: iso(drop) }); ev("counter_payment", drop); }
      b.booking_bags.forEach((bag) => (bag.tag = `A${tagNo++}`));
      ev("checked_in", drop + 6e4);
    }
    if (status === "collected") ev("checked_out", until);
    if (status === "confirmed" && pay === "location") { b.payments.push({ status: "pending", amount: total, method: "location", provider_ref: null }); ev("pay_at_location", made, null); }
    if (status === "held") b.payments.push({ status: "pending", amount: total, method: "online", provider_ref: null });
    Object.assign(b, extra);
    bookings.push(b);
    return b;
  }
  const bagsMix = (n) => Array.from({ length: n }, () => (rnd() < 0.45 ? 1 : rnd() < 0.64 ? 2 : 3));

  // a month of ordinary days: busier at weekends, mostly a few hours, some overnight
  for (let d = 30; d >= 1; d--) {
    const day = today - d * DAY;
    const weekend = [0, 6].includes(new Date(day + NAIROBI).getUTCDay());
    const count = (weekend ? 26 : 16) + Math.floor(rnd() * 10);
    for (let i = 0; i < count; i++) {
      const drop = at(day, open + rnd() * 12);
      const stay = rnd() < 0.1 ? 20 + rnd() * 10 : pick([2, 2, 3, 3, 4, 4, 5, 6, 8, 10]) + rnd();
      const roll = rnd();
      const status = roll < 0.04 ? "no_show" : roll < 0.07 ? "cancelled" : "collected";
      const b = book({ drop, pick: clamp(drop + stay * H), bags: bagsMix(1 + Math.floor(rnd() * rnd() * 3)), status, pay: rnd() < 0.62 ? "online" : "location" });
      if (status === "cancelled" && b.payments[0]) b.payments[0].status = "refunded";
    }
  }

  // GOOD: a returning customer, here for the third time today
  const lenaPhone = phone();
  for (const d of [21, 9]) book({ name: "Lena S.", tel: lenaPhone, drop: at(today - d * DAY, 10), pick: at(today - d * DAY, 16), bags: [1, 2], status: "collected" });

  // the morning so far: people who already came and went
  for (let t = at(today, open + 0.3); t < now - 2.5 * H; t += (0.4 + rnd() * 0.6) * H) {
    book({ drop: t, pick: Math.min(t + (2 + rnd() * 3) * H, now - 20 * 6e4), bags: bagsMix(1 + Math.floor(rnd() * 2)), status: "collected", pay: rnd() < 0.6 ? "online" : "location" });
  }

  const soonPick = (h) => clamp(now + h * H);
  const earlier = (h) => Math.max(now - h * H, at(today, open) + 5 * 6e4);

  // GOOD: a tour group checks in 12 medium bags together
  book({ name: "Lucas F. (Savanna Tours group)", drop: earlier(3), pick: soonPick(2.5), bags: Array(12).fill(2), status: "stored", source: "web" });

  // BAD: late pick-up, a delayed flight; the customer has messaged asking us to wait
  const amina = book({ name: "Amina K.", drop: earlier(6), pick: now - 40 * 6e4, bags: [1, 1], status: "stored", message_consent: true });
  // BAD: late by over two hours, now owing the late charge
  book({ name: "Otieno P.", drop: earlier(7), pick: now - 2.2 * H, bags: [3], status: "stored", message_consent: true });
  // BAD: bags left overnight after the shop closed yesterday
  book({ name: "Priya D.", drop: at(today - DAY, 17.5), pick: at(today - DAY, 21.5), bags: [3, 2], status: "stored", message_consent: true });
  // BAD: never collected, more than 30 days on the shelf
  book({ name: "Sam B.", drop: at(today - 34 * DAY, 12), pick: at(today - 31 * DAY, 12), bags: [1], status: "stored", message_consent: true });
  // A small bag staff moved up to a medium shelf during the morning rush, when small was full
  const faith = book({ name: "Faith N.", drop: earlier(4.5), pick: soonPick(3), bags: [1], status: "stored" });
  faith.booking_bags[0].shelf_size_id = 2;
  // BAD: damage noted at check-in
  const james = book({ name: "James K.", drop: earlier(2), pick: soonPick(4), bags: [3], status: "stored" });
  james.booking_bags[0].condition_note = "Front pocket zip already broken on arrival. Shown to the customer, who agreed.";

  // the rest of the shelves: small 18 of 25, medium 17 of 18, large full (10 of 10)
  const fill = (size, n) => { for (let i = 0; i < n; i++) book({ drop: earlier(1 + rnd() * 5), pick: rnd() < 0.2 ? at(today + DAY, 10 + rnd() * 6) : soonPick(0.6 + rnd() * 4), bags: [size], status: "stored", pay: rnd() < 0.6 ? "online" : "location" }); };
  fill(1, 18 - 2 - 1); // Amina has 2 and Sam 1 (Faith's sits on a medium shelf)
  fill(2, 17 - 12 - 1 - 1); // the group 12, Priya 1, Faith's small bag 1
  fill(3, 10 - 3); // Otieno, Priya and James

  // still to come today, or first thing tomorrow when the day is nearly over
  const sameDay = (t) => Math.min(t, at(midnight(t), close - 0.25)); // gone before closing
  const later = (h) => (now + h * H < at(today, close - 1) ? now + h * H : at(today + DAY, 8 + h));
  // a customer arriving in 15 minutes, paying at the shop
  book({ name: "Kamau K.", drop: later(0.25), pick: sameDay(later(0.25) + 4 * H), bags: [1, 2], status: "confirmed", pay: "location", source: "mobile" });
  book({ name: "Lena S.", tel: lenaPhone, drop: later(0.8), pick: sameDay(later(0.8) + 3 * H), bags: [1], status: "confirmed" });
  book({ drop: later(1.3), pick: sameDay(later(1.3) + 2 * H), bags: [1, 1], status: "confirmed" });
  // BAD: a payment that has not come through; the hold runs out by itself
  book({ name: "Mia H.", drop: later(1), pick: sameDay(later(1) + 5 * H), bags: [1], status: "held", hold_expires_at: iso(now + 9 * 6e4), created_at: iso(now - 6 * 6e4) });
  // BAD: a no-show, two and a half hours past drop-off, nothing paid
  if (hourNow > open + 2.6) book({ name: "Brian O.", drop: now - 2.5 * H, pick: clamp(now + 2 * H), bags: [1], status: "confirmed", pay: "location", source: "web" });
  // BAD: refused at the counter (open food); money goes back
  const tom = book({ name: "Tom E.", drop: earlier(1.5), pick: soonPick(3), bags: [2], status: "cancelled" });
  tom.payments[0].status = "refund_due";
  tom.booking_bags[0].condition_note = "Refused at the counter: open food container inside.";
  tom.events.push({ action: "cancelled", created_at: iso(earlier(1.5) + 3e5), staff: { name: "Joy" } });
  // a cancellation after paying, yesterday
  const rose = book({ name: "Rose W.", drop: at(today - DAY, 14), pick: at(today - DAY, 18), bags: [1, 3], status: "cancelled" });
  rose.payments[0].status = "refund_due";
  rose.events.push({ action: "cancelled", created_at: iso(at(today - DAY, 11)), staff: null });

  // the week ahead, so the space chart has something to show
  for (let d = 1; d <= 6; d++) {
    for (let i = 0, n = 8 + Math.floor(rnd() * 8); i < n; i++) {
      const drop = at(today + d * DAY, open + 1 + rnd() * 10);
      book({ drop, pick: clamp(drop + (2 + rnd() * 6) * H), bags: bagsMix(1 + Math.floor(rnd() * 2)), status: "confirmed", pay: rnd() < 0.7 ? "online" : "location", created_at: iso(now - rnd() * 5 * DAY) });
    }
  }

  // late pick-ups: what each customer still owes is worked out by the practice database
  const messages = [
    { id: 1, phone: lenaPhone, body: "Thanks again, see you on my next trip!", incoming: true, status: "received", read_at: iso(today - 9 * DAY + 18 * H), created_at: iso(today - 9 * DAY + 17 * H) },
    { id: 2, phone: lenaPhone, body: "You're welcome, Lena. Safe travels!", incoming: false, status: "read", created_at: iso(today - 9 * DAY + 17.2 * H) },
    { id: 3, phone: "+254000009001", body: "Hi, do you have space for two large suitcases this afternoon?", incoming: true, status: "received", read_at: null, created_at: iso(now - 50 * 6e4) },
    { id: 4, phone: amina.phone, body: "Hi, my flight from Mombasa is delayed. Can you keep my bags until 9pm? So sorry!", incoming: true, status: "received", read_at: null, created_at: iso(now - 25 * 6e4) },
  ];
  const cash = [
    { location_id: 1, expected: 6200, counted: 5950, created_at: iso(at(today - DAY, 22.1)), staff: { name: "Eric" } },
    { location_id: 1, expected: 4850, counted: 4850, created_at: iso(at(today - 2 * DAY, 22.1)), staff: { name: "Joy" } },
  ];

  const events = bookings.flatMap((b) => b.events.map((e) => ({ id: eventNo++, action: e.action, created_at: e.created_at, location_id: 1, bookings: { code: b.code, customer_name: b.customer_name, source: b.source } })))
    .filter((e) => Date.parse(e.created_at) <= now).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const payments = bookings.flatMap((b) => b.payments.filter((p) => p.status === "paid" && Date.parse(p.paid_at) <= now).map((p) => ({ amount: p.amount, method: p.method, paid_at: p.paid_at, location_id: 1 })));
  for (const b of bookings) b.locations = { name: shop.name, city: shop.city, landmark: shop.landmark, directions: shop.directions };
  return { locations: [shop], sizes, bookings, events, payments, messages, cash };
}
