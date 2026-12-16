export type Report = { lat: number; lon: number; obsTime: number; rawOb: string };
export type Sky = "clear" | "some" | "cloud" | "fog" | "rain" | "storm" | "snow";
/** amount: how hard it is raining, 1 light, 2 steady, 3 heavy. */
export type Seen = { degrees: number; sky: Sky; amount: 1 | 2 | 3; wind: number };

/** Reads an airport weather report, for example "HKJK 162100Z 03005KT 9999 BKN017 20/16 Q1023". Null when it is incomplete. */
export function readReport(raw: string): Seen | null {
  const words = raw.split(/\s(?:TEMPO|BECMG|NOSIG|RMK)\b/)[0].split(/\s+/); // what follows is a forecast, not what was seen
  const temp = words.map((w) => /^(M?)(\d\d)\/(M?\d\d)?$/.exec(w)).find(Boolean);
  const wind = words.map((w) => /^(?:\d{3}|VRB)(\d{2,3})(?:G\d+)?KT$/.exec(w)).find(Boolean);
  // VC means nearby and RE means it has stopped, so neither counts
  const falling = words.find((w) => /^[-+]?(MI|BC|PR|DR|BL|SH|TS|FZ)?(DZ|RA|SN|SG|PL|GR|GS|UP)+$/.test(w)) ?? "";
  const cover = ["OVC", "BKN", "SCT", "FEW"].find((c) => words.some((w) => w.startsWith(c)));
  const sky: Sky | null =
    words.some((w) => /^[-+]?TS/.test(w)) ? "storm"
    : /SN|SG/.test(falling) ? "snow"
    : falling ? "rain"
    : words.some((w) => /^(FZ)?FG$/.test(w)) ? "fog"
    : cover === "OVC" || cover === "BKN" ? "cloud"
    : cover ? "some"
    : words.some((w) => /^(CAVOK|SKC|CLR|NSC|NCD)$/.test(w)) ? "clear" : null;
  if (!temp || !sky) return null;
  return {
    degrees: Number(temp[2]) * (temp[1] ? -1 : 1), sky, wind: Math.round(Number(wind?.[1] ?? 0) * 1.852),
    amount: falling.startsWith("+") ? 3 : falling.startsWith("-") || /DZ/.test(falling) ? 1 : 2,
  };
}

/** The newest usable report from the closest station within 25 km, no older than 90 minutes. */
export function nearest(shop: { lat: number; lng: number }, reports: Report[], now: number) {
  const away = (r: Report) => Math.hypot(r.lat - shop.lat, (r.lon - shop.lng) * Math.cos((shop.lat * Math.PI) / 180)) * 111;
  for (const r of [...reports].sort((a, b) => away(a) - away(b) || b.obsTime - a.obsTime)) {
    if (away(r) > 25 || now - r.obsTime * 1000 > 54e5) continue;
    const seen = readReport(r.rawOb);
    if (seen) return { ...seen, at: new Date(r.obsTime * 1000).toISOString() };
  }
  return null;
}
