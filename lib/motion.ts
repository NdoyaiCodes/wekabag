export const glide = "cubic-bezier(0.32, 0.72, 0, 1)"; // quick start, long soft landing
/** People who asked their device for less motion. Browser only. */
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** What each digit rolls through on the way from one whole number to another, highest place first. "" stands still. */
export function rolls(from: number, to: number): string[] {
  return [...String(to)].map((digit, i, all) => {
    const place = 10 ** (all.length - 1 - i);
    const turns = Math.abs(Math.floor(to / place) - Math.floor(from / place));
    const steps = turns > 10 ? 10 + (turns % 10) : turns; // a fast wheel looks the same after one whole turn
    const down = to < from;
    return steps ? Array.from({ length: steps + 1 }, (_, n) => (Number(digit) + (down ? n : 10 * steps - steps + n)) % 10).join("\n") : "";
  });
}

/** The same for words with numbers in them: every digit spins up from 0 on arrival, and only the ones that differ turn over later. */
export function spins(before: string | null, text: string): string[] {
  return [...text].flatMap((c, i) => {
    if (!/\d/.test(c)) return [];
    const old = before?.length === text.length && /\d/.test(before[i]) ? before[i] : null;
    return old === c ? "" : old ? `${old}\n${c}` : Array.from({ length: (Number(c) || 10) + 1 }, (_, n) => n % 10).join("\n");
  });
}

/** The order someone dragged things into. Unknown names are dropped and new ones keep their usual place at the end. */
export function arrange(ids: string[], saved = ""): string[] {
  const first = [...new Set(saved.split("."))].filter((id) => ids.includes(id));
  return [...first, ...ids.filter((id) => !first.includes(id))];
}

/** The new list, with rows that just left still in their old place so they can fold away. */
export function leaving<T extends { key: string | number }>(before: T[], after: T[]): T[] {
  const now = new Set(after.map((row) => row.key));
  const rows = [...after];
  before.forEach((row, i) => { if (!now.has(row.key)) rows.splice(Math.min(i, rows.length), 0, row); });
  // a whole different list is not one row leaving
  return rows.length - after.length > 3 || !before.some((row) => now.has(row.key)) && after.length > 0 ? after : rows;
}

/** An ink blot with loose drops that grows from one point until it covers everything within `reach`. */
export function ink(x: number, y: number, reach: number, random = Math.random): string[] {
  const lobes = Array.from({ length: 22 }, (_, i) => (i % 2 ? 1 : -1) * (0.4 + random() * 0.6));
  const drops = Array.from({ length: 16 }, () => ({ turn: random() * Math.PI * 2, far: 0.12 + random() * 0.75, size: 5 + random() * 17 }));
  return Array.from({ length: 31 }, (_, frame) => {
    const t = frame / 30;
    const r = reach * 1.25 * t ** 1.6;
    const dots = lobes.map((lobe, i) => {
      const turn = (i / lobes.length) * Math.PI * 2, far = r + lobe * Math.min(r * 0.2, 46);
      return [x + Math.cos(turn) * far, y + Math.sin(turn) * far];
    });
    const n = (v: number) => v.toFixed(1);
    const half = (i: number) => { const [a, b] = [dots[i], dots[(i + 1) % dots.length]]; return `${n((a[0] + b[0]) / 2)} ${n((a[1] + b[1]) / 2)}`; };
    const blot = `M${half(dots.length - 1)}${dots.map((d, i) => `Q${n(d[0])} ${n(d[1])} ${half(i)}`).join("")}Z`;
    // every frame has the same shape of path, so the browser can move smoothly between them
    return `path("${blot}${drops.map((d) => {
      const size = Math.max(0.1, d.size * Math.min(1, Math.max(0, (r / reach - d.far * 0.35) * 5)));
      return `M${n(x + Math.cos(d.turn) * d.far * reach - size)} ${n(y + Math.sin(d.turn) * d.far * reach)}a${n(size)} ${n(size)} 0 1 1 ${n(size * 2)} 0a${n(size)} ${n(size)} 0 1 1 ${n(-size * 2)} 0Z`;
    }).join("")}")`;
  });
}

export type Ledge = { left: number; right: number; top: number; bottom: number };
/** The cards with no other card below them: what falls past the rest ends here. */
export const lowest = (cards: Ledge[]): Ledge[] =>
  cards.filter((a) => !cards.some((b) => b.top >= a.bottom && b.left < a.right && b.right > a.left));
